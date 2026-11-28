import { Decisions } from '@repo/ai';
import {
  Conflict,
  CurrentActor,
  Forbidden,
  NotFound,
  Unprocessable,
  type Actor,
  type AddActivityInput,
  type CreatePlanInput,
  type CreatePlanKpiInput,
  type LogInteractionInput,
  type RecordKpiCheckpointInput,
  type UpdateActivityInput,
  type UpdatePlanInput,
  type UpdatePlanKpiInput,
} from '@repo/api';
import {
  ActivityId,
  ActivityLifecycle,
  EvidenceId,
  EvidenceLifecycle,
  InteractionId,
  KpiCheckpointId,
  LOG_WINDOW_DAYS,
  PLAN_TIER_CONFIG,
  PLAN_TIER_ORDER,
  PlanId,
  PlanKpiId,
  PlanLifecycle,
  eligibleObserversOf,
  leaderChainOf,
  screenLocally,
  validatePlanTierComposition,
  type ActivityEventType,
  type ActivityStatus,
  type AttributeId,
  type EvidenceStatus,
  type PlanEventType,
  type PlanStatus,
  type PlanTier,
  type SkillId,
  type TenantId,
} from '@repo/domain';
import { Db, schema, transactionally } from '@repo/db';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { Effect } from 'effect';
import { afterCommit } from '../../platform/background-context.ts';
import { addDaysIso, now, today } from '../../platform/time.ts';
import {
  initialEvidenceState,
  screenEvidenceWithAssistant,
} from '../shared/advisory/evidence-screening.ts';
import { recordAudit } from '../shared/audit.ts';
import { loadPlanAttributes, loadPlanSkills } from '../shared/catalog-reads.ts';
import { decide, requireUpdated } from '../shared/mutation.ts';
import { digestOf } from '../shared/notes.ts';
import { notify } from '../shared/notify.ts';
import { activePlansOf, planAgreers, resolveTargetPlanForSkills } from '../shared/plans.ts';
import { loadRelationshipFacts } from '../shared/relationships.ts';
import { loadSkillAttributes } from '../shared/skills.ts';

const requirePublishedSkills = Effect.fn('skills.requirePublished')(function* (
  tenantId: TenantId,
  ids: ReadonlyArray<SkillId>,
) {
  if (new Set(ids).size !== ids.length) {
    return yield* Effect.fail(new Unprocessable({ message: 'Each skill can be chosen once.' }));
  }
  if (ids.length === 0) return;
  const db = yield* Db;
  const rows = yield* db
    .select({ id: schema.skill.id })
    .from(schema.skill)
    .where(
      and(
        eq(schema.skill.tenantId, tenantId),
        inArray(schema.skill.id, [...ids]),
        eq(schema.skill.status, 'published'),
      ),
    );
  if (rows.length !== ids.length) {
    return yield* Effect.fail(
      new Unprocessable({ message: 'Choose skills from the published catalog.', field: 'skills' }),
    );
  }
});

const requirePublishedAttributes = Effect.fn('attributes.requirePublished')(function* (
  tenantId: TenantId,
  ids: ReadonlyArray<AttributeId>,
) {
  if (new Set(ids).size !== ids.length) {
    return yield* Effect.fail(
      new Unprocessable({ message: 'Each attribute can be linked once.', field: 'attributeIds' }),
    );
  }
  if (ids.length === 0) return;
  const db = yield* Db;
  const rows = yield* db
    .select({ id: schema.attribute.id })
    .from(schema.attribute)
    .where(
      and(
        eq(schema.attribute.tenantId, tenantId),
        inArray(schema.attribute.id, [...ids]),
        eq(schema.attribute.status, 'published'),
      ),
    );
  if (rows.length !== ids.length) {
    return yield* Effect.fail(
      new Unprocessable({
        message: 'Choose attributes from the published catalog.',
        field: 'attributeIds',
      }),
    );
  }
});

const requireCleanText = (value: string | null | undefined, field: string) => {
  const trimmed = value?.trim() ?? '';
  if (trimmed.length === 0) return Effect.void;
  const screen = screenLocally(trimmed);
  if (screen.held) {
    return Effect.fail(
      new Unprocessable({
        message: `Remove client-identifying details (${screen.reasons.join('; ').toLowerCase()}).`,
        field,
      }),
    );
  }
  return Effect.void;
};

export const loadPlan = Effect.fn('plan.load')(function* (planId: PlanId) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const [plan] = yield* db
    .select()
    .from(schema.plan)
    .where(and(eq(schema.plan.tenantId, actor.tenantId), eq(schema.plan.id, planId)));
  if (!plan) return yield* Effect.fail(new NotFound({ entity: 'plan', id: planId }));
  return plan;
});

const canManagePlan = Effect.fn('plan.canManage')(function* (
  tenantId: TenantId,
  ownerId: typeof schema.plan.$inferSelect.ownerId,
  actorId: typeof schema.plan.$inferSelect.ownerId,
) {
  if (ownerId === actorId) return true;
  const facts = yield* loadRelationshipFacts(tenantId);
  const on = yield* today;
  return (
    planAgreers(facts, ownerId, on).includes(actorId) ||
    leaderChainOf(facts, ownerId, on).includes(actorId)
  );
});

/** Point-in-Time plans inherit their primary skill's Attribute when none is chosen. */
const resolvePlanAttributes = Effect.fn('plan.resolveAttributes')(function* (
  tenantId: TenantId,
  input: CreatePlanInput,
) {
  const chosen: Array<AttributeId> = [...(input.attributeIds ?? [])];
  if (chosen.length > 0 || input.tier !== 'point_in_time') return chosen;
  const primarySkill = input.skills.find((s) => s.role === 'primary');
  if (!primarySkill) return chosen;
  const attrMap = yield* loadSkillAttributes(tenantId, [primarySkill.skillId]);
  const inferred = attrMap.get(primarySkill.skillId)?.[0];
  return inferred ? [inferred.id] : chosen;
});

/** Per-tier concurrency cap (1 Strategic, 2 Tactical, 3 Point-in-Time) and a broader parent. */
const requirePlanCapacity = Effect.fn('plan.requireCapacity')(function* (
  actor: Actor,
  input: CreatePlanInput,
) {
  const db = yield* Db;
  const activePlans = yield* activePlansOf(actor.tenantId, actor.personId);
  const sameTierCount = activePlans.filter((p) => p.tier === input.tier).length;
  const tierCap = PLAN_TIER_CONFIG[input.tier].maxActivePerPerson;
  if (sameTierCount >= tierCap) {
    return yield* Effect.fail(
      new Conflict({
        message:
          tierCap === 1
            ? `You already have an active ${PLAN_TIER_CONFIG[input.tier].label} plan.`
            : `You can have up to ${tierCap} active ${PLAN_TIER_CONFIG[input.tier].label} plans at once.`,
      }),
    );
  }

  // Optional parent plan must belong to the same owner and be a broader tier.
  if (input.parentPlanId) {
    const [parent] = yield* db
      .select()
      .from(schema.plan)
      .where(
        and(
          eq(schema.plan.tenantId, actor.tenantId),
          eq(schema.plan.id, input.parentPlanId),
          eq(schema.plan.ownerId, actor.personId),
        ),
      );
    if (!parent) {
      return yield* Effect.fail(new NotFound({ entity: 'plan', id: input.parentPlanId }));
    }
    if (PLAN_TIER_ORDER[parent.tier as PlanTier] <= PLAN_TIER_ORDER[input.tier]) {
      return yield* Effect.fail(
        new Unprocessable({
          message: 'A parent plan must span a broader horizon than the child plan.',
          field: 'parentPlanId',
        }),
      );
    }
  }
});

/** Initial tasks name published skills and eligible observers; KPI text carries no client details. */
const requireInitialWork = Effect.fn('plan.requireInitialWork')(function* (
  actor: Actor,
  initialActivities: ReadonlyArray<AddActivityInput>,
  initialKpis: ReadonlyArray<CreatePlanKpiInput>,
) {
  const facts = initialActivities.some((a) => a.intendedObserverId !== null)
    ? yield* loadRelationshipFacts(actor.tenantId)
    : null;
  const on = yield* today;
  for (const act of initialActivities) {
    yield* requirePublishedSkills(actor.tenantId, act.targetSkillIds);
    if (act.intendedObserverId && facts) {
      const ok = eligibleObserversOf(facts, actor.personId, on).some(
        (e) => e.personId === act.intendedObserverId,
      );
      if (!ok) {
        return yield* Effect.fail(
          new Unprocessable({
            message: 'That person cannot observe this work.',
            field: 'intendedObserverId',
          }),
        );
      }
    }
  }
  for (const kpi of initialKpis) {
    yield* requireCleanText(kpi.name, 'kpis');
    yield* requireCleanText(kpi.description, 'kpis');
  }
});

/** Inside the create transaction: the plan's starting tasks. */
const insertInitialActivities = Effect.fn('plan.insertActivities')(function* (
  actor: Actor,
  id: PlanId,
  initialActivities: ReadonlyArray<AddActivityInput>,
  at: Date,
) {
  const db = yield* Db;
  for (const [position, act] of initialActivities.entries()) {
    const actId = ActivityId.generate();
    yield* db.insert(schema.activity).values({
      id: actId,
      tenantId: actor.tenantId,
      planId: id,
      ownerId: actor.personId,
      templateId: act.templateId,
      title: act.title.trim(),
      description: act.description.trim(),
      taskKind: act.taskKind ?? 'observable_work',
      position,
      dueOn: act.dueOn,
      origin: 'planned',
      intendedObserverId: act.intendedObserverId,
      intendedMode: act.intendedMode,
      status: 'planned',
      createdAt: at,
      updatedAt: at,
    });
    yield* db.insert(schema.activitySkill).values(
      act.targetSkillIds.map((skillId, pos) => ({
        tenantId: actor.tenantId,
        activityId: actId,
        skillId,
        position: pos,
      })),
    );
  }
});

/** Inside the create transaction: the plan's starting KPIs. */
const insertInitialKpis = Effect.fn('plan.insertKpis')(function* (
  actor: Actor,
  id: PlanId,
  initialKpis: ReadonlyArray<CreatePlanKpiInput>,
  at: Date,
) {
  const db = yield* Db;
  for (const [position, kpi] of initialKpis.entries()) {
    const kpiId = PlanKpiId.generate();
    yield* db.insert(schema.planKpi).values({
      id: kpiId,
      tenantId: actor.tenantId,
      planId: id,
      ownerId: actor.personId,
      name: kpi.name.trim(),
      description: (kpi.description ?? '').trim(),
      metricKind: kpi.metricKind,
      unit: kpi.unit.trim(),
      direction: kpi.direction,
      baselineValue: kpi.baselineValue,
      targetValue: kpi.targetValue,
      currentValue: kpi.baselineValue,
      linkedSkillId: kpi.linkedSkillId ?? null,
      linkedAttributeId: kpi.linkedAttributeId ?? null,
      position,
      createdAt: at,
      updatedAt: at,
    });
  }
});

export const createPlan = Effect.fn('useCase.createPlan')(function* (input: CreatePlanInput) {
  const actor = yield* CurrentActor;
  const db = yield* Db;

  yield* requireCleanText(input.title, 'title');
  yield* requireCleanText(input.intent, 'intent');
  yield* requireCleanText(input.targetRole, 'targetRole');

  const skillIds = input.skills.map((s) => s.skillId);
  yield* requirePublishedSkills(actor.tenantId, skillIds);

  const attributeIds = yield* resolvePlanAttributes(actor.tenantId, input);
  yield* requirePublishedAttributes(actor.tenantId, attributeIds);

  const compositionError = validatePlanTierComposition({
    tier: input.tier,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    skills: input.skills,
    attributeIds,
    kpiCount: input.initialKpis?.length ?? 0,
  });
  if (compositionError) {
    return yield* Effect.fail(
      new Unprocessable({ message: compositionError.message, field: compositionError.field }),
    );
  }

  yield* requirePlanCapacity(actor, input);
  // Screen & validate optional initial activities and KPIs before opening the transaction.
  const initialActivities = input.initialActivities ?? [];
  const initialKpis = input.initialKpis ?? [];
  yield* requireInitialWork(actor, initialActivities, initialKpis);

  const id = PlanId.generate();
  const initialStatus: PlanStatus = input.startActive === false ? 'draft' : 'active';
  const at = yield* now;
  const orderedSkills = [
    ...input.skills.filter((s) => s.role === 'primary'),
    ...input.skills.filter((s) => s.role === 'secondary'),
  ];

  yield* transactionally(
    Effect.gen(function* () {
      yield* db.insert(schema.plan).values({
        id,
        tenantId: actor.tenantId,
        ownerId: actor.personId,
        tier: input.tier,
        title: input.title.trim(),
        intent: input.intent.trim(),
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        targetRole: input.targetRole?.trim() || null,
        targetJobFamilyId: input.targetJobFamilyId ?? null,
        parentPlanId: input.parentPlanId ?? null,
        status: initialStatus,
        createdAt: at,
        updatedAt: at,
      });
      yield* db.insert(schema.planSkill).values(
        orderedSkills.map((f, position) => ({
          tenantId: actor.tenantId,
          planId: id,
          skillId: f.skillId,
          role: f.role,
          targetLevel: f.targetLevel,
          targetDemonstrations: f.targetDemonstrations ?? null,
          position,
        })),
      );
      if (attributeIds.length > 0) {
        yield* db.insert(schema.planAttribute).values(
          attributeIds.map((attributeId, position) => ({
            tenantId: actor.tenantId,
            planId: id,
            attributeId,
            targetReadiness: 80,
            position,
          })),
        );
      }
      yield* insertInitialActivities(actor, id, initialActivities, at);
      yield* insertInitialKpis(actor, id, initialKpis, at);
      yield* recordAudit(actor, {
        entityType: 'plan',
        entityId: id,
        event: 'CREATE',
        to: initialStatus,
        data: { tier: input.tier, skillCount: orderedSkills.length, kpiCount: initialKpis.length },
      });
    }),
  );
  return id;
});

export const updatePlan = Effect.fn('useCase.updatePlan')(function* (
  planId: PlanId,
  input: UpdatePlanInput,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const plan = yield* loadPlan(planId);
  if (plan.ownerId !== actor.personId) {
    return yield* Effect.fail(new Forbidden({ message: 'Only the plan’s owner can edit it.' }));
  }
  if (PlanLifecycle.isTerminal(plan.status as PlanStatus) && input.closingSummary === undefined) {
    return yield* Effect.fail(new Unprocessable({ message: 'This plan is closed.' }));
  }
  yield* requireCleanText(input.title, 'title');
  yield* requireCleanText(input.intent, 'intent');
  yield* requireCleanText(input.targetRole, 'targetRole');

  if (input.skills && plan.status !== 'draft' && plan.status !== 'active') {
    return yield* Effect.fail(
      new Unprocessable({
        message: 'Skills can change while the plan is active or a draft.',
        field: 'skills',
      }),
    );
  }
  const existingSkills = (yield* loadPlanSkills(actor.tenantId, [plan.id])).get(plan.id) ?? [];
  const existingAttrs = (yield* loadPlanAttributes(actor.tenantId, [plan.id])).get(plan.id) ?? [];

  const nextSkills = input.skills ?? existingSkills;
  const nextAttrIds = input.attributeIds ?? existingAttrs.map((a) => a.attributeId);
  const nextPeriodEnd = input.periodEnd ?? plan.periodEnd;

  if (input.skills) {
    yield* requirePublishedSkills(
      actor.tenantId,
      input.skills.map((s) => s.skillId),
    );
  }
  if (input.attributeIds) {
    yield* requirePublishedAttributes(actor.tenantId, input.attributeIds);
  }
  if (input.skills || input.attributeIds || input.periodEnd) {
    const err = validatePlanTierComposition({
      tier: plan.tier as PlanTier,
      periodStart: plan.periodStart,
      periodEnd: nextPeriodEnd,
      skills: nextSkills,
      attributeIds: nextAttrIds,
    });
    if (err) {
      return yield* Effect.fail(new Unprocessable({ message: err.message, field: err.field }));
    }
  }

  yield* transactionally(
    Effect.gen(function* () {
      yield* db
        .update(schema.plan)
        .set({
          ...(input.title !== undefined && { title: input.title.trim() }),
          ...(input.intent !== undefined && { intent: input.intent.trim() }),
          ...(input.targetRole !== undefined && { targetRole: input.targetRole?.trim() || null }),
          ...(input.targetJobFamilyId !== undefined && {
            targetJobFamilyId: input.targetJobFamilyId,
          }),
          ...(input.periodEnd !== undefined && { periodEnd: input.periodEnd }),
          ...(input.closingSummary !== undefined && { closingSummary: input.closingSummary }),
          version: plan.version + 1,
          updatedAt: yield* now,
        })
        .where(and(eq(schema.plan.id, plan.id), eq(schema.plan.version, plan.version)))
        .returning({ id: schema.plan.id })
        .pipe(Effect.flatMap(requireUpdated('plan')));
      if (input.skills) {
        const ordered = [
          ...input.skills.filter((s) => s.role === 'primary'),
          ...input.skills.filter((s) => s.role === 'secondary'),
        ];
        yield* db.delete(schema.planSkill).where(eq(schema.planSkill.planId, plan.id));
        yield* db.insert(schema.planSkill).values(
          ordered.map((f, position) => ({
            tenantId: actor.tenantId,
            planId: plan.id,
            skillId: f.skillId,
            role: f.role,
            targetLevel: f.targetLevel,
            targetDemonstrations: f.targetDemonstrations ?? null,
            position,
          })),
        );
      }
      if (input.attributeIds) {
        yield* db.delete(schema.planAttribute).where(eq(schema.planAttribute.planId, plan.id));
        if (input.attributeIds.length > 0) {
          yield* db.insert(schema.planAttribute).values(
            input.attributeIds.map((attributeId, position) => ({
              tenantId: actor.tenantId,
              planId: plan.id,
              attributeId,
              targetReadiness: 80,
              position,
            })),
          );
        }
      }
      yield* recordAudit(actor, {
        entityType: 'plan',
        entityId: plan.id,
        event: 'EDIT',
        data: { fields: Object.keys(input) },
      });
    }),
  );
});

/** Checking a task off stamps it; reopening clears the stamp; anything else keeps it. */
const completedAtAfter = (
  to: ActivityStatus,
  event: ActivityEventType,
  at: Date,
  previous: Date | null,
) => {
  if (to === 'done') return at;
  if (event === 'REOPEN') return null;
  return previous;
};

export const planEvent = Effect.fn('useCase.planEvent')(function* (
  planId: PlanId,
  event: PlanEventType,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const plan = yield* loadPlan(planId);
  const on = yield* today;
  const facts = yield* loadRelationshipFacts(actor.tenantId);
  const isOwner = plan.ownerId === actor.personId;
  const agreers = planAgreers(facts, plan.ownerId, on);
  const inChain = leaderChainOf(facts, plan.ownerId, on).includes(actor.personId);
  const permitted: Record<PlanEventType, boolean> = {
    PROPOSE: isOwner,
    REVISE: isOwner || agreers.includes(actor.personId),
    AGREE: !isOwner && agreers.includes(actor.personId),
    ENDORSE: !isOwner && inChain,
    PAUSE: isOwner,
    RESUME: isOwner,
    COMPLETE: isOwner,
    CANCEL: isOwner,
    EXPIRE: false,
  };
  const focusCount = ((yield* loadPlanSkills(actor.tenantId, [plan.id])).get(plan.id) ?? []).length;
  const attrCount = ((yield* loadPlanAttributes(actor.tenantId, [plan.id])).get(plan.id) ?? [])
    .length;
  const [activityCount] = yield* db
    .select({ n: count() })
    .from(schema.activity)
    .where(
      and(
        eq(schema.activity.planId, plan.id),
        inArray(schema.activity.status, ['planned', 'underway', 'done']),
      ),
    );
  const from = plan.status as PlanStatus;
  const to = yield* decide({
    lifecycle: PlanLifecycle,
    from,
    facts: {
      focusSkillCount: focusCount,
      activityCount: activityCount?.n ?? 0,
      endorsed: plan.endorsedById !== null,
      tier: plan.tier as PlanTier,
      attributeCount: attrCount,
    },
    event: { type: event },
    permitted: permitted[event],
    forbiddenMessage:
      event === 'AGREE'
        ? 'Plans are agreed by the owner’s coach, or by their leader if they have no coach.'
        : 'You cannot change this plan.',
    ...(event === 'PROPOSE' && {
      explain: 'Complete the required skills and attributes for this plan tier before proposing.',
    }),
  });
  const at = yield* now;
  yield* transactionally(
    Effect.gen(function* () {
      yield* db
        .update(schema.plan)
        .set({
          status: to,
          version: plan.version + 1,
          updatedAt: at,
          ...(event === 'AGREE' && { agreedById: actor.personId, agreedAt: at }),
          ...(event === 'REVISE' && { agreedById: null, agreedAt: null }),
          ...(event === 'ENDORSE' && { endorsedById: actor.personId, endorsedAt: at }),
        })
        .where(and(eq(schema.plan.id, plan.id), eq(schema.plan.version, plan.version)))
        .returning({ id: schema.plan.id })
        .pipe(Effect.flatMap(requireUpdated('plan')));
      yield* recordAudit(actor, { entityType: 'plan', entityId: plan.id, event, from, to });
      if (event === 'PROPOSE') {
        for (const recipientId of agreers) {
          yield* notify(actor.tenantId, {
            recipientId,
            kind: 'plan_proposed',
            entityType: 'plan',
            entityId: plan.id,
            actorId: actor.personId,
            occurrence: `v${plan.version + 1}`,
          });
        }
      }
    }),
  );
});

export const addActivity = Effect.fn('useCase.addActivity')(function* (
  planId: PlanId,
  input: AddActivityInput,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const plan = yield* loadPlan(planId);
  const facts = yield* loadRelationshipFacts(actor.tenantId);
  const on = yield* today;
  const canEdit =
    plan.ownerId === actor.personId ||
    planAgreers(facts, plan.ownerId, on).includes(actor.personId);
  if (!canEdit)
    return yield* Effect.fail(
      new Forbidden({ message: 'Only the owner or their coach can add work to a plan.' }),
    );
  if (PlanLifecycle.isTerminal(plan.status as PlanStatus)) {
    return yield* Effect.fail(new Unprocessable({ message: 'This plan is closed.' }));
  }
  yield* requirePublishedSkills(actor.tenantId, input.targetSkillIds);
  if (input.intendedObserverId) {
    const eligible = eligibleObserversOf(facts, plan.ownerId, on).some(
      (e) => e.personId === input.intendedObserverId,
    );
    if (!eligible) {
      return yield* Effect.fail(
        new Unprocessable({
          message: 'That person cannot observe this work.',
          field: 'intendedObserverId',
        }),
      );
    }
  }
  const [existingCount] = yield* db
    .select({ n: count() })
    .from(schema.activity)
    .where(and(eq(schema.activity.tenantId, actor.tenantId), eq(schema.activity.planId, plan.id)));
  const id = ActivityId.generate();
  yield* transactionally(
    Effect.gen(function* () {
      yield* db.insert(schema.activity).values({
        id,
        tenantId: actor.tenantId,
        planId: plan.id,
        ownerId: plan.ownerId,
        templateId: input.templateId,
        title: input.title.trim(),
        description: input.description.trim(),
        taskKind: input.taskKind ?? 'observable_work',
        position: existingCount?.n ?? 0,
        dueOn: input.dueOn,
        origin: 'planned',
        intendedObserverId: input.intendedObserverId,
        intendedMode: input.intendedMode,
        status: 'planned',
      });
      yield* db.insert(schema.activitySkill).values(
        input.targetSkillIds.map((skillId, position) => ({
          tenantId: actor.tenantId,
          activityId: id,
          skillId,
          position,
        })),
      );
      yield* recordAudit(actor, {
        entityType: 'activity',
        entityId: id,
        event: 'CREATE',
        to: 'planned',
        data: { planId, taskKind: input.taskKind ?? 'observable_work' },
      });
    }),
  );
  return id;
});

export const updateActivity = Effect.fn('useCase.updateActivity')(function* (
  activityId: ActivityId,
  input: UpdateActivityInput,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const [row] = yield* db
    .select()
    .from(schema.activity)
    .where(and(eq(schema.activity.tenantId, actor.tenantId), eq(schema.activity.id, activityId)));
  if (!row) return yield* Effect.fail(new NotFound({ entity: 'activity', id: activityId }));
  const allowed = yield* canManagePlan(actor.tenantId, row.ownerId, actor.personId);
  if (!allowed) {
    return yield* Effect.fail(new Forbidden({ message: 'You cannot edit this task.' }));
  }
  if (ActivityLifecycle.isTerminal(row.status as ActivityStatus)) {
    return yield* Effect.fail(new Unprocessable({ message: 'This task is closed.' }));
  }
  if (input.targetSkillIds) {
    yield* requirePublishedSkills(actor.tenantId, input.targetSkillIds);
  }
  if (input.intendedObserverId) {
    const facts = yield* loadRelationshipFacts(actor.tenantId);
    const eligible = eligibleObserversOf(facts, row.ownerId, yield* today).some(
      (e) => e.personId === input.intendedObserverId,
    );
    if (!eligible) {
      return yield* Effect.fail(
        new Unprocessable({
          message: 'That person cannot observe this work.',
          field: 'intendedObserverId',
        }),
      );
    }
  }
  yield* transactionally(
    Effect.gen(function* () {
      yield* db
        .update(schema.activity)
        .set({
          ...(input.title !== undefined && { title: input.title.trim() }),
          ...(input.description !== undefined && { description: input.description.trim() }),
          ...(input.taskKind !== undefined && { taskKind: input.taskKind }),
          ...(input.dueOn !== undefined && { dueOn: input.dueOn }),
          ...(input.intendedObserverId !== undefined && {
            intendedObserverId: input.intendedObserverId,
          }),
          ...(input.intendedMode !== undefined && { intendedMode: input.intendedMode }),
          version: row.version + 1,
          updatedAt: yield* now,
        })
        .where(and(eq(schema.activity.id, row.id), eq(schema.activity.version, row.version)))
        .returning({ id: schema.activity.id })
        .pipe(Effect.flatMap(requireUpdated('activity')));
      if (input.targetSkillIds) {
        yield* db.delete(schema.activitySkill).where(eq(schema.activitySkill.activityId, row.id));
        yield* db.insert(schema.activitySkill).values(
          input.targetSkillIds.map((skillId, position) => ({
            tenantId: actor.tenantId,
            activityId: row.id,
            skillId,
            position,
          })),
        );
      }
      yield* recordAudit(actor, {
        entityType: 'activity',
        entityId: row.id,
        event: 'EDIT',
        data: { fields: Object.keys(input) },
      });
    }),
  );
  return row.planId;
});

export const activityEvent = Effect.fn('useCase.activityEvent')(function* (
  activityId: ActivityId,
  event: ActivityEventType,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const [row] = yield* db
    .select()
    .from(schema.activity)
    .where(and(eq(schema.activity.tenantId, actor.tenantId), eq(schema.activity.id, activityId)));
  if (!row) return yield* Effect.fail(new NotFound({ entity: 'activity', id: activityId }));
  const [interactionCount] = yield* db
    .select({ n: count() })
    .from(schema.interaction)
    .where(
      and(
        eq(schema.interaction.tenantId, actor.tenantId),
        eq(schema.interaction.activityId, row.id),
      ),
    );
  const from = row.status as ActivityStatus;
  const to = yield* decide({
    lifecycle: ActivityLifecycle,
    from,
    facts: { hasInteractions: (interactionCount?.n ?? 0) > 0 },
    event: { type: event },
    permitted:
      row.ownerId === actor.personId &&
      (event === 'COMPLETE' || event === 'REOPEN' || event === 'CANCEL'),
  });
  const at = yield* now;
  yield* transactionally(
    Effect.gen(function* () {
      yield* db
        .update(schema.activity)
        .set({
          status: to,
          completedAt: completedAtAfter(to, event, at, row.completedAt),
          version: row.version + 1,
          updatedAt: at,
        })
        .where(and(eq(schema.activity.id, row.id), eq(schema.activity.version, row.version)))
        .returning({ id: schema.activity.id })
        .pipe(Effect.flatMap(requireUpdated('activity')));
      yield* recordAudit(actor, { entityType: 'activity', entityId: row.id, event, from, to });
      if (event === 'COMPLETE' && row.planId) {
      }
    }),
  );
  return row.planId;
});

/* ── Plan KPI CRUD & append-only checkpoint recording ── */

export const addPlanKpi = Effect.fn('useCase.addPlanKpi')(function* (
  planId: PlanId,
  input: CreatePlanKpiInput,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const plan = yield* loadPlan(planId);
  if (!(yield* canManagePlan(actor.tenantId, plan.ownerId, actor.personId))) {
    return yield* Effect.fail(
      new Forbidden({ message: 'Only the plan owner, coach, or leader can add KPIs.' }),
    );
  }
  if (PlanLifecycle.isTerminal(plan.status as PlanStatus)) {
    return yield* Effect.fail(new Unprocessable({ message: 'This plan is closed.' }));
  }
  yield* requireCleanText(input.name, 'name');
  yield* requireCleanText(input.description, 'description');

  const existing = yield* db
    .select({ id: schema.planKpi.id })
    .from(schema.planKpi)
    .where(and(eq(schema.planKpi.tenantId, actor.tenantId), eq(schema.planKpi.planId, plan.id)));
  const maxKpis = PLAN_TIER_CONFIG[plan.tier as PlanTier].maxKpis;
  if (existing.length >= maxKpis) {
    return yield* Effect.fail(
      new Unprocessable({
        message: `${PLAN_TIER_CONFIG[plan.tier as PlanTier].label} plans support up to ${maxKpis} KPIs.`,
        field: 'kpis',
      }),
    );
  }
  if (input.linkedSkillId) {
    yield* requirePublishedSkills(actor.tenantId, [input.linkedSkillId]);
  }
  if (input.linkedAttributeId) {
    yield* requirePublishedAttributes(actor.tenantId, [input.linkedAttributeId]);
  }

  const kpiId = PlanKpiId.generate();
  const at = yield* now;
  yield* transactionally(
    Effect.gen(function* () {
      yield* db.insert(schema.planKpi).values({
        id: kpiId,
        tenantId: actor.tenantId,
        planId: plan.id,
        ownerId: plan.ownerId,
        name: input.name.trim(),
        description: (input.description ?? '').trim(),
        metricKind: input.metricKind,
        unit: input.unit.trim(),
        direction: input.direction,
        baselineValue: input.baselineValue,
        targetValue: input.targetValue,
        currentValue: input.baselineValue,
        linkedSkillId: input.linkedSkillId ?? null,
        linkedAttributeId: input.linkedAttributeId ?? null,
        position: existing.length,
        createdAt: at,
        updatedAt: at,
      });
      yield* recordAudit(actor, {
        entityType: 'plan_kpi',
        entityId: kpiId,
        event: 'CREATE',
        data: { planId: plan.id, metricKind: input.metricKind },
      });
    }),
  );
  return kpiId;
});

export const updatePlanKpi = Effect.fn('useCase.updatePlanKpi')(function* (
  planId: PlanId,
  kpiId: PlanKpiId,
  input: UpdatePlanKpiInput,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const plan = yield* loadPlan(planId);
  if (!(yield* canManagePlan(actor.tenantId, plan.ownerId, actor.personId))) {
    return yield* Effect.fail(
      new Forbidden({ message: 'Only the plan owner, coach, or leader can edit KPIs.' }),
    );
  }
  if (PlanLifecycle.isTerminal(plan.status as PlanStatus)) {
    return yield* Effect.fail(new Unprocessable({ message: 'This plan is closed.' }));
  }
  const [kpi] = yield* db
    .select()
    .from(schema.planKpi)
    .where(
      and(
        eq(schema.planKpi.tenantId, actor.tenantId),
        eq(schema.planKpi.planId, plan.id),
        eq(schema.planKpi.id, kpiId),
      ),
    );
  if (!kpi) return yield* Effect.fail(new NotFound({ entity: 'plan_kpi', id: kpiId }));
  yield* requireCleanText(input.name, 'name');
  yield* requireCleanText(input.description, 'description');

  yield* transactionally(
    Effect.gen(function* () {
      yield* db
        .update(schema.planKpi)
        .set({
          ...(input.name !== undefined && { name: input.name.trim() }),
          ...(input.description !== undefined && { description: input.description.trim() }),
          ...(input.unit !== undefined && { unit: input.unit.trim() }),
          ...(input.direction !== undefined && { direction: input.direction }),
          ...(input.baselineValue !== undefined && { baselineValue: input.baselineValue }),
          ...(input.targetValue !== undefined && { targetValue: input.targetValue }),
          ...(input.linkedSkillId !== undefined && { linkedSkillId: input.linkedSkillId }),
          ...(input.linkedAttributeId !== undefined && {
            linkedAttributeId: input.linkedAttributeId,
          }),
          version: kpi.version + 1,
          updatedAt: yield* now,
        })
        .where(and(eq(schema.planKpi.id, kpi.id), eq(schema.planKpi.version, kpi.version)))
        .returning({ id: schema.planKpi.id })
        .pipe(Effect.flatMap(requireUpdated('plan_kpi')));
      yield* recordAudit(actor, {
        entityType: 'plan_kpi',
        entityId: kpi.id,
        event: 'EDIT',
        data: { planId: plan.id, fields: Object.keys(input) },
      });
    }),
  );
});

export const deletePlanKpi = Effect.fn('useCase.deletePlanKpi')(function* (
  planId: PlanId,
  kpiId: PlanKpiId,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const plan = yield* loadPlan(planId);
  if (!(yield* canManagePlan(actor.tenantId, plan.ownerId, actor.personId))) {
    return yield* Effect.fail(
      new Forbidden({ message: 'Only the plan owner, coach, or leader can remove KPIs.' }),
    );
  }
  if (PlanLifecycle.isTerminal(plan.status as PlanStatus)) {
    return yield* Effect.fail(new Unprocessable({ message: 'This plan is closed.' }));
  }
  const [kpi] = yield* db
    .select()
    .from(schema.planKpi)
    .where(
      and(
        eq(schema.planKpi.tenantId, actor.tenantId),
        eq(schema.planKpi.planId, plan.id),
        eq(schema.planKpi.id, kpiId),
      ),
    );
  if (!kpi) return yield* Effect.fail(new NotFound({ entity: 'plan_kpi', id: kpiId }));

  const [cpCount] = yield* db
    .select({ n: count() })
    .from(schema.planKpiCheckpoint)
    .where(eq(schema.planKpiCheckpoint.kpiId, kpi.id));
  if ((cpCount?.n ?? 0) > 0) {
    return yield* Effect.fail(
      new Conflict({
        message: 'KPIs with recorded check-in history cannot be deleted; edit the target instead.',
      }),
    );
  }

  yield* transactionally(
    Effect.gen(function* () {
      yield* db.delete(schema.planKpi).where(eq(schema.planKpi.id, kpi.id));
      yield* recordAudit(actor, {
        entityType: 'plan_kpi',
        entityId: kpi.id,
        event: 'DELETE',
        data: { planId: plan.id },
      });
    }),
  );
});

export const recordKpiCheckpoint = Effect.fn('useCase.recordKpiCheckpoint')(function* (
  planId: PlanId,
  kpiId: PlanKpiId,
  input: RecordKpiCheckpointInput,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const plan = yield* loadPlan(planId);
  if (!(yield* canManagePlan(actor.tenantId, plan.ownerId, actor.personId))) {
    return yield* Effect.fail(
      new Forbidden({
        message: 'Only the plan owner, their coach, or their leader can log KPI updates.',
      }),
    );
  }
  if (PlanLifecycle.isTerminal(plan.status as PlanStatus)) {
    return yield* Effect.fail(new Unprocessable({ message: 'This plan is closed.' }));
  }
  const on = yield* today;
  if (input.recordedOn > on) {
    return yield* Effect.fail(
      new Unprocessable({
        message: 'KPI check-ins cannot be dated in the future.',
        field: 'recordedOn',
      }),
    );
  }
  if (input.recordedOn < plan.periodStart) {
    return yield* Effect.fail(
      new Unprocessable({
        message: 'KPI check-in date must be on or after the plan start date.',
        field: 'recordedOn',
      }),
    );
  }
  yield* requireCleanText(input.note, 'note');

  const [kpi] = yield* db
    .select()
    .from(schema.planKpi)
    .where(
      and(
        eq(schema.planKpi.tenantId, actor.tenantId),
        eq(schema.planKpi.planId, plan.id),
        eq(schema.planKpi.id, kpiId),
      ),
    );
  if (!kpi) return yield* Effect.fail(new NotFound({ entity: 'plan_kpi', id: kpiId }));

  const checkpointId = KpiCheckpointId.generate();
  const at = yield* now;
  const trimmedNote = input.note?.trim() || null;

  yield* transactionally(
    Effect.gen(function* () {
      yield* db.insert(schema.planKpiCheckpoint).values({
        id: checkpointId,
        tenantId: actor.tenantId,
        kpiId: kpi.id,
        recordedById: actor.personId,
        recordedOn: input.recordedOn,
        value: input.value,
        note: trimmedNote,
        createdAt: at,
      });
      const [latest] = yield* db
        .select({ value: schema.planKpiCheckpoint.value })
        .from(schema.planKpiCheckpoint)
        .where(eq(schema.planKpiCheckpoint.kpiId, kpi.id))
        .orderBy(
          desc(schema.planKpiCheckpoint.recordedOn),
          desc(schema.planKpiCheckpoint.createdAt),
        )
        .limit(1);
      yield* db
        .update(schema.planKpi)
        .set({
          currentValue: latest?.value ?? input.value,
          version: kpi.version + 1,
          updatedAt: at,
        })
        .where(and(eq(schema.planKpi.id, kpi.id), eq(schema.planKpi.version, kpi.version)))
        .returning({ id: schema.planKpi.id })
        .pipe(Effect.flatMap(requireUpdated('plan_kpi')));
      yield* recordAudit(actor, {
        entityType: 'plan_kpi',
        entityId: kpi.id,
        event: 'CHECKPOINT',
        data: { planId: plan.id, checkpointId, recordedOn: input.recordedOn, value: input.value },
      });
    }),
  );
  return checkpointId;
});

/**
 * Log one occurrence of real work with the owner's reflection. Never credits
 * anything (I2). The reflection is screened: locally (fails closed) and, when
 * assistant checks are on, by the AI privacy screen after commit.
 */
export const logInteraction = Effect.fn('useCase.logInteraction')(function* (
  input: LogInteractionInput,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const decisions = yield* Decisions;
  const on = yield* today;
  if (input.occurredOn > on) {
    return yield* Effect.fail(
      new Unprocessable({ message: 'Log work that has already happened.', field: 'occurredOn' }),
    );
  }
  if (input.occurredOn < addDaysIso(on, -LOG_WINDOW_DAYS)) {
    return yield* Effect.fail(
      new Unprocessable({
        message: `Log work within ${LOG_WINDOW_DAYS} days of doing it.`,
        field: 'occurredOn',
      }),
    );
  }
  let activityId = input.activityId;
  if (activityId) {
    const [activity] = yield* db
      .select()
      .from(schema.activity)
      .where(and(eq(schema.activity.tenantId, actor.tenantId), eq(schema.activity.id, activityId)));
    if (!activity || activity.ownerId !== actor.personId) {
      return yield* Effect.fail(new NotFound({ entity: 'activity', id: activityId }));
    }
    if (
      ActivityLifecycle.next(activity.status as ActivityStatus, {}, { type: 'LOG_INTERACTION' }) ===
      null
    ) {
      return yield* Effect.fail(
        new Unprocessable({
          message: 'This planned work is closed. Log it as something not in your plan instead.',
        }),
      );
    }
  } else if (!input.adHocTitle || input.adHocTitle.trim().length < 3) {
    return yield* Effect.fail(
      new Unprocessable({ message: 'Name the work you did.', field: 'adHocTitle' }),
    );
  }
  yield* requirePublishedSkills(actor.tenantId, input.adHocSkillIds);

  const interactionId = InteractionId.generate();
  const evidenceId = EvidenceId.generate();
  const screening = initialEvidenceState(input.reflection);
  yield* transactionally(
    Effect.gen(function* () {
      if (!activityId) {
        activityId = ActivityId.generate();
        const planId = yield* resolveTargetPlanForSkills(
          actor.tenantId,
          actor.personId,
          input.adHocSkillIds,
          input.planId,
        );
        yield* db.insert(schema.activity).values({
          id: activityId,
          tenantId: actor.tenantId,
          planId,
          ownerId: actor.personId,
          title: (input.adHocTitle ?? '').trim(),
          origin: 'ad_hoc',
          taskKind: 'observable_work',
          status: 'planned',
        });
        if (input.adHocSkillIds.length > 0) {
          yield* db.insert(schema.activitySkill).values(
            input.adHocSkillIds.map((skillId, position) => ({
              tenantId: actor.tenantId,
              activityId: activityId as ActivityId,
              skillId,
              position,
            })),
          );
        }
      }
      const [activity] = yield* db
        .select()
        .from(schema.activity)
        .where(eq(schema.activity.id, activityId));
      if (!activity) return yield* Effect.die('invariant: activity vanished');
      const nextStatus = ActivityLifecycle.next(
        activity.status as ActivityStatus,
        {},
        { type: 'LOG_INTERACTION' },
      );
      if (nextStatus && nextStatus !== activity.status) {
        yield* db
          .update(schema.activity)
          .set({ status: nextStatus, version: activity.version + 1, updatedAt: yield* now })
          .where(eq(schema.activity.id, activity.id));
        yield* recordAudit(actor, {
          entityType: 'activity',
          entityId: activity.id,
          event: 'LOG_INTERACTION',
          from: activity.status,
          to: nextStatus,
        });
      }
      yield* db.insert(schema.interaction).values({
        id: interactionId,
        tenantId: actor.tenantId,
        activityId: activity.id,
        ownerId: actor.personId,
        loggedById: actor.personId,
        occurredOn: input.occurredOn,
        kind: input.kind,
        clientRef: input.clientRef,
        createdAt: yield* now,
      });
      yield* db.insert(schema.evidence).values({
        id: evidenceId,
        tenantId: actor.tenantId,
        interactionId,
        authorId: actor.personId,
        body: input.reflection,
        contentDigest: digestOf(input.reflection),
        status: screening.status,
        holdReason: screening.holdReason,
      });
      yield* recordAudit(actor, {
        entityType: 'interaction',
        entityId: interactionId,
        event: 'LOG',
        data: { kind: input.kind },
      });
      yield* recordAudit(actor, {
        entityType: 'evidence',
        entityId: evidenceId,
        event: screening.status === 'held' ? 'HOLD' : 'SUBMIT',
        to: screening.status,
        ...(screening.status === 'held' && { reasonCode: 'privacy_local' as const }),
        policyVersion: 'local-screen@1',
      });
    }),
  );
  if (screening.status === 'available' && decisions.availability.enabled)
    yield* afterCommit(screenEvidenceWithAssistant(actor, evidenceId));
  return interactionId;
});

/** The author rewrites held or available evidence; it goes back through screening. */
export const reviseEvidence = Effect.fn('useCase.reviseEvidence')(function* (
  interactionId: InteractionId,
  body: string,
) {
  const actor = yield* CurrentActor;
  const db = yield* Db;
  const decisions = yield* Decisions;
  const [evidence] = yield* db
    .select()
    .from(schema.evidence)
    .where(
      and(
        eq(schema.evidence.tenantId, actor.tenantId),
        eq(schema.evidence.interactionId, interactionId),
      ),
    );
  if (!evidence)
    return yield* Effect.fail(new NotFound({ entity: 'interaction', id: interactionId }));
  const from = evidence.status as EvidenceStatus;
  yield* decide({
    lifecycle: EvidenceLifecycle,
    from,
    facts: {},
    event: { type: 'REVISE' },
    permitted: evidence.authorId === actor.personId,
    forbiddenMessage: 'Only the author can revise this.',
  });
  const screening = initialEvidenceState(body);
  yield* transactionally(
    Effect.gen(function* () {
      yield* db
        .update(schema.evidence)
        .set({
          body,
          contentDigest: digestOf(body),
          status: screening.status,
          holdReason: screening.holdReason,
          version: evidence.version + 1,
          updatedAt: yield* now,
        })
        .where(
          and(eq(schema.evidence.id, evidence.id), eq(schema.evidence.version, evidence.version)),
        )
        .returning({ id: schema.evidence.id })
        .pipe(Effect.flatMap(requireUpdated('reflection')));
      yield* recordAudit(actor, {
        entityType: 'evidence',
        entityId: evidence.id,
        event: 'REVISE',
        from,
        to: screening.status,
        ...(screening.status === 'held' && { reasonCode: 'privacy_local' as const }),
        policyVersion: 'local-screen@1',
      });
    }),
  );
  if (screening.status === 'available' && decisions.availability.enabled)
    yield* afterCommit(screenEvidenceWithAssistant(actor, evidence.id));
});
