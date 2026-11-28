import type {
  Actor,
  ActivityView,
  AttributeRef,
  DevelopmentView,
  InteractionSummary,
  InteractionView,
  PersonSummary,
  PlanKpiView,
  PlanView,
  RecentObservationItem,
} from '@repo/api';
import {
  ActivityLifecycle,
  CURRENT_PLAN_STATES,
  LEVEL_NAMES,
  OPEN_OBSERVATION_STATES,
  PlanLifecycle,
  canReadNarrative,
  coachesOf,
  developmentAccess,
  eligibleObserversOf,
  leaderChainOf,
  leaderOf,
  type ActivityStatus,
  type ActivityTaskKind,
  type AttributeId,
  type EvidenceStatus,
  type InteractionId,
  type InteractionKind,
  type IsoDate,
  type ObservationMode,
  type ObservationStatus,
  type PersonId,
  type PlanId,
  type PlanStatus,
  type PlanTier,
  type SkillId,
  type TenantId,
} from '@repo/domain';
import { Db, schema } from '@repo/db';
import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';
import { Effect } from 'effect';
import { today } from '../../platform/time.ts';
import {
  loadActivitySkills,
  loadKpiCheckpoints,
  loadPlanAttributes,
  loadPlanKpis,
  loadPlanSkills,
  type PlanSkillRow,
} from '../shared/catalog-reads.ts';
import { loadPeople, personFrom } from '../shared/people.ts';
import { activePlansOf, planAgreers } from '../shared/plans.ts';
import { attributeProgressFor, netCreditsBySkill, progressFor } from '../shared/recognition.ts';
import { loadRelationshipFacts } from '../shared/relationships.ts';
import { loadAttributeRefs, loadSkills, refsFor, toSkillRef } from '../shared/skills.ts';

import {
  buildPlanCardSummaries,
  interactionSummaries,
  latestTryNext,
  planActions,
  planTiming,
  toKpiSummary,
} from '../shared/plan-cards.ts';
const loadTemplates = Effect.fn('development.templates')(function* (
  tenantId: TenantId,
  ids: ReadonlyArray<typeof schema.activityTemplate.$inferSelect.id>,
) {
  if (ids.length === 0) return new Map<string, string>();
  const db = yield* Db;
  const rows = yield* db
    .select({ id: schema.activityTemplate.id, name: schema.activityTemplate.name })
    .from(schema.activityTemplate)
    .where(
      and(
        eq(schema.activityTemplate.tenantId, tenantId),
        inArray(schema.activityTemplate.id, [...ids]),
      ),
    );
  return new Map<string, string>(rows.map((r) => [r.id, r.name]));
});

const recentObservationsFor = Effect.fn('development.recentObservations')(function* (
  actor: Actor,
  personId: PersonId,
  on: IsoDate,
  limit = 25,
) {
  const db = yield* Db;
  const facts = yield* loadRelationshipFacts(actor.tenantId);
  const rows = yield* db
    .select()
    .from(schema.observation)
    .where(
      and(
        eq(schema.observation.tenantId, actor.tenantId),
        eq(schema.observation.subjectId, personId),
        inArray(schema.observation.status, ['signed', 'requested', 'drafting', 'returned']),
      ),
    )
    .orderBy(desc(schema.observation.updatedAt))
    .limit(limit);
  if (rows.length === 0)
    return [] as Array<RecentObservationItem & { readonly activityId: string }>;
  const obsIds = rows.map((r) => r.id);
  const interactionIds = rows.map((r) => r.interactionId);
  const [interactions, ratings, evidence] = yield* Effect.all([
    db.select().from(schema.interaction).where(inArray(schema.interaction.id, interactionIds)),
    db
      .select()
      .from(schema.observationRating)
      .where(inArray(schema.observationRating.observationId, obsIds))
      .orderBy(schema.observationRating.position),
    db.select().from(schema.evidence).where(inArray(schema.evidence.interactionId, interactionIds)),
  ]);
  const activities = interactions.length
    ? yield* db
        .select({ id: schema.activity.id, title: schema.activity.title })
        .from(schema.activity)
        .where(
          inArray(
            schema.activity.id,
            interactions.map((i) => i.activityId),
          ),
        )
    : [];
  const [people, skills] = yield* Effect.all([
    loadPeople(
      actor.tenantId,
      rows.map((r) => r.observerId),
    ),
    loadSkills(
      actor.tenantId,
      ratings.map((r) => r.skillId),
    ),
  ]);
  const activityById = new Map(activities.map((a) => [a.id, a.title]));
  const interactionById = new Map(interactions.map((i) => [i.id, i]));
  const items: Array<RecentObservationItem & { readonly activityId: string }> = [];
  for (const row of rows) {
    const interaction = interactionById.get(row.interactionId);
    if (!interaction) continue;
    const isObserver = row.observerId === actor.personId;
    const draftHidden = row.signedAt === null && !isObserver;
    const narrativeVisible =
      !draftHidden &&
      canReadNarrative(facts, {
        viewerId: actor.personId,
        subjectId: row.subjectId,
        observerId: row.observerId,
        on,
      });
    const ev = evidence.filter((e) => e.interactionId === interaction.id).at(-1);
    const obsRatings = ratings.filter((r) => r.observationId === row.id);
    items.push({
      activityId: interaction.activityId,
      id: row.id,
      status: row.status as ObservationStatus,
      occurredOn: interaction.occurredOn,
      signedAt: row.signedAt?.toISOString() ?? null,
      activityTitle: activityById.get(interaction.activityId) ?? 'Work',
      kind: interaction.kind as InteractionKind,
      observer: personFrom(people, row.observerId),
      mode: row.mode as ObservationMode,
      ratings: obsRatings.flatMap((r) => {
        const skill = skills.get(r.skillId);
        if (!skill) return [];
        const level = draftHidden ? null : r.level;
        return [
          {
            skill: toSkillRef(skill),
            level,
            levelName: level !== null ? LEVEL_NAMES[level as 1 | 2 | 3 | 4] : null,
            credit: r.credit,
          },
        ];
      }),
      narrativeSaw: narrativeVisible ? (row.narrativeSaw ?? '') : '',
      narrativeNext: narrativeVisible ? (row.narrativeNext ?? '') : '',
      narrativeVisible,
      evidenceStatus: (ev?.status as EvidenceStatus | undefined) ?? null,
    });
  }
  return items.toSorted((a, b) => b.occurredOn.localeCompare(a.occurredOn));
});

const stripActivityId = ({
  activityId: _activityId,
  ...rest
}: RecentObservationItem & { readonly activityId: string }): RecentObservationItem => rest;

type PlanRowFull = typeof schema.plan.$inferSelect;
type ActivityRow = typeof schema.activity.$inferSelect;
type InteractionRow = typeof schema.interaction.$inferSelect;

/** Everything a plan page hangs off the plan row: tasks, skills, attributes, KPIs, family. */
const loadPlanRelations = Effect.fn('development.planRelations')(function* (
  tenantId: TenantId,
  plan: PlanRowFull,
) {
  const db = yield* Db;
  const [facts, activities, focus, planAttrs, planKpis, childRows, parentRows, jobFamilyRows] =
    yield* Effect.all([
      loadRelationshipFacts(tenantId),
      db
        .select()
        .from(schema.activity)
        .where(and(eq(schema.activity.tenantId, tenantId), eq(schema.activity.planId, plan.id)))
        .orderBy(asc(schema.activity.position), asc(schema.activity.createdAt)),
      loadPlanSkills(tenantId, [plan.id]).pipe(Effect.map((m) => m.get(plan.id) ?? [])),
      loadPlanAttributes(tenantId, [plan.id]).pipe(Effect.map((m) => m.get(plan.id) ?? [])),
      loadPlanKpis(tenantId, [plan.id]).pipe(Effect.map((m) => m.get(plan.id) ?? [])),
      db
        .select({
          id: schema.plan.id,
          title: schema.plan.title,
          tier: schema.plan.tier,
          status: schema.plan.status,
          periodEnd: schema.plan.periodEnd,
        })
        .from(schema.plan)
        .where(and(eq(schema.plan.tenantId, tenantId), eq(schema.plan.parentPlanId, plan.id)))
        .orderBy(asc(schema.plan.periodEnd)),
      plan.parentPlanId
        ? db
            .select({ id: schema.plan.id, title: schema.plan.title, tier: schema.plan.tier })
            .from(schema.plan)
            .where(and(eq(schema.plan.tenantId, tenantId), eq(schema.plan.id, plan.parentPlanId)))
        : Effect.succeed([]),
      plan.targetJobFamilyId
        ? db
            .select({ id: schema.jobFamily.id, name: schema.jobFamily.name })
            .from(schema.jobFamily)
            .where(
              and(
                eq(schema.jobFamily.tenantId, tenantId),
                eq(schema.jobFamily.id, plan.targetJobFamilyId),
              ),
            )
        : Effect.succeed([]),
    ]);
  const interactions = activities.length
    ? yield* db
        .select()
        .from(schema.interaction)
        .where(
          and(
            eq(schema.interaction.tenantId, tenantId),
            inArray(
              schema.interaction.activityId,
              activities.map((a) => a.id),
            ),
          ),
        )
        .orderBy(desc(schema.interaction.occurredOn))
    : [];
  return {
    facts,
    activities,
    focus,
    planAttrs,
    planKpis,
    childRows,
    parent: parentRows[0],
    targetJobFamily: jobFamilyRows[0],
    interactions,
  };
});

/**
 * Reflections held for privacy, for the plan owner only: they wrote them and are the
 * only one who may see that a hold exists and why (the interaction view says the same).
 */
const heldInteractionsFor = Effect.fn('development.heldInteractions')(function* (
  tenantId: TenantId,
  isOwner: boolean,
  activities: ReadonlyArray<ActivityRow>,
  interactions: ReadonlyArray<InteractionRow>,
) {
  if (!isOwner || interactions.length === 0) return [];
  const db = yield* Db;
  const held = yield* db
    .select()
    .from(schema.evidence)
    .where(
      and(
        eq(schema.evidence.tenantId, tenantId),
        inArray(
          schema.evidence.interactionId,
          interactions.map((i) => i.id),
        ),
        eq(schema.evidence.status, 'held'),
      ),
    );
  const activityTitleById = new Map(activities.map((a) => [a.id, a.title]));
  const interactionById = new Map(interactions.map((i) => [i.id, i]));
  return held.flatMap((ev) => {
    const inter = interactionById.get(ev.interactionId);
    if (!inter) return [];
    return [
      {
        interactionId: inter.id,
        activityTitle: activityTitleById.get(inter.activityId) ?? 'Work',
        occurredOn: inter.occurredOn,
        holdReason: ev.holdReason,
      },
    ];
  });
});

const toActivityView = (
  a: ActivityRow,
  ctx: {
    readonly interactions: ReadonlyArray<InteractionRow>;
    readonly summaries: ReadonlyMap<string, InteractionSummary>;
    readonly templates: ReadonlyMap<string, string>;
    readonly skills: Parameters<typeof refsFor>[0];
    readonly activitySkills: ReadonlyMap<string, ReadonlyArray<SkillId>>;
    readonly people: ReadonlyMap<PersonId, PersonSummary>;
    readonly isOwner: boolean;
  },
): ActivityView => {
  const aInteractions = ctx.interactions.flatMap((i) => {
    const summary = i.activityId === a.id ? ctx.summaries.get(i.id) : undefined;
    return summary ? [summary] : [];
  });
  return {
    id: a.id,
    title: a.title,
    description: a.description,
    taskKind: a.taskKind as ActivityTaskKind,
    position: a.position,
    status: a.status as ActivityStatus,
    origin: a.origin as ActivityView['origin'],
    dueOn: a.dueOn,
    completedAt: a.completedAt?.toISOString() ?? null,
    template: a.templateId
      ? { id: a.templateId, name: ctx.templates.get(a.templateId) ?? 'Template' }
      : null,
    targetSkills: refsFor(ctx.skills, ctx.activitySkills.get(a.id) ?? []),
    intendedObserver: a.intendedObserverId ? (ctx.people.get(a.intendedObserverId) ?? null) : null,
    intendedMode: (a.intendedMode as ObservationMode | null) ?? null,
    interactions: aInteractions,
    actions: ctx.isOwner
      ? ActivityLifecycle.allowed(
          a.status as ActivityStatus,
          { hasInteractions: aInteractions.length > 0 },
          [{ type: 'COMPLETE' }, { type: 'REOPEN' }, { type: 'CANCEL' }],
        )
      : [],
  };
};

type LoadedSkills = Awaited<Effect.Success<ReturnType<typeof loadSkills>>>;
type KpiRow = typeof schema.planKpi.$inferSelect;
type CheckpointRow = typeof schema.planKpiCheckpoint.$inferSelect;

/** People, skills, attributes and templates named anywhere on the plan page, in one round. */
const loadPlanRefs = Effect.fn('development.planRefs')(function* (
  tenantId: TenantId,
  ids: {
    readonly personIds: ReadonlyArray<PersonId>;
    readonly skillIds: ReadonlyArray<SkillId>;
    readonly attributeIds: ReadonlyArray<AttributeId>;
    readonly templateIds: ReadonlyArray<typeof schema.activityTemplate.$inferSelect.id>;
  },
) {
  const [people, skills, attrRefs, templates] = yield* Effect.all([
    loadPeople(tenantId, ids.personIds),
    loadSkills(tenantId, ids.skillIds),
    loadAttributeRefs(tenantId, ids.attributeIds),
    loadTemplates(tenantId, ids.templateIds),
  ]);
  return { people, skills, attrRefs, templates };
});

const toKpiView = (
  kpi: KpiRow,
  cps: ReadonlyArray<CheckpointRow>,
  ctx: {
    readonly plan: PlanRowFull;
    readonly on: IsoDate;
    readonly skills: LoadedSkills;
    readonly attrRefs: ReadonlyMap<AttributeId, AttributeRef>;
    readonly people: ReadonlyMap<PersonId, PersonSummary>;
    readonly canRecordCheckpoint: boolean;
  },
): PlanKpiView => {
  const linkedSkill = kpi.linkedSkillId ? ctx.skills.get(kpi.linkedSkillId) : undefined;
  return {
    ...toKpiSummary(kpi, cps, ctx.plan.periodStart, ctx.plan.periodEnd, ctx.on),
    description: kpi.description,
    linkedSkill: linkedSkill ? toSkillRef(linkedSkill) : null,
    linkedAttribute: (kpi.linkedAttributeId && ctx.attrRefs.get(kpi.linkedAttributeId)) || null,
    checkpoints: cps.map((c) => ({
      id: c.id,
      recordedOn: c.recordedOn,
      value: c.value,
      note: c.note,
      recordedBy: personFrom(ctx.people, c.recordedById),
      createdAt: c.createdAt.toISOString(),
    })),
    canRecordCheckpoint: ctx.canRecordCheckpoint,
  };
};

/** Focus skills with progress; a demonstration counts once per interaction inside the period. */
const toPlanSkillViews = (
  focus: ReadonlyArray<PlanSkillRow>,
  ctx: {
    readonly plan: PlanRowFull;
    readonly skills: LoadedSkills;
    readonly progressBySkillId: ReadonlyMap<SkillId, PlanView['skills'][number]['progress']>;
    readonly netCredits: ReadonlyMap<
      SkillId,
      ReadonlyArray<{ readonly demonstratedOn: IsoDate; readonly interactionId: InteractionId }>
    >;
  },
): PlanView['skills'] =>
  focus.flatMap((f) => {
    const loaded = ctx.skills.get(f.skillId);
    const progress = ctx.progressBySkillId.get(f.skillId);
    if (!loaded || !progress) return [];
    const demonstrationsInPeriod = new Set(
      (ctx.netCredits.get(f.skillId) ?? [])
        .filter(
          (c) => c.demonstratedOn >= ctx.plan.periodStart && c.demonstratedOn <= ctx.plan.periodEnd,
        )
        .map((c) => c.interactionId),
    ).size;
    return [
      {
        skill: toSkillRef(loaded),
        role: f.role,
        targetLevel: f.targetLevel,
        targetLevelName: LEVEL_NAMES[f.targetLevel],
        targetDemonstrations: f.targetDemonstrations,
        demonstrationsInPeriod,
        outcome: f.outcome,
        progress,
      },
    ];
  });

/** The plan's place in its family: the broader plan above, narrower plans below, the role it aims at. */
const planFamily = (rels: {
  readonly parent: { id: PlanId; title: string; tier: string } | undefined;
  readonly childRows: ReadonlyArray<{
    id: PlanId;
    title: string;
    tier: string;
    status: string;
    periodEnd: IsoDate;
  }>;
  readonly targetJobFamily: PlanView['targetJobFamily'] | undefined;
}): Pick<PlanView, 'targetJobFamily' | 'parentPlan' | 'childPlans'> => ({
  targetJobFamily: rels.targetJobFamily
    ? { id: rels.targetJobFamily.id, name: rels.targetJobFamily.name }
    : null,
  parentPlan: rels.parent
    ? { id: rels.parent.id, title: rels.parent.title, tier: rels.parent.tier as PlanTier }
    : null,
  childPlans: rels.childRows.map((c) => ({
    id: c.id,
    title: c.title,
    tier: c.tier as PlanTier,
    status: c.status as PlanStatus,
    periodEnd: c.periodEnd,
  })),
});

/** Observations on the plan's own tasks, or rating a plan skill during the plan's period. */
const observationsLinkedTo = (
  plan: PlanRowFull,
  activities: ReadonlyArray<ActivityRow>,
  focusIds: ReadonlyArray<SkillId>,
  recent: ReadonlyArray<RecentObservationItem & { readonly activityId: string }>,
): Array<RecentObservationItem> => {
  const planActivityIds = new Set<string>(activities.map((a) => a.id));
  const planSkillIds = new Set<SkillId>(focusIds);
  return recent
    .filter(
      (obs) =>
        planActivityIds.has(obs.activityId) ||
        (obs.occurredOn >= plan.periodStart &&
          obs.occurredOn <= plan.periodEnd &&
          obs.ratings.some((r) => planSkillIds.has(r.skill.id))),
    )
    .map(stripActivityId);
};

const countByStatus = (activities: ReadonlyArray<ActivityView>) => ({
  done: activities.filter((a) => a.status === 'done').length,
  underway: activities.filter((a) => a.status === 'underway').length,
  planned: activities.filter((a) => a.status === 'planned').length,
});

/** The owner, their coach or agreers, and their leader chain may log KPI checkpoints on a live plan. */
const mayRecordKpiCheckpoints = (
  plan: PlanRowFull,
  facts: Parameters<typeof planAgreers>[0],
  viewerId: PersonId,
  on: IsoDate,
) =>
  !PlanLifecycle.isTerminal(plan.status as PlanStatus) &&
  (plan.ownerId === viewerId ||
    planAgreers(facts, plan.ownerId, on).includes(viewerId) ||
    leaderChainOf(facts, plan.ownerId, on).includes(viewerId));

export const buildPlanView = Effect.fn('development.planView')(function* (
  actor: Actor,
  planId: PlanId,
) {
  const db = yield* Db;
  const [plan] = yield* db
    .select()
    .from(schema.plan)
    .where(and(eq(schema.plan.tenantId, actor.tenantId), eq(schema.plan.id, planId)));
  if (!plan) return yield* Effect.die(`invariant: plan ${planId} missing`);
  const on = yield* today;
  const timing = planTiming(plan.periodStart, plan.periodEnd, on);
  const isOwner = plan.ownerId === actor.personId;
  const {
    facts,
    activities,
    focus,
    planAttrs,
    planKpis,
    childRows,
    parent,
    targetJobFamily,
    interactions,
  } = yield* loadPlanRelations(actor.tenantId, plan);
  const focusIds = focus.map((f) => f.skillId);

  const [
    summaries,
    activitySkills,
    checkpointsByKpi,
    tryNext,
    attrProgresses,
    skillProgresses,
    netCredits,
    allRecentObs,
    heldInteractions,
  ] = yield* Effect.all([
    interactionSummaries(actor.tenantId, interactions, actor.personId, facts),
    loadActivitySkills(
      actor.tenantId,
      activities.map((a) => a.id),
    ),
    loadKpiCheckpoints(
      actor.tenantId,
      planKpis.map((k) => k.id),
    ),
    latestTryNext(actor, facts, plan.ownerId, on),
    attributeProgressFor(actor.tenantId, plan.ownerId, {
      attributeIds: planAttrs.map((a) => a.attributeId),
    }),
    progressFor(actor.tenantId, plan.ownerId, focusIds),
    netCreditsBySkill(actor.tenantId, plan.ownerId, focusIds),
    recentObservationsFor(actor, plan.ownerId, on, 40),
    heldInteractionsFor(actor.tenantId, isOwner, activities, interactions),
  ]);

  const coachId = coachesOf(facts, plan.ownerId, on)[0];
  const leaderId = leaderOf(facts, plan.ownerId, on);
  const { people, skills, attrRefs, templates } = yield* loadPlanRefs(actor.tenantId, {
    personIds: [
      plan.ownerId,
      ...(coachId ? [coachId] : []),
      ...(leaderId ? [leaderId] : []),
      ...(plan.agreedById ? [plan.agreedById] : []),
      ...(plan.endorsedById ? [plan.endorsedById] : []),
      ...activities.flatMap((a) => (a.intendedObserverId ? [a.intendedObserverId] : [])),
      ...[...checkpointsByKpi.values()].flat().map((c) => c.recordedById),
    ],
    skillIds: [
      ...focusIds,
      ...[...activitySkills.values()].flat(),
      ...planKpis.flatMap((k) => (k.linkedSkillId ? [k.linkedSkillId] : [])),
    ],
    attributeIds: planKpis.flatMap((k) => (k.linkedAttributeId ? [k.linkedAttributeId] : [])),
    templateIds: activities.flatMap((a) => (a.templateId ? [a.templateId] : [])),
  });

  const canRecordKpi = mayRecordKpiCheckpoints(plan, facts, actor.personId, on);

  const activityViews = activities.map((a) =>
    toActivityView(a, {
      interactions,
      summaries,
      templates,
      skills,
      activitySkills,
      people,
      isOwner,
    }),
  );
  const plannedActivities = activityViews.filter(
    (a) => a.origin === 'planned' && a.status !== 'canceled',
  );
  const progressBySkillId = new Map(skillProgresses.map((p) => [p.skill.id, p]));
  const attrProgressById = new Map(attrProgresses.map((a) => [a.attribute.id, a]));

  const linkedObservations = observationsLinkedTo(plan, activities, focusIds, allRecentObs);

  const kpiViews = planKpis.map((kpi) =>
    toKpiView(kpi, checkpointsByKpi.get(kpi.id) ?? [], {
      plan,
      on,
      skills,
      attrRefs,
      people,
      canRecordCheckpoint: canRecordKpi,
    }),
  );

  const optional = (id: PersonId | null | undefined): PersonSummary | null =>
    id ? (people.get(id) ?? null) : null;

  return {
    id: plan.id,
    tier: plan.tier as PlanTier,
    title: plan.title,
    intent: plan.intent,
    status: plan.status as PlanStatus,
    periodStart: plan.periodStart,
    periodEnd: plan.periodEnd,
    daysRemaining: timing.daysRemaining,
    timeElapsedPercent: timing.timeElapsedPercent,
    targetRole: plan.targetRole,
    ...planFamily({ parent, childRows, targetJobFamily }),
    owner: personFrom(people, plan.ownerId),
    coach: optional(coachId),
    leader: optional(leaderId),
    attributes: planAttrs.flatMap((pa) => {
      const progress = attrProgressById.get(pa.attributeId);
      return progress
        ? [{ attribute: progress.attribute, targetReadiness: pa.targetReadiness, progress }]
        : [];
    }),
    skills: toPlanSkillViews(focus, { plan, skills, progressBySkillId, netCredits }),
    kpis: kpiViews,
    agreedBy: optional(plan.agreedById),
    agreedAt: plan.agreedAt?.toISOString() ?? null,
    endorsedBy: optional(plan.endorsedById),
    closingSummary: plan.closingSummary,
    tryNextTime: tryNext,
    activities: activityViews,
    taskSummary: {
      ...countByStatus(plannedActivities),
      total: plannedActivities.length,
    },
    linkedObservations,
    heldInteractions,
    actions: planActions(
      plan,
      focus.length,
      planAttrs.length,
      plannedActivities.length,
      actor.personId,
      facts,
      on,
    ),
  } satisfies PlanView;
});

export const buildDevelopmentView = Effect.fn('development.view')(function* (
  actor: Actor,
  personId: PersonId,
) {
  const db = yield* Db;
  const on = yield* today;
  const [active, past, people, credits, attributes, recentObs] = yield* Effect.all([
    activePlansOf(actor.tenantId, personId),
    db
      .select()
      .from(schema.plan)
      .where(
        and(
          eq(schema.plan.tenantId, actor.tenantId),
          eq(schema.plan.ownerId, personId),
          notInArray(schema.plan.status, [...CURRENT_PLAN_STATES]),
        ),
      )
      .orderBy(desc(schema.plan.periodEnd)),
    loadPeople(actor.tenantId, [personId]),
    netCreditsBySkill(actor.tenantId, personId),
    attributeProgressFor(actor.tenantId, personId),
    recentObservationsFor(actor, personId, on),
  ]);
  const activePlans = yield* buildPlanCardSummaries(actor, active);
  const focusSkillIds = activePlans.flatMap((p) => p.skills.map((s) => s.skill.id));
  const allRelevantSkillIds = [...new Set([...focusSkillIds, ...credits.keys()])];
  const skillProgress = yield* progressFor(actor.tenantId, personId, allRelevantSkillIds);

  const activeByTier = {
    point_in_time: activePlans.filter((p) => p.tier === 'point_in_time').length,
    tactical: activePlans.filter((p) => p.tier === 'tactical').length,
    strategic: activePlans.filter((p) => p.tier === 'strategic').length,
  };
  const allKpis = activePlans.flatMap((p) => p.kpis);
  return {
    person: personFrom(people, personId),
    activePlans,
    pastPlans: past.map((p) => ({
      id: p.id,
      tier: p.tier as PlanTier,
      title: p.title,
      status: p.status as PlanStatus,
      periodStart: p.periodStart,
      periodEnd: p.periodEnd,
      targetRole: p.targetRole,
    })),
    attributes,
    skillProgress,
    recentObservations: recentObs.map(stripActivityId),
    summary: {
      activeByTier,
      totalKpis: allKpis.length,
      kpisOnTrackOrAchieved: allKpis.filter(
        (k) => k.status === 'on_track' || k.status === 'achieved',
      ).length,
      tasksDone: activePlans.reduce((n, p) => n + p.taskDone, 0),
      tasksTotal: activePlans.reduce((n, p) => n + p.taskTotal, 0),
    },
  } satisfies DevelopmentView;
});

export const canViewDevelopmentOf = Effect.fn('development.access')(function* (
  actor: Actor,
  subjectId: PersonId,
) {
  const facts = yield* loadRelationshipFacts(actor.tenantId);
  return (
    developmentAccess(facts, { viewerId: actor.personId, subjectId, on: yield* today }) !== 'none'
  );
});

export const buildInteractionView = Effect.fn('development.interactionView')(function* (
  actor: Actor,
  interactionId: InteractionId,
) {
  const db = yield* Db;
  const [interaction] = yield* db
    .select()
    .from(schema.interaction)
    .where(
      and(
        eq(schema.interaction.tenantId, actor.tenantId),
        eq(schema.interaction.id, interactionId),
      ),
    );
  if (!interaction) return undefined;
  const [activity] = yield* db
    .select()
    .from(schema.activity)
    .where(eq(schema.activity.id, interaction.activityId));
  const [evidence] = yield* db
    .select()
    .from(schema.evidence)
    .where(eq(schema.evidence.interactionId, interaction.id))
    .orderBy(desc(schema.evidence.createdAt));
  const facts = yield* loadRelationshipFacts(actor.tenantId);
  const eligible = eligibleObserversOf(facts, interaction.ownerId, interaction.occurredOn);
  const observations = yield* db
    .select()
    .from(schema.observation)
    .where(eq(schema.observation.interactionId, interaction.id));
  const priorObservers = new Set(
    [...(yield* netCreditsBySkill(actor.tenantId, interaction.ownerId)).values()]
      .flat()
      .map((r) => r.observerId),
  );
  const people = yield* loadPeople(actor.tenantId, [
    interaction.ownerId,
    ...eligible.map((e) => e.personId),
  ]);
  const isAuthor = evidence?.authorId === actor.personId;
  return {
    id: interaction.id,
    activityId: interaction.activityId,
    activityTitle: activity?.title ?? 'Work',
    occurredOn: interaction.occurredOn,
    kind: interaction.kind as InteractionKind,
    clientRef: interaction.clientRef,
    owner: personFrom(people, interaction.ownerId),
    evidence: evidence
      ? {
          status: evidence.status as EvidenceStatus,
          body: evidence.status === 'held' && !isAuthor ? null : evidence.body,
          holdReason: evidence.holdReason,
        }
      : null,
    eligibleObservers: eligible.map((e) => ({
      person: personFrom(people, e.personId),
      basis: e.basis,
      hint:
        priorObservers.size > 0 && !priorObservers.has(e.personId)
          ? `Would count as a new observer`
          : null,
      alreadyAsked: observations.some(
        (o) =>
          o.observerId === e.personId &&
          [...OPEN_OBSERVATION_STATES, 'signed'].includes(o.status as never),
      ),
    })),
  } satisfies InteractionView;
});
