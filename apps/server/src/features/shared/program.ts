import type { IsoDate, PlanTier, TenantId } from '@repo/domain';
import { Db, schema } from '@repo/db';
import { and, eq, gte, inArray, isNotNull } from 'drizzle-orm';
import { Effect } from 'effect';
import { addDaysIso } from '../../platform/time.ts';

/**
 * Program figures (ADR 0021): aggregates only, never names. Any count drawn
 * from fewer than MIN_CELL people is withheld (null).
 */
export const MIN_CELL = 5;

export const cell = (n: number) => (n >= MIN_CELL ? n : null);

/**
 * How many people have an active or paused plan, how many of them were
 * observed (signed) for work done in the last six weeks of business days,
 * and privacy-suppressed counts of active/paused plans by tier.
 */
export const planCoverage = Effect.fn('program.coverage')(function* (
  tenantId: TenantId,
  on: IsoDate,
) {
  const db = yield* Db;
  const activePlans = yield* db
    .select({ ownerId: schema.plan.ownerId, tier: schema.plan.tier })
    .from(schema.plan)
    .where(
      and(eq(schema.plan.tenantId, tenantId), inArray(schema.plan.status, ['active', 'paused'])),
    );
  const ownerIds = [...new Set(activePlans.map((p) => p.ownerId))];
  const tierCounts: Record<PlanTier, number> = {
    point_in_time: 0,
    tactical: 0,
    strategic: 0,
  };
  for (const p of activePlans) {
    const t = p.tier as PlanTier;
    if (t in tierCounts) tierCounts[t] += 1;
  }
  const observed = ownerIds.length
    ? yield* db
        .selectDistinct({ subjectId: schema.observation.subjectId })
        .from(schema.observation)
        .innerJoin(schema.interaction, eq(schema.interaction.id, schema.observation.interactionId))
        .where(
          and(
            eq(schema.observation.tenantId, tenantId),
            isNotNull(schema.observation.signedAt),
            gte(schema.interaction.occurredOn, addDaysIso(on, -42)),
            inArray(schema.observation.subjectId, ownerIds),
          ),
        )
    : [];
  return {
    withPlan: ownerIds.length,
    observed: cell(observed.length),
    plansByTier: {
      point_in_time: cell(tierCounts.point_in_time),
      tactical: cell(tierCounts.tactical),
      strategic: cell(tierCounts.strategic),
    },
  };
});
