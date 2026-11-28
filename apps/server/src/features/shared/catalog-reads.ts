import type {
  ActivityId,
  ActivityTemplateId,
  AttributeId,
  Level,
  PlanId,
  PlanKpiId,
  PlanSkillRole,
  SkillDefinition,
  SkillId,
  SkillIndicatorId,
  SkillVersionId,
  TenantId,
} from '@repo/domain';
import { Db, schema } from '@repo/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { Effect } from 'effect';

/** Rebuilds published definitions from relational rows (docs/architecture/data-model.md). */
export const loadDefinitions = Effect.fn('catalog.definitions')(function* (
  tenantId: TenantId,
  versionIds: ReadonlyArray<SkillVersionId>,
) {
  const unique = [...new Set(versionIds)];
  const result = new Map<SkillVersionId, SkillDefinition>();
  if (unique.length === 0) return result;
  const db = yield* Db;
  const [levels, indicators] = yield* Effect.all([
    db
      .select()
      .from(schema.skillLevel)
      .where(
        and(
          eq(schema.skillLevel.tenantId, tenantId),
          inArray(schema.skillLevel.skillVersionId, unique),
        ),
      )
      .orderBy(asc(schema.skillLevel.level)),
    db
      .select()
      .from(schema.skillIndicator)
      .where(
        and(
          eq(schema.skillIndicator.tenantId, tenantId),
          inArray(schema.skillIndicator.skillVersionId, unique),
        ),
      )
      .orderBy(asc(schema.skillIndicator.position)),
  ]);
  for (const versionId of unique) {
    result.set(versionId, {
      levels: levels
        .filter((l) => l.skillVersionId === versionId)
        .map((l) => ({
          level: l.level as Level,
          summary: l.summary,
          indicators: indicators
            .filter((i) => i.skillVersionId === versionId && i.level === l.level)
            .map((i) => ({ id: i.id as SkillIndicatorId, lineageKey: i.lineageKey, text: i.text })),
        })),
    });
  }
  return result;
});

export interface PlanSkillRow {
  readonly skillId: SkillId;
  readonly role: PlanSkillRole;
  readonly targetLevel: Level;
  readonly targetDemonstrations: number | null;
  readonly outcome: string | null;
}

export const loadPlanSkills = Effect.fn('plan.skills')(function* (
  tenantId: TenantId,
  planIds: ReadonlyArray<PlanId>,
) {
  const result = new Map<PlanId, Array<PlanSkillRow>>();
  if (planIds.length === 0) return result;
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.planSkill)
    .where(
      and(eq(schema.planSkill.tenantId, tenantId), inArray(schema.planSkill.planId, [...planIds])),
    )
    .orderBy(asc(schema.planSkill.position));
  for (const row of rows) {
    const list = result.get(row.planId) ?? [];
    list.push({
      skillId: row.skillId,
      role: row.role as PlanSkillRole,
      targetLevel: row.targetLevel as Level,
      targetDemonstrations: row.targetDemonstrations,
      outcome: row.outcome,
    });
    result.set(row.planId, list);
  }
  return result;
});

export interface PlanAttributeRow {
  readonly attributeId: AttributeId;
  readonly targetReadiness: number;
  readonly position: number;
}

export const loadPlanAttributes = Effect.fn('plan.attributes')(function* (
  tenantId: TenantId,
  planIds: ReadonlyArray<PlanId>,
) {
  const result = new Map<PlanId, Array<PlanAttributeRow>>();
  if (planIds.length === 0) return result;
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.planAttribute)
    .where(
      and(
        eq(schema.planAttribute.tenantId, tenantId),
        inArray(schema.planAttribute.planId, [...planIds]),
      ),
    )
    .orderBy(asc(schema.planAttribute.position));
  for (const row of rows) {
    const list = result.get(row.planId) ?? [];
    list.push({
      attributeId: row.attributeId,
      targetReadiness: row.targetReadiness,
      position: row.position,
    });
    result.set(row.planId, list);
  }
  return result;
});

export interface AttributeSkillRow {
  readonly skillId: SkillId;
  readonly weight: number;
  readonly expectedLevel: Level;
  readonly position: number;
}

export const loadAttributeSkills = Effect.fn('attribute.skills')(function* (
  tenantId: TenantId,
  attributeIds: ReadonlyArray<AttributeId>,
) {
  const result = new Map<AttributeId, Array<AttributeSkillRow>>();
  if (attributeIds.length === 0) return result;
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.attributeSkill)
    .where(
      and(
        eq(schema.attributeSkill.tenantId, tenantId),
        inArray(schema.attributeSkill.attributeId, [...attributeIds]),
      ),
    )
    .orderBy(asc(schema.attributeSkill.position));
  for (const row of rows) {
    const list = result.get(row.attributeId) ?? [];
    list.push({
      skillId: row.skillId,
      weight: row.weight,
      expectedLevel: row.expectedLevel as Level,
      position: row.position,
    });
    result.set(row.attributeId, list);
  }
  return result;
});

export const loadPlanKpis = Effect.fn('plan.kpis')(function* (
  tenantId: TenantId,
  planIds: ReadonlyArray<PlanId>,
) {
  const result = new Map<PlanId, Array<typeof schema.planKpi.$inferSelect>>();
  if (planIds.length === 0) return result;
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.planKpi)
    .where(and(eq(schema.planKpi.tenantId, tenantId), inArray(schema.planKpi.planId, [...planIds])))
    .orderBy(asc(schema.planKpi.position), asc(schema.planKpi.createdAt));
  for (const row of rows) {
    const list = result.get(row.planId) ?? [];
    list.push(row);
    result.set(row.planId, list);
  }
  return result;
});

export const loadKpiCheckpoints = Effect.fn('plan.kpiCheckpoints')(function* (
  tenantId: TenantId,
  kpiIds: ReadonlyArray<PlanKpiId>,
) {
  const result = new Map<PlanKpiId, Array<typeof schema.planKpiCheckpoint.$inferSelect>>();
  if (kpiIds.length === 0) return result;
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.planKpiCheckpoint)
    .where(
      and(
        eq(schema.planKpiCheckpoint.tenantId, tenantId),
        inArray(schema.planKpiCheckpoint.kpiId, [...kpiIds]),
      ),
    )
    .orderBy(asc(schema.planKpiCheckpoint.recordedOn), asc(schema.planKpiCheckpoint.createdAt));
  for (const row of rows) {
    const list = result.get(row.kpiId) ?? [];
    list.push(row);
    result.set(row.kpiId, list);
  }
  return result;
});

export const loadActivitySkills = Effect.fn('activity.skills')(function* (
  tenantId: TenantId,
  activityIds: ReadonlyArray<ActivityId>,
) {
  const result = new Map<ActivityId, Array<SkillId>>();
  if (activityIds.length === 0) return result;
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.activitySkill)
    .where(
      and(
        eq(schema.activitySkill.tenantId, tenantId),
        inArray(schema.activitySkill.activityId, [...activityIds]),
      ),
    )
    .orderBy(asc(schema.activitySkill.position));
  for (const row of rows)
    result.set(row.activityId, [...(result.get(row.activityId) ?? []), row.skillId]);
  return result;
});

export const loadTemplateSkills = Effect.fn('template.skills')(function* (
  tenantId: TenantId,
  templateIds: ReadonlyArray<ActivityTemplateId>,
) {
  const result = new Map<ActivityTemplateId, Array<SkillId>>();
  if (templateIds.length === 0) return result;
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.activityTemplateSkill)
    .where(
      and(
        eq(schema.activityTemplateSkill.tenantId, tenantId),
        inArray(schema.activityTemplateSkill.templateId, [...templateIds]),
      ),
    )
    .orderBy(asc(schema.activityTemplateSkill.position));
  for (const row of rows)
    result.set(row.templateId, [...(result.get(row.templateId) ?? []), row.skillId]);
  return result;
});
