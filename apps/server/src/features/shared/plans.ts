import {
  CURRENT_PLAN_STATES,
  PLAN_TIER_ORDER,
  coachesOf,
  leaderOf,
  type IsoDate,
  type PersonId,
  type PlanId,
  type PlanTier,
  type RelationshipFacts,
  type SkillId,
  type TenantId,
} from '@repo/domain';
import { Db, schema } from '@repo/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { Effect } from 'effect';

export type PlanRow = typeof schema.plan.$inferSelect;

/** Who may agree a plan: the owner's coach, or their leader if they have no coach. */
export const planAgreers = (facts: RelationshipFacts, ownerId: PersonId, on: IsoDate) => {
  const coaches = coachesOf(facts, ownerId, on);
  if (coaches.length > 0) return coaches;
  const leader = leaderOf(facts, ownerId, on);
  return leader ? [leader] : [];
};

const sortPlansByTier = (rows: ReadonlyArray<PlanRow>): Array<PlanRow> =>
  rows.toSorted(
    (a, b) =>
      (PLAN_TIER_ORDER[a.tier as PlanTier] ?? 9) - (PLAN_TIER_ORDER[b.tier as PlanTier] ?? 9) ||
      a.periodEnd.localeCompare(b.periodEnd),
  );

/** All open/current plans (draft, proposed, active, paused) for one person, ordered by tier & urgency. */
export const activePlansOf = Effect.fn('development.activePlans')(function* (
  tenantId: TenantId,
  personId: PersonId,
) {
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.plan)
    .where(
      and(
        eq(schema.plan.tenantId, tenantId),
        eq(schema.plan.ownerId, personId),
        inArray(schema.plan.status, [...CURRENT_PLAN_STATES]),
      ),
    )
    .orderBy(asc(schema.plan.periodEnd));
  return sortPlansByTier(rows);
});

/** All open/current plans for many people, grouped by ownerId. */
export const activePlansForMany = Effect.fn('development.activePlansMany')(function* (
  tenantId: TenantId,
  personIds: ReadonlyArray<PersonId>,
) {
  const result = new Map<PersonId, Array<PlanRow>>();
  if (personIds.length === 0) return result;
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.plan)
    .where(
      and(
        eq(schema.plan.tenantId, tenantId),
        inArray(schema.plan.ownerId, [...personIds]),
        inArray(schema.plan.status, [...CURRENT_PLAN_STATES]),
      ),
    )
    .orderBy(asc(schema.plan.periodEnd));
  for (const row of rows) {
    const list = result.get(row.ownerId) ?? [];
    list.push(row);
    result.set(row.ownerId, list);
  }
  for (const [ownerId, list] of result.entries()) {
    result.set(ownerId, sortPlansByTier(list));
  }
  return result;
});

/**
 * Picks the best matching active plan for an ad-hoc activity/observation given
 * skillIds: prefers the narrowest active plan (`point_in_time` > `tactical` > `strategic`)
 * that includes at least one of `skillIds`, falling back to `null` if none match.
 */
export const resolveTargetPlanForSkills = Effect.fn('plan.resolveForSkills')(function* (
  tenantId: TenantId,
  personId: PersonId,
  skillIds: ReadonlyArray<SkillId>,
  explicitPlanId?: PlanId | null,
) {
  const plans = yield* activePlansOf(tenantId, personId);
  if (explicitPlanId) {
    const match = plans.find((p) => p.id === explicitPlanId);
    if (match) return match.id;
  }
  if (plans.length === 0) return null;
  if (skillIds.length === 0) return plans[0]?.id ?? null;
  const db = yield* Db;
  const planSkills = yield* db
    .select({ planId: schema.planSkill.planId, skillId: schema.planSkill.skillId })
    .from(schema.planSkill)
    .where(
      and(
        eq(schema.planSkill.tenantId, tenantId),
        inArray(
          schema.planSkill.planId,
          plans.map((p) => p.id),
        ),
        inArray(schema.planSkill.skillId, [...skillIds]),
      ),
    );
  const matchingPlanIds = new Set(planSkills.map((ps) => ps.planId));
  // `plans` is already sorted point_in_time → tactical → strategic
  const best = plans.find((p) => matchingPlanIds.has(p.id));
  return best?.id ?? null;
});

/** Skill ids across all of a person's current plans. */
export const currentPlanSkillIds = Effect.fn('plan.currentSkills')(function* (
  tenantId: TenantId,
  personId: PersonId,
) {
  const db = yield* Db;
  const rows = yield* db
    .select({ skillId: schema.planSkill.skillId })
    .from(schema.planSkill)
    .innerJoin(schema.plan, eq(schema.plan.id, schema.planSkill.planId))
    .where(
      and(
        eq(schema.plan.tenantId, tenantId),
        eq(schema.plan.ownerId, personId),
        inArray(schema.plan.status, [...CURRENT_PLAN_STATES]),
      ),
    );
  return new Set<SkillId>(rows.map((r) => r.skillId));
});

/** Per-skill active plan memberships (planIds + tiers) for Skill Catalog enrichment. */
export const currentPlanMembershipBySkill = Effect.fn('plan.skillMemberships')(function* (
  tenantId: TenantId,
  personId: PersonId,
) {
  const db = yield* Db;
  const rows = yield* db
    .select({
      skillId: schema.planSkill.skillId,
      planId: schema.plan.id,
      tier: schema.plan.tier,
    })
    .from(schema.planSkill)
    .innerJoin(schema.plan, eq(schema.plan.id, schema.planSkill.planId))
    .where(
      and(
        eq(schema.plan.tenantId, tenantId),
        eq(schema.plan.ownerId, personId),
        inArray(schema.plan.status, [...CURRENT_PLAN_STATES]),
      ),
    );
  const map = new Map<SkillId, { planIds: Array<PlanId>; tiers: Array<PlanTier> }>();
  for (const r of rows) {
    const entry = map.get(r.skillId) ?? { planIds: [], tiers: [] };
    if (!entry.planIds.includes(r.planId)) entry.planIds.push(r.planId);
    const tier = r.tier as PlanTier;
    if (!entry.tiers.includes(tier)) entry.tiers.push(tier);
    map.set(r.skillId, entry);
  }
  return map;
});
