import {
  CurrentActor,
  NotFound,
  type AttributeCard,
  type AttributeDetail,
  type CatalogInsights,
  type PlanBlueprint,
  type SkillCard,
  type SkillCombo,
  type TemplateCard,
} from '@repo/api';
import {
  CURRENT_PLAN_STATES,
  computeCatalogInsights,
  extractDisplayTags,
  LEVEL_NAMES,
  rarePairingsForSkill,
  skillTierFromTags,
  type AttributeCategory,
  type AttributeId,
  type InteractionKind,
  type Level,
  type PersonId,
  type RareComboInsight,
  type SkillDomain,
  type SkillId,
  type TenantId,
} from '@repo/domain';
import { Db, schema } from '@repo/db';
import { and, asc, eq, ilike, inArray, or } from 'drizzle-orm';
import { Effect } from 'effect';
import {
  loadAttributeSkills,
  loadDefinitions,
  loadTemplateSkills,
} from '../shared/catalog-reads.ts';
import { loadPeople, personFrom } from '../shared/people.ts';
import { currentPlanMembershipBySkill } from '../shared/plans.ts';
import { attributeProgressFor, progressFor } from '../shared/recognition.ts';
import {
  loadSkillAttributes,
  loadSkills,
  refsFor,
  toAttributeRef,
  toSkillRef,
} from '../shared/skills.ts';
import { PLAN_BLUEPRINTS } from './blueprints.ts';

interface SkillsQuery {
  readonly q?: string | undefined;
  readonly domain?: SkillDomain | undefined;
}

interface AttributesQuery {
  readonly q?: string | undefined;
  readonly category?: AttributeCategory | undefined;
}

const loadCatalogSignals = Effect.fn('catalog.loadSignals')(function* (tenantId: TenantId) {
  const db = yield* Db;
  const [allSkills, badges, activeFocuses, activePeople] = yield* Effect.all([
    db
      .select()
      .from(schema.skill)
      .where(and(eq(schema.skill.tenantId, tenantId), eq(schema.skill.status, 'published')))
      .orderBy(asc(schema.skill.name)),
    db
      .select({
        skillId: schema.badgeAward.skillId,
        personId: schema.badgeAward.personId,
        level: schema.badgeAward.level,
      })
      .from(schema.badgeAward)
      .where(
        and(eq(schema.badgeAward.tenantId, tenantId), eq(schema.badgeAward.status, 'awarded')),
      ),
    db
      .select({
        skillId: schema.planSkill.skillId,
        personId: schema.plan.ownerId,
      })
      .from(schema.planSkill)
      .innerJoin(
        schema.plan,
        and(
          eq(schema.plan.tenantId, schema.planSkill.tenantId),
          eq(schema.plan.id, schema.planSkill.planId),
        ),
      )
      .where(and(eq(schema.planSkill.tenantId, tenantId), eq(schema.plan.status, 'active'))),
    db
      .select({ id: schema.person.id })
      .from(schema.person)
      .where(and(eq(schema.person.tenantId, tenantId), eq(schema.person.status, 'active'))),
  ]);
  return { allSkills, badges, activeFocuses, totalPeople: activePeople.length };
});

const toSkillCombos = (
  combos: ReadonlyArray<RareComboInsight>,
  skillMap: ReadonlyMap<SkillId, typeof schema.skill.$inferSelect>,
  attrBySkill: ReadonlyMap<SkillId, ReadonlyArray<ReturnType<typeof toAttributeRef>>>,
): ReadonlyArray<SkillCombo> =>
  combos.flatMap((c): ReadonlyArray<SkillCombo> => {
    const a = skillMap.get(c.skillIds[0]);
    const b = skillMap.get(c.skillIds[1]);
    if (!a || !b) return [];
    return [
      {
        skills: [
          toSkillRef(a, attrBySkill.get(a.id)?.[0] ?? null),
          toSkillRef(b, attrBySkill.get(b.id)?.[0] ?? null),
        ],
        jointHolders: c.jointHolders,
        matchesViewer: c.matchesViewer,
        viewerHeldSkillId: c.viewerHeldSkillId,
        rationale: c.rationale,
      },
    ];
  });

const toTemplateCards = Effect.fn('catalog.templateCards')(function* (
  tenantId: TenantId,
  rows: ReadonlyArray<typeof schema.activityTemplate.$inferSelect>,
) {
  const suggested = yield* loadTemplateSkills(
    tenantId,
    rows.map((r) => r.id),
  );
  const skills = yield* loadSkills(tenantId, [...suggested.values()].flat());
  return rows.map((r): TemplateCard => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    kind: r.kind as InteractionKind,
    suggestedSkills: refsFor(skills, suggested.get(r.id) ?? []),
    typicalMinutes: r.typicalMinutes,
    observationTip: r.observationTip,
  }));
});

/** Shared builder for enriched `SkillCard` rows (reused by `/catalog/skills` and `/catalog/attributes`). */
const buildSkillCards = Effect.fn('catalog.buildSkillCards')(function* (
  tenantId: TenantId,
  viewerPersonId: PersonId,
  rows: ReadonlyArray<typeof schema.skill.$inferSelect>,
) {
  if (rows.length === 0) return [] as Array<SkillCard>;
  const [signals, memberships, attrBySkill, progresses] = yield* Effect.all([
    loadCatalogSignals(tenantId),
    currentPlanMembershipBySkill(tenantId, viewerPersonId),
    loadSkillAttributes(
      tenantId,
      rows.map((r) => r.id),
    ),
    progressFor(
      tenantId,
      viewerPersonId,
      rows.map((r) => r.id),
    ),
  ]);
  const insights = computeCatalogInsights({
    skills: signals.allSkills.map((s) => ({
      id: s.id,
      name: s.name,
      domain: s.domain as SkillDomain,
      tags: s.tags,
    })),
    badges: signals.badges,
    activeFocuses: signals.activeFocuses,
    viewerPersonId,
  });
  const progressBySkill = new Map(progresses.map((p) => [p.skill.id, p]));

  return rows.map((row): SkillCard => {
    const metric = insights.metrics.get(row.id);
    const mine = signals.badges
      .filter((s) => s.skillId === row.id && s.personId === viewerPersonId)
      .map((s) => s.level);
    const prog = progressBySkill.get(row.id);
    const primary = prog?.criteria[0];
    const attrs = attrBySkill.get(row.id) ?? [];
    const membership = memberships.get(row.id);
    return {
      ...toSkillRef(row, attrs[0] ?? null),
      summary: row.summary,
      outcome: row.outcome,
      tier: metric?.tier ?? skillTierFromTags(row.tags),
      tags: metric?.displayTags ?? extractDisplayTags(row.tags),
      attributes: attrs,
      suggestedKpis: [...row.suggestedKpis],
      resourceCount: row.resources.length,
      holderCount: metric?.holderCount ?? 0,
      activeFocusCount: metric?.activeFocusCount ?? 0,
      signal: metric?.signal ?? 'balanced',
      inMyPlan: membership !== undefined,
      inPlanIds: membership?.planIds ?? [],
      inPlanTiers: membership?.tiers ?? [],
      myHighestLevel: mine.length > 0 ? Math.max(...mine) : null,
      myCurrent: primary?.current ?? 0,
      myRequired: primary?.required ?? 0,
    };
  });
});

/** `GET /catalog/skills`: published skills with attributes, KPIs, tier, signals, and caller standing. */
export const searchSkills = Effect.fn('catalog.skills')(function* (query: SkillsQuery) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const conditions = [
    eq(schema.skill.tenantId, actor.tenantId),
    eq(schema.skill.status, 'published'),
  ];
  if (query.domain) conditions.push(eq(schema.skill.domain, query.domain));
  if (query.q) {
    const like = `%${query.q}%`;
    const match = or(ilike(schema.skill.name, like), ilike(schema.skill.summary, like));
    if (match) conditions.push(match);
  }
  const rows = yield* db
    .select()
    .from(schema.skill)
    .where(and(...conditions))
    .orderBy(asc(schema.skill.name));
  return yield* buildSkillCards(actor.tenantId, actor.personId, rows);
});

/** `GET /catalog/insights`: popular skills, firm gaps, personalized rare combos, and tag facets. */
export const buildCatalogInsights = Effect.fn('catalog.insights')(function* () {
  const actor = yield* CurrentActor;
  const signals = yield* loadCatalogSignals(actor.tenantId);
  const attrBySkill = yield* loadSkillAttributes(
    actor.tenantId,
    signals.allSkills.map((s) => s.id),
  );
  const insights = computeCatalogInsights({
    skills: signals.allSkills.map((s) => ({
      id: s.id,
      name: s.name,
      domain: s.domain as SkillDomain,
      tags: s.tags,
    })),
    badges: signals.badges,
    activeFocuses: signals.activeFocuses,
    viewerPersonId: actor.personId,
  });
  const skillMap = new Map(signals.allSkills.map((s) => [s.id, s]));
  return {
    totalPeople: signals.totalPeople,
    popularSkillIds: insights.popularSkillIds,
    lackingSkillIds: insights.lackingSkillIds,
    rareCombos: toSkillCombos(insights.rareCombos, skillMap, attrBySkill),
    tags: insights.tagCounts,
  } satisfies CatalogInsights;
});

/** `GET /catalog/skills/:slug`: current version's levels, holders, templates, standing, and rare pairings. */
export const buildSkillDetail = Effect.fn('catalog.skill')(function* (slug: string) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const [row] = yield* db
    .select()
    .from(schema.skill)
    .where(and(eq(schema.skill.tenantId, actor.tenantId), eq(schema.skill.slug, slug)));
  if (!row || !row.currentVersionId || row.status === 'draft') {
    return yield* Effect.fail(new NotFound({ entity: 'skill', id: slug }));
  }
  const [version] = yield* db
    .select()
    .from(schema.skillVersion)
    .where(eq(schema.skillVersion.id, row.currentVersionId));
  if (!version) return yield* Effect.die('invariant: current skill version missing');
  const [definitions, signals, templates, [card], [progress], attrBySkill] = yield* Effect.all([
    loadDefinitions(actor.tenantId, [version.id]),
    loadCatalogSignals(actor.tenantId),
    db
      .select({ template: schema.activityTemplate })
      .from(schema.activityTemplate)
      .innerJoin(
        schema.activityTemplateSkill,
        eq(schema.activityTemplateSkill.templateId, schema.activityTemplate.id),
      )
      .where(
        and(
          eq(schema.activityTemplate.tenantId, actor.tenantId),
          eq(schema.activityTemplate.status, 'published'),
          eq(schema.activityTemplateSkill.skillId, row.id),
        ),
      )
      .pipe(Effect.map((rs) => rs.map((r) => r.template))),
    buildSkillCards(actor.tenantId, actor.personId, [row]),
    progressFor(actor.tenantId, actor.personId, [row.id]),
    loadSkillAttributes(actor.tenantId, [row.id]),
  ]);
  if (!card) return yield* Effect.die('invariant: skill card missing');

  const allAttrMap = yield* loadSkillAttributes(
    actor.tenantId,
    signals.allSkills.map((s) => s.id),
  );
  const skillInputs = signals.allSkills.map((s) => ({
    id: s.id,
    name: s.name,
    domain: s.domain as SkillDomain,
    tags: s.tags,
  }));
  const pairings = rarePairingsForSkill(row.id, {
    skills: skillInputs,
    badges: signals.badges,
    viewerPersonId: actor.personId,
  });
  const skillMap = new Map(signals.allSkills.map((s) => [s.id, s]));

  const highest = new Map<PersonId, number>();
  for (const s of signals.badges) {
    if (s.skillId !== row.id) continue;
    highest.set(s.personId, Math.max(highest.get(s.personId) ?? 0, s.level));
  }
  const people = yield* loadPeople(actor.tenantId, [...highest.keys()]);

  return {
    ...card,
    attributes: attrBySkill.get(row.id) ?? card.attributes,
    versionId: version.id,
    version: version.number,
    levels: definitions.get(version.id)?.levels ?? [],
    resources: row.resources,
    holders: [...highest.entries()]
      .toSorted((a, b) => b[1] - a[1])
      .map(([personId, level]) => ({
        person: personFrom(people, personId),
        level,
        levelName: LEVEL_NAMES[level as Level],
      })),
    templates: yield* toTemplateCards(actor.tenantId, templates),
    myProgress: progress ?? null,
    rarePairings: toSkillCombos(pairings, skillMap, allAttrMap),
  };
});

/** `GET /catalog/attributes`: published Attributes with constituent SkillCards and caller readiness. */
export const searchAttributes = Effect.fn('catalog.attributes')(function* (query: AttributesQuery) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const conditions = [
    eq(schema.attribute.tenantId, actor.tenantId),
    eq(schema.attribute.status, 'published'),
  ];
  if (query.category) conditions.push(eq(schema.attribute.category, query.category));
  if (query.q) {
    const like = `%${query.q}%`;
    const match = or(ilike(schema.attribute.name, like), ilike(schema.attribute.summary, like));
    if (match) conditions.push(match);
  }
  const rows = yield* db
    .select()
    .from(schema.attribute)
    .where(and(...conditions))
    .orderBy(asc(schema.attribute.position), asc(schema.attribute.name));
  if (rows.length === 0) return [] as Array<AttributeCard>;

  const attrIds = rows.map((r) => r.id);
  const [attrSkillMap, activePlanLinks, progresses] = yield* Effect.all([
    loadAttributeSkills(actor.tenantId, attrIds),
    db
      .select({
        attributeId: schema.planAttribute.attributeId,
        planId: schema.planAttribute.planId,
      })
      .from(schema.planAttribute)
      .innerJoin(
        schema.plan,
        and(
          eq(schema.plan.tenantId, schema.planAttribute.tenantId),
          eq(schema.plan.id, schema.planAttribute.planId),
        ),
      )
      .where(
        and(
          eq(schema.planAttribute.tenantId, actor.tenantId),
          inArray(schema.planAttribute.attributeId, attrIds),
          inArray(schema.plan.status, [...CURRENT_PLAN_STATES]),
        ),
      ),
    attributeProgressFor(actor.tenantId, actor.personId, { attributeIds: attrIds }),
  ]);

  const allSkillIds = [...new Set([...attrSkillMap.values()].flat().map((s) => s.skillId))];
  const skillRows = allSkillIds.length
    ? yield* db
        .select()
        .from(schema.skill)
        .where(
          and(
            eq(schema.skill.tenantId, actor.tenantId),
            eq(schema.skill.status, 'published'),
            inArray(schema.skill.id, allSkillIds),
          ),
        )
    : [];
  const skillCards = yield* buildSkillCards(actor.tenantId, actor.personId, skillRows);
  const cardBySkillId = new Map(skillCards.map((c) => [c.id, c]));
  const progressByAttrId = new Map(progresses.map((p) => [p.attribute.id, p]));
  const planCountByAttr = new Map<AttributeId, number>();
  for (const link of activePlanLinks) {
    planCountByAttr.set(link.attributeId, (planCountByAttr.get(link.attributeId) ?? 0) + 1);
  }

  return rows.flatMap((row): Array<AttributeCard> => {
    const myProgress = progressByAttrId.get(row.id);
    if (!myProgress) return [];
    const orderedSkillIds = (attrSkillMap.get(row.id) ?? []).map((s) => s.skillId);
    return [
      {
        ...toAttributeRef(row),
        summary: row.summary,
        targetRoles: [...row.targetRoles],
        recommendedKpis: [...row.recommendedKpis],
        skills: orderedSkillIds.flatMap((id) => {
          const card = cardBySkillId.get(id);
          return card ? [card] : [];
        }),
        activePlanCount: planCountByAttr.get(row.id) ?? 0,
        myProgress,
      },
    ];
  });
});

/** `GET /catalog/attributes/:slug`: full Attribute detail with exemplars and constituent skills. */
export const buildAttributeDetail = Effect.fn('catalog.attribute')(function* (slug: string) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const [row] = yield* db
    .select()
    .from(schema.attribute)
    .where(and(eq(schema.attribute.tenantId, actor.tenantId), eq(schema.attribute.slug, slug)));
  if (!row || row.status === 'draft') {
    return yield* Effect.fail(new NotFound({ entity: 'attribute', id: slug }));
  }
  const cards = yield* searchAttributes({});
  const card = cards.find((c) => c.id === row.id);
  if (!card) return yield* Effect.fail(new NotFound({ entity: 'attribute', id: slug }));

  const attrSkills = (yield* loadAttributeSkills(actor.tenantId, [row.id])).get(row.id) ?? [];
  const skillIds = attrSkills.map((s) => s.skillId);
  const expectedBySkill = new Map(
    attrSkills.map((s) => [s.skillId, Math.max(2, Math.min(3, s.expectedLevel))]),
  );

  const badges = skillIds.length
    ? yield* db
        .select({
          personId: schema.badgeAward.personId,
          skillId: schema.badgeAward.skillId,
          level: schema.badgeAward.level,
        })
        .from(schema.badgeAward)
        .where(
          and(
            eq(schema.badgeAward.tenantId, actor.tenantId),
            eq(schema.badgeAward.status, 'awarded'),
            inArray(schema.badgeAward.skillId, skillIds),
          ),
        )
    : [];

  const masteredByPerson = new Map<PersonId, Set<SkillId>>();
  for (const b of badges) {
    const req = expectedBySkill.get(b.skillId) ?? 3;
    if (b.level < req) continue;
    const set = masteredByPerson.get(b.personId) ?? new Set<SkillId>();
    set.add(b.skillId);
    masteredByPerson.set(b.personId, set);
  }
  const people = yield* loadPeople(actor.tenantId, [...masteredByPerson.keys()]);
  const exemplars = [...masteredByPerson.entries()]
    .map(([personId, set]) => ({
      person: personFrom(people, personId),
      skillsMastered: set.size,
      totalSkills: skillIds.length,
    }))
    .toSorted(
      (a, b) =>
        b.skillsMastered - a.skillsMastered ||
        a.person.displayName.localeCompare(b.person.displayName),
    )
    .slice(0, 6);

  return { ...card, exemplars } satisfies AttributeDetail;
});

/** `GET /catalog/plan-blueprints`: starter blueprints across all 3 tiers for the Guided Plan Builder. */
export const listPlanBlueprints = Effect.fn('catalog.planBlueprints')(function* () {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const [skillRows, attrRows, templateRows] = yield* Effect.all([
    db
      .select()
      .from(schema.skill)
      .where(and(eq(schema.skill.tenantId, actor.tenantId), eq(schema.skill.status, 'published'))),
    db
      .select()
      .from(schema.attribute)
      .where(
        and(
          eq(schema.attribute.tenantId, actor.tenantId),
          eq(schema.attribute.status, 'published'),
        ),
      ),
    db
      .select()
      .from(schema.activityTemplate)
      .where(
        and(
          eq(schema.activityTemplate.tenantId, actor.tenantId),
          eq(schema.activityTemplate.status, 'published'),
        ),
      ),
  ]);
  const attrBySkill = yield* loadSkillAttributes(
    actor.tenantId,
    skillRows.map((s) => s.id),
  );
  const skillBySlug = new Map(skillRows.map((s) => [s.slug, s]));
  const attrBySlug = new Map(attrRows.map((a) => [a.slug, a]));
  const templateBySlug = new Map(templateRows.map((t) => [t.slug, t]));

  const blueprints: Array<PlanBlueprint> = [];
  for (const bp of PLAN_BLUEPRINTS) {
    const resolvedSkills = bp.skills.flatMap((s) => {
      const row = skillBySlug.get(s.slug);
      return row
        ? [
            {
              skill: toSkillRef(row, attrBySkill.get(row.id)?.[0] ?? null),
              role: s.role,
              targetLevel: s.targetLevel,
              targetDemonstrations: s.targetDemonstrations,
            },
          ]
        : [];
    });
    if (resolvedSkills.length === 0) continue;
    const resolvedAttrs = bp.attributeSlugs.flatMap((slug) => {
      const a = attrBySlug.get(slug);
      return a ? [toAttributeRef(a)] : [];
    });
    const starterTasks = bp.starterTasks.flatMap((t) => {
      const skillIds = t.skillSlugs.flatMap((slug) => {
        const row = skillBySlug.get(slug);
        return row ? [row.id] : [];
      });
      if (skillIds.length === 0) return [];
      const tpl = t.templateSlug ? templateBySlug.get(t.templateSlug) : undefined;
      return [
        {
          title: t.title,
          description: t.description,
          taskKind: t.taskKind,
          templateId: tpl?.id ?? null,
          targetSkillIds: skillIds,
          offsetDays: t.offsetDays,
        },
      ];
    });
    blueprints.push({
      id: bp.id,
      tier: bp.tier,
      title: bp.title,
      intent: bp.intent,
      durationDays: bp.durationDays,
      targetRole: bp.targetRole,
      attributes: resolvedAttrs,
      skills: resolvedSkills,
      starterTasks,
      starterKpis: [...bp.starterKpis],
    });
  }
  return blueprints;
});

/** `GET /catalog/activity-templates`: published activity templates. */
export const searchTemplates = Effect.fn('catalog.templates')(function* (query: {
  readonly q?: string | undefined;
}) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const conditions = [
    eq(schema.activityTemplate.tenantId, actor.tenantId),
    eq(schema.activityTemplate.status, 'published'),
  ];
  if (query.q) conditions.push(ilike(schema.activityTemplate.name, `%${query.q}%`));
  const rows = yield* db
    .select()
    .from(schema.activityTemplate)
    .where(and(...conditions))
    .orderBy(asc(schema.activityTemplate.name));
  return yield* toTemplateCards(actor.tenantId, rows);
});
