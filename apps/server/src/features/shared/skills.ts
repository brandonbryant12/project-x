import type { AttributeRef, SkillRef } from '@repo/api';
import type { AttributeCategory, AttributeId, SkillDomain, SkillId, TenantId } from '@repo/domain';
import { Db, schema } from '@repo/db';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { Effect } from 'effect';

export type SkillRow = typeof schema.skill.$inferSelect;
export type AttributeRow = typeof schema.attribute.$inferSelect;

export interface LoadedSkill {
  readonly row: SkillRow;
  readonly primaryAttribute: AttributeRef | null;
}

export const toAttributeRef = (row: AttributeRow): AttributeRef => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  category: row.category as AttributeCategory,
});

export const toSkillRef = (
  skill: SkillRow | LoadedSkill,
  primaryAttributeOverride?: AttributeRef | null,
): SkillRef => {
  const row = 'row' in skill ? skill.row : skill;
  const loadedAttribute = 'row' in skill ? skill.primaryAttribute : null;
  const primaryAttribute =
    primaryAttributeOverride === undefined ? loadedAttribute : primaryAttributeOverride;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    domain: row.domain as SkillDomain,
    primaryAttribute,
  };
};

/** Loads each skill's primary attribute (highest weight, then lowest position). */
export const loadSkillAttributes = Effect.fn('skills.attributes')(function* (
  tenantId: TenantId,
  skillIds: ReadonlyArray<SkillId>,
) {
  const unique = [...new Set(skillIds)];
  const bySkill = new Map<SkillId, Array<AttributeRef>>();
  if (unique.length === 0) return bySkill;
  const db = yield* Db;
  const rows = yield* db
    .select({
      skillId: schema.attributeSkill.skillId,
      attribute: schema.attribute,
    })
    .from(schema.attributeSkill)
    .innerJoin(
      schema.attribute,
      and(
        eq(schema.attribute.tenantId, schema.attributeSkill.tenantId),
        eq(schema.attribute.id, schema.attributeSkill.attributeId),
      ),
    )
    .where(
      and(
        eq(schema.attributeSkill.tenantId, tenantId),
        inArray(schema.attributeSkill.skillId, unique),
        eq(schema.attribute.status, 'published'),
      ),
    )
    .orderBy(desc(schema.attributeSkill.weight), asc(schema.attribute.position));
  for (const r of rows) {
    const list = bySkill.get(r.skillId) ?? [];
    list.push(toAttributeRef(r.attribute));
    bySkill.set(r.skillId, list);
  }
  return bySkill;
});

/** Loads skills by id, enriched with their primary AttributeRef so `toSkillRef` needs zero extra queries. */
export const loadSkills = Effect.fn('skills.load')(function* (
  tenantId: TenantId,
  ids: ReadonlyArray<SkillId>,
) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map<SkillId, LoadedSkill>();
  const db = yield* Db;
  const [rows, attrMap] = yield* Effect.all([
    db
      .select()
      .from(schema.skill)
      .where(and(eq(schema.skill.tenantId, tenantId), inArray(schema.skill.id, unique))),
    loadSkillAttributes(tenantId, unique),
  ]);
  return new Map<SkillId, LoadedSkill>(
    rows.map((row) => [row.id, { row, primaryAttribute: attrMap.get(row.id)?.[0] ?? null }]),
  );
});

export const loadAttributeRefs = Effect.fn('attributes.loadRefs')(function* (
  tenantId: TenantId,
  ids: ReadonlyArray<AttributeId>,
) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map<AttributeId, AttributeRef>();
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.attribute)
    .where(and(eq(schema.attribute.tenantId, tenantId), inArray(schema.attribute.id, unique)));
  return new Map<AttributeId, AttributeRef>(rows.map((r) => [r.id, toAttributeRef(r)]));
});

/** Ordered refs for ids, skipping any that no longer exist. */
export const refsFor = (
  skills: ReadonlyMap<SkillId, SkillRow | LoadedSkill>,
  ids: ReadonlyArray<SkillId>,
): Array<SkillRef> =>
  ids.flatMap((id) => {
    const entry = skills.get(id);
    return entry ? [toSkillRef(entry)] : [];
  });
