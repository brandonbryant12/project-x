import { CurrentActor, type Actor, type CreatePlanKpiInput } from '@repo/api';
import {
  ActivityTemplateId,
  AttributeId,
  BusinessFunctionId,
  EngagementId,
  PersonId,
  ReportingLineId,
  RoleGrantId,
  SkillId,
  SkillIndicatorId,
  SkillVersionId,
  TenantId,
  type ActivityId,
  type ActivityTaskKind,
  type GrantRole,
  type InteractionKind,
  type IsoDate,
  type Level,
  type ObservationId,
  type ObservationMode,
  type PlanId,
  type PlanKpiId,
  type PlanSkillRole,
  type PlanTier,
} from '@repo/domain';
import { Db, schema } from '@repo/db';
import { asc, desc, eq } from 'drizzle-orm';
import { Clock, Effect } from 'effect';
import {
  activityEvent,
  addActivity,
  addPlanKpi,
  createPlan,
  logInteraction,
  planEvent,
  recordKpiCheckpoint,
} from '../features/development/use-cases.ts';
import { requestObservation, startObservation } from '../features/observations/use-cases/create.ts';
import { signObservation } from '../features/observations/use-cases/sign.ts';
import { transitionObservation } from '../features/observations/use-cases/transition.ts';
import { addDaysIso, fixedClock, today } from '../platform/time.ts';
import { SEED_ATTRIBUTES, SEED_SKILLS, SEED_TEMPLATES } from './seed-catalog.ts';

/**
 * Seeds a fictional firm (Northwind Wealth Partners). Directory and catalog are
 * inserted directly (they mirror external systems); every development record
 * (3 plan tiers, KPIs, checkpoints, tasks, interactions, observations, credits,
 * and badges) is created by running the real use cases as each persona so seeded
 * data obeys every rule and trigger.
 */
const TENANT_SLUG = 'northwind';

type Key =
  | 'rhea'
  | 'leo'
  | 'priya'
  | 'sam'
  | 'jordan'
  | 'maya'
  | 'daniel'
  | 'aisha'
  | 'tom'
  | 'grace'
  | 'marcus'
  | 'elena';

const PEOPLE: ReadonlyArray<{
  key: Key;
  name: string;
  title: string;
  fn: string;
  location: string;
  manager?: Key;
  grants?: ReadonlyArray<GrantRole>;
}> = [
  {
    key: 'rhea',
    name: 'Rhea Castillo',
    title: 'Managing Director',
    fn: 'Leadership',
    location: 'Boston',
    grants: ['tenant_admin'],
  },
  {
    key: 'leo',
    name: 'Leo Okonkwo',
    title: 'Branch Leader',
    fn: 'Leadership',
    location: 'Boston',
    manager: 'rhea',
  },
  {
    key: 'priya',
    name: 'Priya Raman',
    title: 'Branch Leader',
    fn: 'Leadership',
    location: 'Hartford',
    manager: 'rhea',
  },
  {
    key: 'sam',
    name: 'Sam Rivera',
    title: 'Senior Practice Coach',
    fn: 'Practice Development',
    location: 'Boston',
    manager: 'rhea',
    grants: ['coach'],
  },
  {
    key: 'jordan',
    name: 'Jordan Blake',
    title: 'Practice Coach',
    fn: 'Practice Development',
    location: 'Hartford',
    manager: 'rhea',
    grants: ['coach'],
  },
  {
    key: 'elena',
    name: 'Elena Brooks',
    title: 'Head of Practice Development',
    fn: 'Practice Development',
    location: 'Boston',
    manager: 'rhea',
  },

  {
    key: 'maya',
    name: 'Maya Chen',
    title: 'Financial Advisor',
    fn: 'Advisory',
    location: 'Boston',
    manager: 'leo',
  },
  {
    key: 'daniel',
    name: 'Daniel Okafor',
    title: 'Associate Advisor',
    fn: 'Advisory',
    location: 'Boston',
    manager: 'leo',
  },
  {
    key: 'aisha',
    name: 'Aisha Bello',
    title: 'Financial Advisor',
    fn: 'Advisory',
    location: 'Boston',
    manager: 'leo',
  },
  {
    key: 'tom',
    name: 'Tom Whitaker',
    title: 'Senior Financial Advisor',
    fn: 'Advisory',
    location: 'Hartford',
    manager: 'priya',
  },
  {
    key: 'marcus',
    name: 'Marcus Hill',
    title: 'Financial Advisor',
    fn: 'Advisory',
    location: 'Hartford',
    manager: 'priya',
  },
  {
    key: 'grace',
    name: 'Grace Liu',
    title: 'Client Service Associate',
    fn: 'Client Service',
    location: 'Hartford',
    manager: 'priya',
  },
];

const ENGAGEMENTS: ReadonlyArray<[coach: Key, coachee: Key]> = [
  ['sam', 'maya'],
  ['sam', 'daniel'],
  ['sam', 'leo'],
  ['jordan', 'aisha'],
  ['jordan', 'tom'],
];

const seedDirectoryAndCatalog = Effect.gen(function* () {
  const db = yield* Db;
  const tenantId = TenantId.generate();
  yield* db.insert(schema.tenant).values({
    id: tenantId,
    name: 'Northwind Wealth Partners',
    slug: TENANT_SLUG,
    timeZone: 'America/New_York',
  });
  const functions = new Map<string, BusinessFunctionId>();
  for (const name of new Set(PEOPLE.map((p) => p.fn))) {
    const id = BusinessFunctionId.generate();
    functions.set(name, id);
    yield* db.insert(schema.businessFunction).values({ id, tenantId, name });
  }
  const ids = new Map<Key, PersonId>(PEOPLE.map((p) => [p.key, PersonId.generate()]));
  const id = (key: Key) => ids.get(key) as PersonId;
  yield* db.insert(schema.person).values(
    PEOPLE.map((p) => ({
      id: id(p.key),
      tenantId,
      email: `${p.name.toLowerCase().replace(' ', '.')}@northwind.example`,
      displayName: p.name,
      title: p.title,
      location: p.location,
      businessFunctionId: functions.get(p.fn) ?? null,
    })),
  );
  const since = '2025-01-01' as IsoDate;
  yield* db.insert(schema.reportingLine).values(
    PEOPLE.flatMap((p) =>
      p.manager
        ? [
            {
              id: ReportingLineId.generate(),
              tenantId,
              managerId: id(p.manager),
              reportId: id(p.key),
              validFrom: since,
            },
          ]
        : [],
    ),
  );
  yield* db.insert(schema.roleGrant).values(
    PEOPLE.flatMap((p) =>
      (p.grants ?? []).map((role) => ({
        id: RoleGrantId.generate(),
        tenantId,
        personId: id(p.key),
        role,
        validFrom: since,
        source: 'seed',
      })),
    ),
  );
  yield* db.insert(schema.engagement).values(
    ENGAGEMENTS.map(([coach, coachee]) => ({
      id: EngagementId.generate(),
      tenantId,
      coachId: id(coach),
      coacheeId: id(coachee),
      proposedById: id(coachee),
      status: 'active',
      acceptedOn: '2025-06-01' as IsoDate,
    })),
  );
  yield* db.insert(schema.engagement).values({
    id: EngagementId.generate(),
    tenantId,
    coachId: id('jordan'),
    coacheeId: id('marcus'),
    proposedById: id('marcus'),
    status: 'proposed',
    note: 'I want to get better at volatility calls. Could we work on that this quarter?',
    expiresAt: new Date(Date.now() + 10 * 86_400_000),
  });

  const skills = new Map<string, SkillId>();
  for (const s of SEED_SKILLS) {
    const skillId = SkillId.generate();
    const versionId = SkillVersionId.generate();
    skills.set(s.slug, skillId);
    yield* db.insert(schema.skill).values({
      id: skillId,
      tenantId,
      slug: s.slug,
      name: s.name,
      summary: s.summary,
      domain: s.domain,
      outcome: s.outcome,
      tags: [...s.tags],
      resources: [...(s.resources ?? [])],
      suggestedKpis: [...(s.suggestedKpis ?? [])],
      status: 'published',
    });
    yield* db.insert(schema.skillVersion).values({
      id: versionId,
      tenantId,
      skillId,
      number: 1,
      publishedById: id('elena'),
      publishedAt: new Date(),
      changeNote: 'Starter catalog',
    });
    yield* db.insert(schema.skillLevel).values(
      s.levels.map((l, i) => ({
        tenantId,
        skillVersionId: versionId,
        level: i + 1,
        summary: l.summary,
      })),
    );
    yield* db.insert(schema.skillIndicator).values(
      s.levels.flatMap((l, i) =>
        l.indicators.map(([lineageKey, text], position) => ({
          id: SkillIndicatorId.generate(),
          tenantId,
          skillVersionId: versionId,
          level: i + 1,
          lineageKey,
          text,
          position,
        })),
      ),
    );
    yield* db
      .update(schema.skill)
      .set({ currentVersionId: versionId })
      .where(eq(schema.skill.id, skillId));
  }

  const attributes = new Map<string, AttributeId>();
  for (const [position, a] of SEED_ATTRIBUTES.entries()) {
    const attrId = AttributeId.generate();
    attributes.set(a.slug, attrId);
    yield* db.insert(schema.attribute).values({
      id: attrId,
      tenantId,
      slug: a.slug,
      name: a.name,
      summary: a.summary,
      category: a.category,
      targetRoles: [...a.targetRoles],
      recommendedKpis: [...a.recommendedKpis],
      status: 'published',
      position,
    });
    yield* db.insert(schema.attributeSkill).values(
      a.skills.map((s, skillPos) => ({
        tenantId,
        attributeId: attrId,
        skillId: skills.get(s.slug) as SkillId,
        weight: s.weight,
        expectedLevel: s.expectedLevel,
        position: skillPos,
      })),
    );
  }

  const templates = new Map<string, ActivityTemplateId>();
  for (const t of SEED_TEMPLATES) {
    const templateId = ActivityTemplateId.generate();
    templates.set(t.slug, templateId);
    yield* db.insert(schema.activityTemplate).values({
      id: templateId,
      tenantId,
      slug: t.slug,
      name: t.name,
      description: t.description,
      kind: t.kind,
      typicalMinutes: t.minutes,
      observationTip: t.tip,
      status: 'published',
    });
    yield* db.insert(schema.activityTemplateSkill).values(
      t.skills.map((slug, position) => ({
        tenantId,
        templateId,
        skillId: skills.get(slug) as SkillId,
        position,
      })),
    );
  }
  return { tenantId, id, skills, attributes, templates };
});

const scenario = (world: Effect.Success<typeof seedDirectoryAndCatalog>) =>
  Effect.gen(function* () {
    const db = yield* Db;
    const on = yield* today;
    const ago = (days: number) => addDaysIso(on, -days);
    const ahead = (days: number) => addDaysIso(on, days);
    const skill = (slug: string) => world.skills.get(slug) as SkillId;
    const attr = (slug: string) => world.attributes.get(slug) as AttributeId;
    const template = (slug: string) => world.templates.get(slug) as ActivityTemplateId;

    const actorOf = (key: Key): Actor => {
      const p = PEOPLE.find((x) => x.key === key);
      return {
        tenantId: world.tenantId,
        personId: world.id(key),
        displayName: p?.name ?? key,
        grants: [...(p?.grants ?? [])],
      };
    };
    const as = <A, E, R>(key: Key, effect: Effect.Effect<A, E, R>) =>
      Effect.provideService(effect, CurrentActor, actorOf(key));
    const onDay = <A, E, R>(daysAgo: number, effect: Effect.Effect<A, E, R>) =>
      Effect.provideService(
        effect,
        Clock.Clock,
        fixedClock(Date.parse(`${ago(daysAgo)}T17:00:00Z`)),
      );

    interface SeedPlanSpec {
      readonly owner: Key;
      readonly coach: Key;
      readonly tier: PlanTier;
      readonly title: string;
      readonly intent: string;
      readonly startedDaysAgo: number;
      readonly endsInDays: number;
      readonly targetRole?: string;
      readonly parentPlanId?: PlanId;
      readonly attributeSlugs?: ReadonlyArray<string>;
      readonly skills: ReadonlyArray<[slug: string, role: PlanSkillRole, targetLevel: Level]>;
      readonly tasks: ReadonlyArray<{
        readonly templateSlug?: string;
        readonly title: string;
        readonly description?: string;
        readonly taskKind?: ActivityTaskKind;
        readonly skillSlugs: ReadonlyArray<string>;
        readonly dueInDays: number;
      }>;
      readonly kpis?: ReadonlyArray<{
        readonly input: CreatePlanKpiInput;
        readonly checkpoints: ReadonlyArray<[daysAgo: number, value: number, note?: string]>;
      }>;
      readonly mode?: 'instant' | 'agreed' | 'proposed';
      readonly endorseBy?: Key;
    }

    const createSeedPlan = (spec: SeedPlanSpec) =>
      Effect.gen(function* () {
        const startActive = (spec.mode ?? 'instant') === 'instant';
        const planId: PlanId = yield* onDay(
          spec.startedDaysAgo,
          as(
            spec.owner,
            createPlan({
              tier: spec.tier,
              title: spec.title,
              intent: spec.intent,
              periodStart: ago(spec.startedDaysAgo),
              periodEnd: ahead(spec.endsInDays),
              targetRole: spec.targetRole ?? null,
              parentPlanId: spec.parentPlanId ?? null,
              attributeIds: (spec.attributeSlugs ?? []).map(attr),
              skills: spec.skills.map(([slug, role, targetLevel]) => ({
                skillId: skill(slug),
                role,
                targetLevel,
              })),
              startActive,
            }),
          ),
        );
        for (const t of spec.tasks) {
          const tpl = t.templateSlug
            ? SEED_TEMPLATES.find((x) => x.slug === t.templateSlug)
            : undefined;
          yield* onDay(
            spec.startedDaysAgo,
            as(
              spec.owner,
              addActivity(planId, {
                templateId: t.templateSlug ? template(t.templateSlug) : null,
                title: t.title,
                description: t.description ?? tpl?.description ?? '',
                taskKind: t.taskKind ?? 'observable_work',
                targetSkillIds: t.skillSlugs.map(skill),
                dueOn: ahead(t.dueInDays),
                intendedObserverId: world.id(spec.coach),
                intendedMode: 'saw_it',
              }),
            ),
          );
        }
        if (spec.mode === 'proposed' || spec.mode === 'agreed') {
          yield* onDay(spec.startedDaysAgo, as(spec.owner, planEvent(planId, 'PROPOSE')));
        }
        if (spec.mode === 'agreed') {
          yield* onDay(
            Math.max(spec.startedDaysAgo - 1, 0),
            as(spec.coach, planEvent(planId, 'AGREE')),
          );
        }
        if (spec.endorseBy) {
          yield* onDay(
            Math.max(spec.startedDaysAgo - 2, 0),
            as(spec.endorseBy, planEvent(planId, 'ENDORSE')),
          );
        }
        for (const k of spec.kpis ?? []) {
          const kpiId: PlanKpiId = yield* onDay(
            spec.startedDaysAgo,
            as(spec.owner, addPlanKpi(planId, k.input)),
          );
          for (const [daysAgo, value, note] of k.checkpoints) {
            yield* onDay(
              daysAgo,
              as(
                spec.owner,
                recordKpiCheckpoint(planId, kpiId, {
                  recordedOn: ago(daysAgo),
                  value,
                  note: note ?? null,
                }),
              ),
            );
          }
        }
        return planId;
      });

    const activityOf = (planId: PlanId, index: number) =>
      db
        .select({ id: schema.activity.id })
        .from(schema.activity)
        .where(eq(schema.activity.planId, planId))
        .orderBy(asc(schema.activity.position), asc(schema.activity.createdAt))
        .pipe(Effect.map((rows) => rows[index]?.id as ActivityId));

    const log = (
      owner: Key,
      activityId: ActivityId,
      daysAgo: number,
      kind: InteractionKind,
      reflection: string,
    ) =>
      onDay(
        daysAgo,
        as(
          owner,
          logInteraction({
            activityId,
            adHocTitle: null,
            adHocSkillIds: [],
            occurredOn: ago(daysAgo),
            kind,
            clientRef: null,
            reflection,
          }),
        ),
      );

    const observe = (
      owner: Key,
      observer: Key,
      interactionId: Effect.Success<ReturnType<typeof log>>,
      mode: ObservationMode,
      ratings: ReadonlyArray<[string, Level]>,
      saw: string,
      next: string,
      daysAgo: number,
    ) =>
      Effect.gen(function* () {
        const obsId: ObservationId = yield* onDay(
          daysAgo,
          as(
            owner,
            requestObservation({
              interactionId,
              observerId: world.id(observer),
              mode,
              skillIds: ratings.map(([s]) => skill(s)),
              note: null,
            }),
          ),
        );
        yield* onDay(
          Math.max(daysAgo - 1, 0),
          as(
            observer,
            signObservation(obsId, {
              version: 1,
              mode,
              ratings: ratings.map(([s, level]) => ({
                skillId: skill(s),
                level,
                indicatorIds: [],
                credit: true,
              })),
              narrativeSaw: saw,
              narrativeNext: next,
            }),
          ),
        );
        return obsId;
      });

    // ═══════════════════════════════════════════════════════════════════════
    // MAYA CHEN (Hero persona): ALL 3 PLAN TIERS running concurrently!
    // 1) Strategic (6 months) -> Client Advisory Mastery -> Senior Financial Advisor
    // 2) Tactical (5 weeks, child of Strategic) -> Rate volatility coaching + KPIs
    // 3) Point-in-Time (2 weeks) -> Sharpen household trade-off discovery sprint
    // ═══════════════════════════════════════════════════════════════════════
    const mayaStrategic = yield* createSeedPlan({
      owner: 'maya',
      coach: 'sam',
      tier: 'strategic',
      title: 'Grow into Senior Financial Advisor',
      intent:
        'Lead complex household discovery and planning independently while guiding clients smoothly through market volatility.',
      startedDaysAgo: 70,
      endsInDays: 110,
      targetRole: 'Senior Financial Advisor',
      attributeSlugs: ['client-advisory-mastery'],
      skills: [
        ['client-discovery', 'primary', 3],
        ['goals-based-planning', 'primary', 3],
        ['behavioral-coaching', 'secondary', 3],
      ],
      tasks: [
        {
          templateSlug: 'discovery-meeting',
          title: 'Discovery meetings with new households',
          skillSlugs: ['client-discovery'],
          dueInDays: 35,
        },
        {
          templateSlug: 'annual-review',
          title: 'Lead live what-if planning scenarios in annual reviews',
          skillSlugs: ['goals-based-planning'],
          dueInDays: 60,
        },
        {
          title: 'Mid-point Senior Advisor readiness review with Leo & Sam',
          description: 'Review Client Advisory Mastery readiness, badges, and KPI progression.',
          taskKind: 'milestone',
          skillSlugs: ['client-discovery', 'goals-based-planning'],
          dueInDays: 25,
        },
      ],
      kpis: [
        {
          input: {
            name: 'Discovery-to-plan conversion rate',
            description:
              'Percentage of new discovery meetings resulting in an adopted goals-based plan.',
            metricKind: 'percentage',
            unit: '%',
            direction: 'higher_is_better',
            baselineValue: 42,
            targetValue: 70,
            linkedSkillId: skill('client-discovery'),
            linkedAttributeId: attr('client-advisory-mastery'),
          },
          checkpoints: [
            [52, 51, 'Adopted structured discovery guide across new prospects'],
            [
              31,
              58,
              'Summarizing household priorities before product options lifted follow-through',
            ],
            [10, 64, 'Four of six recent discovery households adopted full written plans'],
          ],
        },
        {
          input: {
            name: 'Annual plan action follow-through',
            description:
              'Share of reviewed households completing agreed next steps within 60 days.',
            metricKind: 'percentage',
            unit: '%',
            direction: 'higher_is_better',
            baselineValue: 55,
            targetValue: 80,
            linkedSkillId: skill('goals-based-planning'),
            linkedAttributeId: attr('client-advisory-mastery'),
          },
          checkpoints: [
            [45, 66, 'Closing every review with two dated household actions'],
            [24, 74, 'Live scenario modeling increased partner alignment'],
            [6, 78, 'Nearly at target across Q4 annual reviews'],
          ],
        },
      ],
      mode: 'agreed',
      endorseBy: 'leo',
    });

    const mayaTactical = yield* createSeedPlan({
      owner: 'maya',
      coach: 'sam',
      tier: 'tactical',
      title: 'Steady clients through rate volatility',
      intent:
        'Reach rate-sensitive households early, name emotion before numbers, and keep long-term plans on track.',
      startedDaysAgo: 24,
      endsInDays: 14,
      parentPlanId: mayaStrategic,
      attributeSlugs: ['client-advisory-mastery'],
      skills: [
        ['behavioral-coaching', 'primary', 3],
        ['explaining-simply', 'secondary', 2],
        ['transparency', 'secondary', 2],
      ],
      tasks: [
        {
          title: 'Segment top 15 rate-sensitive households for proactive outreach',
          description: 'Prioritize households with upcoming liquidity or retirement windows.',
          taskKind: 'practice',
          skillSlugs: ['behavioral-coaching'],
          dueInDays: -10,
        },
        {
          templateSlug: 'volatility-check-in',
          title: 'Proactive volatility check-in calls',
          skillSlugs: ['behavioral-coaching', 'explaining-simply'],
          dueInDays: 6,
        },
        {
          title: 'Review two volatility call recordings with Sam',
          description:
            'Check pacing between acknowledging concern and reconnecting to long-term goals.',
          taskKind: 'practice',
          skillSlugs: ['behavioral-coaching'],
          dueInDays: -4,
        },
        {
          title: 'Hold end-of-sprint volatility debrief with branch team',
          description: 'Share phrasing that helped anxious clients pause impulsive moves.',
          taskKind: 'milestone',
          skillSlugs: ['behavioral-coaching', 'explaining-simply'],
          dueInDays: 12,
        },
      ],
      kpis: [
        {
          input: {
            name: 'Proactive volatility check-in calls',
            description: 'Weekly proactive calls completed with worried households.',
            metricKind: 'number',
            unit: 'calls/wk',
            direction: 'higher_is_better',
            baselineValue: 2,
            targetValue: 6,
            linkedSkillId: skill('behavioral-coaching'),
          },
          checkpoints: [
            [18, 4, 'Blocked Tuesday and Thursday mornings for outreach'],
            [11, 5, 'Consistent cadence with pre-call goal notes'],
            [3, 5, 'Five proactive calls logged this week'],
          ],
        },
        {
          input: {
            name: 'Clients staying invested post-call',
            description:
              'Share of worried clients keeping their long-term allocation after coaching.',
            metricKind: 'percentage',
            unit: '%',
            direction: 'higher_is_better',
            baselineValue: 72,
            targetValue: 90,
            linkedSkillId: skill('behavioral-coaching'),
          },
          checkpoints: [
            [16, 85, 'Two-week checkpoint technique prevented impulsive cash moves'],
            [4, 92, 'Exceeded target across all October and November calls'],
          ],
        },
      ],
      mode: 'instant',
    });

    const mayaSprint = yield* createSeedPlan({
      owner: 'maya',
      coach: 'sam',
      tier: 'point_in_time',
      title: 'Sharpen household trade-off discovery',
      intent: 'Ask each partner separately about goal trade-offs before presenting projections.',
      startedDaysAgo: 7,
      endsInDays: 7,
      parentPlanId: mayaStrategic,
      skills: [['client-discovery', 'primary', 3]],
      tasks: [
        {
          title: 'Rehearse 5 open partner trade-off prompts',
          description: 'Use the Level 3 discovery playbook before this week’s household meetings.',
          taskKind: 'practice',
          skillSlugs: ['client-discovery'],
          dueInDays: -3,
        },
        {
          templateSlug: 'discovery-meeting',
          title: 'Test partner trade-off questions in two new discovery calls',
          skillSlugs: ['client-discovery'],
          dueInDays: 3,
        },
        {
          templateSlug: 'discovery-meeting',
          title: 'Live discovery observation with Sam this Friday',
          skillSlugs: ['client-discovery'],
          dueInDays: 5,
        },
      ],
      mode: 'instant',
    });

    // Mark completed practice tasks cleanly via ActivityLifecycle!
    yield* onDay(14, as('maya', activityEvent(yield* activityOf(mayaTactical, 0), 'COMPLETE')));
    yield* onDay(5, as('maya', activityEvent(yield* activityOf(mayaTactical, 2), 'COMPLETE')));
    yield* onDay(4, as('maya', activityEvent(yield* activityOf(mayaSprint, 0), 'COMPLETE')));

    // Maya's real-work interactions & observations (earns Client discovery L2 & L3 badges!)
    const mayaDiscovery = yield* activityOf(mayaStrategic, 0);
    const mayaPlanning = yield* activityOf(mayaStrategic, 1);
    const mayaVolatility = yield* activityOf(mayaTactical, 1);
    const mayaSprintCall = yield* activityOf(mayaSprint, 1);

    const i1 = yield* log(
      'maya',
      mayaDiscovery,
      56,
      'client_meeting',
      'First meeting with a couple planning an early retirement. Used the discovery guide and spent most of the hour on what retirement would look like day to day.',
    );
    yield* observe(
      'maya',
      'sam',
      i1,
      'saw_it',
      [['client-discovery', 3]],
      'Maya asked what a good Tuesday in retirement would look like, then summarized their three priorities back before showing any numbers. The couple visibly relaxed.',
      'Next time, ask each partner separately about trade-offs; one of them deferred a lot.',
      56,
    );

    const i2 = yield* log(
      'maya',
      mayaDiscovery,
      30,
      'client_meeting',
      'Discovery with a business owner planning an exit next year. Recorded with consent for review with my leader.',
    );
    yield* observe(
      'maya',
      'leo',
      i2,
      'reviewed_work',
      [
        ['client-discovery', 3],
        ['goals-based-planning', 2],
      ],
      'In the recording Maya surfaced the owner’s worry about staff after the sale, which had not been raised. She held off on liquidity math until priorities were clear.',
      'Bring that staff concern into a side-by-side scenario at the next planning meeting.',
      30,
    );

    const i3 = yield* log(
      'maya',
      mayaVolatility,
      20,
      'client_meeting',
      'Called three anxious households after the rate spike. One wanted to move entirely to cash.',
    );
    yield* observe(
      'maya',
      'sam',
      i3,
      'saw_it',
      [['behavioral-coaching', 2]],
      'Maya named the client’s fear before giving any information and brought the conversation back to the plan’s timeline. She avoided predicting short-term markets.',
      'Try asking what would need to be true to stay invested, rather than offering the answer.',
      20,
    );

    const i4 = yield* log(
      'maya',
      mayaPlanning,
      14,
      'client_meeting',
      'Annual plan review where we modeled retiring two years earlier versus funding grandkids’ college.',
    );
    yield* observe(
      'maya',
      'sam',
      i4,
      'saw_it',
      [['goals-based-planning', 3]],
      'Maya ran the live what-if comparison cleanly and checked genuine commitment to each savings trade-off instead of rushing to signatures.',
      'Send a 3-bullet recap of the chosen scenario within 24 hours.',
      14,
    );

    const i5 = yield* log(
      'maya',
      mayaSprintCall,
      5,
      'client_meeting',
      'Second discovery meeting with a widow taking over household finances. Asked explicitly what to keep and what to change.',
    );
    yield* observe(
      'maya',
      'sam',
      i5,
      'discussed',
      [['client-discovery', 3]],
      'In our debrief Maya described pausing to let the client talk about her late spouse’s approach, then confirming her own comfort level with decision pacing.',
      'Ask her next time how confident she feels making decisions alone, and write it down.',
      5,
    );

    const i6 = yield* log(
      'maya',
      mayaVolatility,
      2,
      'client_meeting',
      'Follow-up call with the client who wanted to move to cash. We agreed a checkpoint in two weeks instead.',
    );
    yield* as(
      'maya',
      requestObservation({
        interactionId: i6,
        observerId: world.id('leo'),
        mode: 'reviewed_work',
        skillIds: [skill('behavioral-coaching')],
        note: 'Could you listen to the recording? I tried your checkpoint idea.',
      }),
    );

    // ═══════════════════════════════════════════════════════════════════════
    // DANIEL OKAFOR: Active Tactical Plan + Proposed Point-in-Time Sprint waiting on Sam
    // ═══════════════════════════════════════════════════════════════════════
    yield* createSeedPlan({
      owner: 'daniel',
      coach: 'sam',
      tier: 'tactical',
      title: 'Build discovery & planning rhythm',
      intent: 'Run consistent structured discovery notes before presenting goals-based templates.',
      startedDaysAgo: 28,
      endsInDays: 14,
      skills: [
        ['client-discovery', 'primary', 2],
        ['goals-based-planning', 'secondary', 2],
      ],
      tasks: [
        {
          templateSlug: 'discovery-meeting',
          title: 'Shadow and co-lead three new household discovery meetings',
          skillSlugs: ['client-discovery'],
          dueInDays: 7,
        },
        {
          templateSlug: 'proposal-walkthrough',
          title: 'Draft goals-based plan summary for pre-meeting coach review',
          skillSlugs: ['goals-based-planning'],
          dueInDays: 12,
        },
      ],
      kpis: [
        {
          input: {
            name: 'Structured discovery notes completed',
            description:
              'Share of client discovery calls with goals captured in the client’s own words.',
            metricKind: 'percentage',
            unit: '%',
            direction: 'higher_is_better',
            baselineValue: 40,
            targetValue: 85,
            linkedSkillId: skill('client-discovery'),
          },
          checkpoints: [
            [18, 55, 'Added goal summary checklist to CRM prep'],
            [6, 68, 'Improving steadily across associate-led calls'],
          ],
        },
      ],
      mode: 'agreed',
    });

    const danielSprint = yield* createSeedPlan({
      owner: 'daniel',
      coach: 'sam',
      tier: 'point_in_time',
      title: 'Plain-language proposal walkthroughs',
      intent:
        'Clients nod but I am not sure they follow me; practice one-idea visuals and teach-back.',
      startedDaysAgo: 5,
      endsInDays: 14,
      skills: [['explaining-simply', 'primary', 2]],
      tasks: [
        {
          templateSlug: 'proposal-walkthrough',
          title: 'Walk households through proposals using a one-page visual',
          skillSlugs: ['explaining-simply'],
          dueInDays: 10,
        },
      ],
      mode: 'proposed',
    });
    const danielActivity = yield* activityOf(danielSprint, 0);
    const d1 = yield* log(
      'daniel',
      danielActivity,
      3,
      'presentation',
      'Walked a young family through their education savings proposal using a simple drawing of the timeline.',
    );
    yield* as(
      'daniel',
      requestObservation({
        interactionId: d1,
        observerId: world.id('sam'),
        mode: 'discussed',
        skillIds: [skill('explaining-simply')],
        note: null,
      }),
    );

    // ═══════════════════════════════════════════════════════════════════════
    // AISHA BELLO: Active Tactical Plan + Returned observation + Privacy hold
    // ═══════════════════════════════════════════════════════════════════════
    const aishaPlan = yield* createSeedPlan({
      owner: 'aisha',
      coach: 'jordan',
      tier: 'tactical',
      title: 'Proactive fee transparency in annual reviews',
      intent:
        'Raise fees clearly at the start of every review instead of waiting for clients to ask.',
      startedDaysAgo: 25,
      endsInDays: 17,
      skills: [
        ['transparency', 'primary', 3],
        ['explaining-simply', 'secondary', 3],
      ],
      tasks: [
        {
          templateSlug: 'fees-conversation',
          title: 'Raise fees in every annual review',
          skillSlugs: ['transparency', 'explaining-simply'],
          dueInDays: 10,
        },
      ],
      kpis: [
        {
          input: {
            name: 'Reviews opening with fee discussion',
            description: 'Percentage of annual reviews raising advisory fees proactively.',
            metricKind: 'percentage',
            unit: '%',
            direction: 'higher_is_better',
            baselineValue: 25,
            targetValue: 80,
            linkedSkillId: skill('transparency'),
          },
          checkpoints: [
            [15, 45, 'Added fee agenda line to pre-meeting note'],
            [4, 60, 'Clients responded positively to proactive framing'],
          ],
        },
      ],
      mode: 'agreed',
    });
    const aishaActivity = yield* activityOf(aishaPlan, 0);
    const a1 = yield* log(
      'aisha',
      aishaActivity,
      6,
      'client_meeting',
      'Raised the advisory fee at the start of the annual review and compared it with what they would pay elsewhere.',
    );
    const a1Obs = yield* as(
      'aisha',
      requestObservation({
        interactionId: a1,
        observerId: world.id('jordan'),
        mode: 'discussed',
        skillIds: [skill('transparency')],
        note: null,
      }),
    );
    yield* as(
      'jordan',
      transitionObservation(a1Obs, {
        event: 'RETURN',
        note: 'Tell me more about how they reacted when you compared the fee. What did you say next?',
      }),
    );
    yield* log(
      'aisha',
      aishaActivity,
      1,
      'client_meeting',
      'Mrs. Patterson asked about fees on her account number 4417 2291 before I could raise it.',
    );

    // ═══════════════════════════════════════════════════════════════════════
    // TOM WHITAKER: Strategic Plan -> Lead Private Wealth Advisor (2 Attributes!)
    // ═══════════════════════════════════════════════════════════════════════
    const tomPlan = yield* createSeedPlan({
      owner: 'tom',
      coach: 'jordan',
      tier: 'strategic',
      title: 'Transition to Lead Private Wealth Advisor',
      intent:
        'Deepen multi-generational household relationships and keep clients steady through market cycles.',
      startedDaysAgo: 72,
      endsInDays: 108,
      targetRole: 'Lead Private Wealth Advisor',
      attributeSlugs: ['book-growth-stewardship', 'client-advisory-mastery'],
      skills: [
        ['relationship-deepening', 'primary', 3],
        ['behavioral-coaching', 'primary', 3],
        ['book-stewardship', 'secondary', 3],
        ['complex-case-collaboration', 'secondary', 2],
      ],
      tasks: [
        {
          templateSlug: 'volatility-check-in',
          title: 'Volatility calls with long-standing households',
          skillSlugs: ['behavioral-coaching'],
          dueInDays: 30,
        },
        {
          templateSlug: 'next-gen-meeting',
          title: 'Host next-generation family planning meetings',
          skillSlugs: ['relationship-deepening'],
          dueInDays: 60,
        },
        {
          templateSlug: 'joint-meeting',
          title: 'Co-lead complex estate reviews with specialist partners',
          skillSlugs: ['complex-case-collaboration', 'relationship-deepening'],
          dueInDays: 75,
        },
      ],
      kpis: [
        {
          input: {
            name: 'Next-gen family meetings held',
            description:
              'Substantive conversations with adult children or heirs of existing households.',
            metricKind: 'number',
            unit: 'meetings',
            direction: 'higher_is_better',
            baselineValue: 1,
            targetValue: 6,
            linkedAttributeId: attr('book-growth-stewardship'),
          },
          checkpoints: [
            [50, 2, 'Invited adult children into two annual family reviews'],
            [22, 4, 'Two dedicated next-gen goal sessions completed'],
          ],
        },
        {
          input: {
            name: 'Warm client introductions',
            description: 'Qualified introductions from advocate households.',
            metricKind: 'number',
            unit: 'intros',
            direction: 'higher_is_better',
            baselineValue: 2,
            targetValue: 8,
            linkedSkillId: skill('relationship-deepening'),
          },
          checkpoints: [
            [42, 3, 'Grounded ask in ideal household profile'],
            [14, 5, 'Two new family referrals following quarterly reviews'],
          ],
        },
      ],
      mode: 'agreed',
      endorseBy: 'priya',
    });

    const tomActivity = yield* activityOf(tomPlan, 0);
    const t1 = yield* log(
      'tom',
      tomActivity,
      68,
      'client_meeting',
      'Call with a retired client who wanted to sell everything after a bad week.',
    );
    yield* observe(
      'tom',
      'priya',
      t1,
      'saw_it',
      [['behavioral-coaching', 3]],
      'Tom asked the client what the money was for and let him answer at length. He reframed the drop against the twenty-year plan, and the client chose to wait.',
      'Share how you set up that question with the newer advisors.',
      68,
    );
    const t2 = yield* log(
      'tom',
      tomActivity,
      40,
      'client_meeting',
      'Quarterly call with a couple nervous about rates.',
    );
    yield* observe(
      'tom',
      'jordan',
      t2,
      'saw_it',
      [['behavioral-coaching', 3]],
      'Tom asked questions until the couple reached the decision themselves and agreed a checkpoint for next quarter rather than making a change.',
      'Write down the questions you use; others could learn from them.',
      40,
    );
    const t3 = yield* log(
      'tom',
      tomActivity,
      12,
      'client_meeting',
      'Call with a client whose neighbor had sold out of equities.',
    );
    yield* observe(
      'tom',
      'jordan',
      t3,
      'reviewed_work',
      [['behavioral-coaching', 3]],
      'On the recording Tom acknowledged the social pressure first, then reconnected to the client’s own goals without arguing with the neighbor’s choice.',
      'Keep going; consider running a team session on this.',
      12,
    );

    // ═══════════════════════════════════════════════════════════════════════
    // LEO OKONKWO: Strategic Leadership Plan -> Regional Director
    // ═══════════════════════════════════════════════════════════════════════
    yield* createSeedPlan({
      owner: 'leo',
      coach: 'sam',
      tier: 'strategic',
      title: 'Build an observation-first branch culture',
      intent:
        'Spend more time observing real client work and less time reviewing production spreadsheets.',
      startedDaysAgo: 65,
      endsInDays: 115,
      targetRole: 'Regional Director',
      attributeSlugs: ['advisory-leadership'],
      skills: [
        ['coaching-your-team', 'primary', 3],
        ['strategic-practice-leadership', 'secondary', 3],
      ],
      tasks: [
        {
          templateSlug: 'team-huddle',
          title: 'Weekly huddles focused on one observable skill',
          skillSlugs: ['coaching-your-team'],
          dueInDays: 30,
        },
        {
          title: 'Monthly observation calibration session with Sam & Priya',
          description: 'Review two anonymized recordings together to align rating standards.',
          taskKind: 'milestone',
          skillSlugs: ['strategic-practice-leadership'],
          dueInDays: 45,
        },
      ],
      kpis: [
        {
          input: {
            name: 'Monthly first-hand observations given',
            description: 'Signed live or recorded advisor observations completed each month.',
            metricKind: 'number',
            unit: 'obs/mo',
            direction: 'higher_is_better',
            baselineValue: 3,
            targetValue: 12,
            linkedSkillId: skill('coaching-your-team'),
          },
          checkpoints: [
            [40, 6, 'Paired on two client calls per week'],
            [14, 9, 'Consistent weekly cadence across Boston advisors'],
          ],
        },
        {
          input: {
            name: 'Direct reports observed every 30 days',
            description: 'Percentage of Boston reports receiving a signed observation monthly.',
            metricKind: 'percentage',
            unit: '%',
            direction: 'higher_is_better',
            baselineValue: 50,
            targetValue: 100,
            linkedAttributeId: attr('advisory-leadership'),
          },
          checkpoints: [
            [35, 75, 'Three of four advisors observed this month'],
            [8, 83, 'Scheduled final observation for next week'],
          ],
        },
      ],
      mode: 'agreed',
    });

    const huddle = yield* as(
      'sam',
      startObservation({
        subjectId: world.id('leo'),
        activityId: null,
        title: 'Monday team huddle',
        occurredOn: ago(5),
        kind: 'team_conversation',
        mode: 'saw_it',
        skillIds: [skill('coaching-your-team')],
      }),
    );
    const [row] = yield* db
      .select({ version: schema.observation.version })
      .from(schema.observation)
      .where(eq(schema.observation.id, huddle));
    yield* as(
      'sam',
      signObservation(huddle, {
        version: row?.version ?? 1,
        mode: 'saw_it',
        ratings: [
          {
            skillId: skill('coaching-your-team'),
            level: 2,
            indicatorIds: [],
            credit: true,
          },
        ],
        narrativeSaw:
          'Leo opened the huddle with one advisor’s recorded call and asked the team what they noticed before giving his view. Two people left with a specific thing to try.',
        narrativeNext: 'Follow up on those two commitments at next week’s huddle.',
      }),
    );

    // ═══════════════════════════════════════════════════════════════════════
    // MARCUS HILL: Completed past Point-in-Time plan + clean onboarding state
    // ═══════════════════════════════════════════════════════════════════════
    const marcusPast = yield* createSeedPlan({
      owner: 'marcus',
      coach: 'priya',
      tier: 'point_in_time',
      title: 'Book review prioritization sprint',
      intent: 'Segment priority households by need before Q4 outreach.',
      startedDaysAgo: 40,
      endsInDays: -20,
      skills: [['book-stewardship', 'primary', 2]],
      tasks: [
        {
          templateSlug: 'book-review',
          title: 'Segment top 20 households by upcoming life events',
          skillSlugs: ['book-stewardship'],
          dueInDays: -25,
        },
      ],
      mode: 'instant',
    });
    yield* onDay(26, as('marcus', activityEvent(yield* activityOf(marcusPast, 0), 'COMPLETE')));
    yield* onDay(22, as('marcus', planEvent(marcusPast, 'COMPLETE')));
  });

/** Seeds the fictional firm if absent. Used by `pnpm db:seed` and by scenario tests. */
export const seedWorld = Effect.gen(function* () {
  const db = yield* Db;
  const [existing] = yield* db
    .select()
    .from(schema.tenant)
    .where(eq(schema.tenant.slug, TENANT_SLUG));
  if (existing) {
    yield* Effect.logInfo('seed: tenant already exists; run `pnpm db:reset` to start over');
    return undefined;
  }
  const world = yield* seedDirectoryAndCatalog;
  yield* scenario(world);
  const badges = yield* db
    .select()
    .from(schema.badgeAward)
    .orderBy(desc(schema.badgeAward.awardedAt));
  yield* Effect.logInfo(
    `seed: done — ${PEOPLE.length} people, ${SEED_SKILLS.length} skills, ${SEED_ATTRIBUTES.length} attributes, ${badges.length} badges awarded`,
  );
  return world;
});

export type SeedKey = Key;
