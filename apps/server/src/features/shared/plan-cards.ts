/** Plan cards and their shared pieces: one loader for Home, Plans, Team and People. */
import type {
  Actor,
  InteractionSummary,
  PlanCardSummary,
  PlanKpiSummary,
  PlanTryNextTime,
  ProgressView,
} from '@repo/api';
import {
  OPEN_OBSERVATION_STATES,
  PlanLifecycle,
  canReadNarrative,
  daysBetweenIso,
  eligibleObserversOf,
  evaluateKpi,
  leaderChainOf,
  type ActivityStatus,
  type ActivityTaskKind,
  type EvidenceStatus,
  type InteractionId,
  type InteractionKind,
  type IsoDate,
  type KpiDirection,
  type KpiMetricKind,
  type ObservationStatus,
  type PersonId,
  type PlanId,
  type PlanEventType,
  type PlanStatus,
  type PlanTier,
  type RelationshipFacts,
  type SkillId,
  type TenantId,
} from '@repo/domain';
import { Db, schema } from '@repo/db';
import { and, asc, desc, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import { Effect } from 'effect';
import { today } from '../../platform/time.ts';
import {
  loadKpiCheckpoints,
  loadPlanAttributes,
  loadPlanKpis,
  loadPlanSkills,
} from './catalog-reads.ts';
import { loadPeople, personFrom } from './people.ts';
import { planAgreers, type PlanRow } from './plans.ts';
import { netCreditsBySkill, progressFor } from './recognition.ts';
import { loadRelationshipFacts } from './relationships.ts';
import { loadAttributeRefs, loadSkills, toSkillRef } from './skills.ts';

const clamp = (min: number, max: number, n: number) => Math.max(min, Math.min(max, n));

export const planTiming = (periodStart: IsoDate, periodEnd: IsoDate, asOf: IsoDate) => {
  const total = Math.max(1, daysBetweenIso(periodStart, periodEnd));
  const elapsed = clamp(0, total, daysBetweenIso(periodStart, asOf));
  const daysRemaining = Math.max(0, daysBetweenIso(asOf, periodEnd));
  const timeElapsedPercent = clamp(0, 100, Math.round((elapsed / total) * 100));
  return { daysRemaining, timeElapsedPercent };
};

/** Plan events the viewer may send, from lifecycle (can) ∩ policy (who). */
export const planActions = (
  plan: PlanRow,
  focusSkillCount: number,
  attributeCount: number,
  activityCount: number,
  viewerId: PersonId,
  facts: RelationshipFacts,
  on: IsoDate,
): ReadonlyArray<PlanEventType> => {
  const isOwner = plan.ownerId === viewerId;
  const canAgree = planAgreers(facts, plan.ownerId, on).includes(viewerId);
  const inChain = leaderChainOf(facts, plan.ownerId, on).includes(viewerId);
  const facts$ = {
    focusSkillCount,
    attributeCount,
    activityCount,
    tier: plan.tier as PlanTier,
    endorsed: plan.endorsedById !== null,
  };
  const allowedByPolicy: Record<PlanEventType, boolean> = {
    PROPOSE: isOwner,
    REVISE: isOwner || canAgree,
    AGREE: canAgree && !isOwner,
    ENDORSE: inChain && !isOwner,
    PAUSE: isOwner,
    RESUME: isOwner,
    COMPLETE: isOwner,
    CANCEL: isOwner,
    EXPIRE: false,
  };
  return PlanLifecycle.allowed(
    plan.status as PlanStatus,
    facts$,
    PlanLifecycle.events.filter((e) => allowedByPolicy[e]).map((type) => ({ type })),
  );
};

export const toKpiSummary = (
  kpi: typeof schema.planKpi.$inferSelect,
  checkpoints: ReadonlyArray<typeof schema.planKpiCheckpoint.$inferSelect>,
  periodStart: IsoDate,
  periodEnd: IsoDate,
  asOf: IsoDate,
): PlanKpiSummary => {
  const eval$ = evaluateKpi({
    baselineValue: kpi.baselineValue,
    targetValue: kpi.targetValue,
    currentValue: kpi.currentValue,
    direction: kpi.direction as KpiDirection,
    checkpointCount: checkpoints.length,
    periodStart,
    periodEnd,
    asOf,
  });
  return {
    id: kpi.id,
    name: kpi.name,
    unit: kpi.unit,
    metricKind: kpi.metricKind as KpiMetricKind,
    direction: kpi.direction as KpiDirection,
    baselineValue: kpi.baselineValue,
    targetValue: kpi.targetValue,
    currentValue: kpi.currentValue,
    delta: eval$.delta,
    progressPercent: eval$.progressPercent,
    status: eval$.status,
    sparklineValues: [kpi.baselineValue, ...checkpoints.map((c) => c.value)],
    updatedAt: kpi.updatedAt.toISOString(),
  };
};

/** Progress and net credits per plan owner (one owner on Home and Plans, a small team on Team). */
const loadOwnerProgress = Effect.fn('development.ownerProgress')(function* (
  tenantId: TenantId,
  plans: ReadonlyArray<PlanRow>,
  skillsByPlan: ReadonlyMap<PlanId, ReadonlyArray<{ readonly skillId: SkillId }>>,
) {
  const progressByOwner = new Map<PersonId, ReadonlyMap<SkillId, ProgressView>>();
  const creditsByOwner = new Map<
    PersonId,
    Map<SkillId, Array<typeof schema.creditEntry.$inferSelect>>
  >();
  for (const ownerId of new Set(plans.map((p) => p.ownerId))) {
    const ownerSkillIds = [
      ...new Set(
        plans
          .filter((p) => p.ownerId === ownerId)
          .flatMap((p) => (skillsByPlan.get(p.id) ?? []).map((s) => s.skillId)),
      ),
    ];
    const [progs, credits] = yield* Effect.all([
      progressFor(tenantId, ownerId, ownerSkillIds),
      netCreditsBySkill(tenantId, ownerId, ownerSkillIds),
    ]);
    progressByOwner.set(ownerId, new Map(progs.map((p) => [p.skill.id, p])));
    creditsByOwner.set(ownerId, credits);
  }
  return { progressByOwner, creditsByOwner };
});

/**
 * Reusable rich card summaries for a batch of plans (reused by `DevelopmentView`,
 * `HomeView`, `SupportRow`, and `ProfileView`).
 */
export const buildPlanCardSummaries = Effect.fn('development.planCards')(function* (
  actor: Actor,
  plans: ReadonlyArray<PlanRow>,
) {
  if (plans.length === 0) return [] as Array<PlanCardSummary>;
  const db = yield* Db;
  const on = yield* today;
  const planIds = plans.map((p) => p.id);

  const [facts, skillsByPlan, attrsByPlan, kpisByPlan, activities, people] = yield* Effect.all([
    loadRelationshipFacts(actor.tenantId),
    loadPlanSkills(actor.tenantId, planIds),
    loadPlanAttributes(actor.tenantId, planIds),
    loadPlanKpis(actor.tenantId, planIds),
    db
      .select()
      .from(schema.activity)
      .where(
        and(
          eq(schema.activity.tenantId, actor.tenantId),
          inArray(schema.activity.planId, planIds),
          eq(schema.activity.origin, 'planned'),
        ),
      )
      .orderBy(asc(schema.activity.position), asc(schema.activity.createdAt)),
    loadPeople(
      actor.tenantId,
      plans.flatMap((p) => [
        ...(p.agreedById ? [p.agreedById] : []),
        ...(p.endorsedById ? [p.endorsedById] : []),
      ]),
    ),
  ]);

  const allKpis = [...kpisByPlan.values()].flat();
  const allSkillIds = [...new Set([...skillsByPlan.values()].flat().map((s) => s.skillId))];
  const allAttrIds = [...new Set([...attrsByPlan.values()].flat().map((a) => a.attributeId))];

  const [checkpointsByKpi, loadedSkills, attrRefs] = yield* Effect.all([
    loadKpiCheckpoints(
      actor.tenantId,
      allKpis.map((k) => k.id),
    ),
    loadSkills(actor.tenantId, allSkillIds),
    loadAttributeRefs(actor.tenantId, allAttrIds),
  ]);

  const { progressByOwner, creditsByOwner } = yield* loadOwnerProgress(
    actor.tenantId,
    plans,
    skillsByPlan,
  );

  return plans.map((plan): PlanCardSummary => {
    const planSkills = skillsByPlan.get(plan.id) ?? [];
    const planAttrs = attrsByPlan.get(plan.id) ?? [];
    const planActivities = activities.filter(
      (a) => a.planId === plan.id && a.status !== 'canceled',
    );
    const planKpis = kpisByPlan.get(plan.id) ?? [];
    const ownerProg = progressByOwner.get(plan.ownerId);
    const ownerCredits = creditsByOwner.get(plan.ownerId);
    const timing = planTiming(plan.periodStart, plan.periodEnd, on);

    const kpiSummaries = planKpis.map((k) =>
      toKpiSummary(k, checkpointsByKpi.get(k.id) ?? [], plan.periodStart, plan.periodEnd, on),
    );
    const achieved = kpiSummaries.filter((k) => k.status === 'achieved').length;
    const onTrack = kpiSummaries.filter((k) => k.status === 'on_track').length;
    const atRisk = kpiSummaries.filter((k) => k.status === 'at_risk').length;

    const skillIdsInPlan = new Set(planSkills.map((s) => s.skillId));
    const interactionsInPeriod = new Set<InteractionId>();
    if (ownerCredits) {
      for (const skillId of skillIdsInPlan) {
        for (const c of ownerCredits.get(skillId) ?? []) {
          if (c.demonstratedOn >= plan.periodStart && c.demonstratedOn <= plan.periodEnd) {
            interactionsInPeriod.add(c.interactionId);
          }
        }
      }
    }

    const mappedSkills = planSkills.flatMap((ps) => {
      const loaded = loadedSkills.get(ps.skillId);
      if (!loaded) return [];
      const prog = ownerProg?.get(ps.skillId);
      const currentLevel = prog && prog.heldLevels.length > 0 ? Math.max(...prog.heldLevels) : 0;
      return [
        {
          skill: toSkillRef(loaded),
          role: ps.role,
          targetLevel: ps.targetLevel,
          currentLevel,
          nextCriterion: prog?.criteria[0] ?? null,
        },
      ];
    });
    const primarySkill = mappedSkills.find((s) => s.role === 'primary')?.skill ?? null;
    const secondarySkills = mappedSkills.filter((s) => s.role === 'secondary').map((s) => s.skill);
    const taskDone = planActivities.filter((a) => a.status === 'done').length;
    const openFirst = [
      ...planActivities.filter((a) => a.status !== 'done'),
      ...planActivities.filter((a) => a.status === 'done'),
    ].slice(0, 3);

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
      primarySkill,
      secondarySkills,
      skills: mappedSkills,
      attributes: planAttrs.flatMap((a) => {
        const ref = attrRefs.get(a.attributeId);
        return ref ? [ref] : [];
      }),
      taskDone,
      taskTotal: planActivities.length,
      nextTasks: openFirst.map((a) => ({
        id: a.id,
        title: a.title,
        status: a.status as ActivityStatus,
        dueOn: a.dueOn,
        taskKind: a.taskKind as ActivityTaskKind,
      })),
      observationCountInPeriod: interactionsInPeriod.size,
      kpis: kpiSummaries,
      kpiSummary: {
        total: kpiSummaries.length,
        achieved,
        onTrack,
        atRisk,
        headlineKpi: kpiSummaries[0] ?? null,
      },
      agreedBy: plan.agreedById ? (people.get(plan.agreedById) ?? null) : null,
      endorsedBy: plan.endorsedById ? (people.get(plan.endorsedById) ?? null) : null,
      actions: planActions(
        plan,
        planSkills.length,
        planAttrs.length,
        planActivities.length,
        actor.personId,
        facts,
        on,
      ),
    };
  });
});

export const interactionSummaries = Effect.fn('development.interactions')(function* (
  tenantId: TenantId,
  interactionRows: ReadonlyArray<typeof schema.interaction.$inferSelect>,
  viewerId: PersonId,
  facts: RelationshipFacts,
) {
  const db = yield* Db;
  const ids = interactionRows.map((i) => i.id);
  if (ids.length === 0) return new Map<InteractionId, InteractionSummary>();
  const [evidence, observations] = yield* Effect.all([
    db
      .select()
      .from(schema.evidence)
      .where(
        and(eq(schema.evidence.tenantId, tenantId), inArray(schema.evidence.interactionId, ids)),
      ),
    db
      .select()
      .from(schema.observation)
      .where(
        and(
          eq(schema.observation.tenantId, tenantId),
          inArray(schema.observation.interactionId, ids),
        ),
      ),
  ]);
  const people = yield* loadPeople(
    tenantId,
    observations.map((o) => o.observerId),
  );
  const result = new Map<InteractionId, InteractionSummary>();
  for (const interaction of interactionRows) {
    const ev = evidence.filter((e) => e.interactionId === interaction.id).at(-1);
    const obs = observations.filter((o) => o.interactionId === interaction.id);
    const live = new Set(
      obs
        .filter((o) => [...OPEN_OBSERVATION_STATES, 'signed'].includes(o.status as never))
        .map((o) => o.observerId),
    );
    const eligible = eligibleObserversOf(facts, interaction.ownerId, interaction.occurredOn);
    result.set(interaction.id, {
      id: interaction.id,
      occurredOn: interaction.occurredOn,
      kind: interaction.kind as InteractionKind,
      evidenceStatus: (ev?.status as EvidenceStatus | undefined) ?? null,
      observations: obs.map((o) => ({
        id: o.id,
        status: o.status as ObservationStatus,
        observer: personFrom(people, o.observerId),
      })),
      canRequestObservation:
        interaction.ownerId === viewerId &&
        ev?.status !== 'held' &&
        eligible.some((e) => !live.has(e.personId)),
    });
  }
  return result;
});

/** "Try next time": the latest signed "What next", for those who may read narratives (I13). */
export const latestTryNext = Effect.fn('development.tryNext')(function* (
  actor: Actor,
  facts: RelationshipFacts,
  ownerId: PersonId,
  on: IsoDate,
) {
  const db = yield* Db;
  const [row] = yield* db
    .select({
      id: schema.observation.id,
      observerId: schema.observation.observerId,
      narrativeNext: schema.observation.narrativeNext,
      signedAt: schema.observation.signedAt,
    })
    .from(schema.observation)
    .where(
      and(
        eq(schema.observation.tenantId, actor.tenantId),
        eq(schema.observation.subjectId, ownerId),
        eq(schema.observation.status, 'signed'),
        isNotNull(schema.observation.narrativeNext),
        ne(schema.observation.narrativeNext, ''),
      ),
    )
    .orderBy(desc(schema.observation.signedAt))
    .limit(1);
  if (!row?.narrativeNext || !row.signedAt) return null;
  const readable = canReadNarrative(facts, {
    viewerId: actor.personId,
    subjectId: ownerId,
    observerId: row.observerId,
    on,
  });
  if (!readable) return null;
  const people = yield* loadPeople(actor.tenantId, [row.observerId]);
  return {
    sentence: row.narrativeNext,
    observer: personFrom(people, row.observerId),
    signedAt: row.signedAt.toISOString(),
    observationId: row.id,
  } satisfies PlanTryNextTime;
});
