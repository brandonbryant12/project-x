import { describe, expect, it } from 'vitest';
import { AttributeId, SkillId, type IsoDate } from './ids.ts';
import { validatePlanTierComposition, type PlanCompositionInput } from './plans.ts';

const [s1, s2, s3, s4] = [
  SkillId.generate(),
  SkillId.generate(),
  SkillId.generate(),
  SkillId.generate(),
];
const attr = AttributeId.generate();
const start = '2026-06-01' as IsoDate;
const end = (days: number) =>
  new Date(Date.parse(`${start}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10) as IsoDate;
const primary = (skillId: SkillId) => ({ skillId, role: 'primary' as const });
const secondary = (skillId: SkillId) => ({ skillId, role: 'secondary' as const });

/** A valid plan of each tier; each case below breaks exactly one rule. */
const valid: Record<PlanCompositionInput['tier'], PlanCompositionInput> = {
  point_in_time: {
    tier: 'point_in_time',
    periodStart: start,
    periodEnd: end(14),
    skills: [primary(s1)],
    attributeIds: [],
  },
  tactical: {
    tier: 'tactical',
    periodStart: start,
    periodEnd: end(35),
    skills: [primary(s1), secondary(s2), secondary(s3)],
    attributeIds: [],
    kpiCount: 2,
  },
  strategic: {
    tier: 'strategic',
    periodStart: start,
    periodEnd: end(180),
    skills: [primary(s1), secondary(s2)],
    attributeIds: [attr],
    kpiCount: 3,
  },
};

/** I35: a plan's shape matches its tier, whoever builds it (UI, API, seed). */
describe('I35: plan tier composition', () => {
  it('accepts a well-formed plan of every tier', () => {
    for (const input of Object.values(valid)) {
      expect(validatePlanTierComposition(input)).toBeNull();
    }
  });

  it.each<[string, PlanCompositionInput, string]>([
    [
      'a point-in-time sprint longer than 4 weeks',
      { ...valid.point_in_time, periodEnd: end(35) },
      'periodEnd',
    ],
    [
      'a point-in-time sprint with a secondary skill',
      { ...valid.point_in_time, skills: [primary(s1), secondary(s2)] },
      'skills',
    ],
    [
      'a tactical plan shorter than 3 weeks',
      { ...valid.tactical, periodEnd: end(10) },
      'periodEnd',
    ],
    [
      'a tactical plan with three secondary skills',
      { ...valid.tactical, skills: [primary(s1), secondary(s2), secondary(s3), secondary(s4)] },
      'skills',
    ],
    [
      'a tactical plan with no primary skill',
      { ...valid.tactical, skills: [secondary(s2)] },
      'skills',
    ],
    ['a tactical plan over its KPI cap', { ...valid.tactical, kpiCount: 5 }, 'kpis'],
    ['a strategic plan under 75 days', { ...valid.strategic, periodEnd: end(60) }, 'periodEnd'],
    [
      'a strategic plan with no attribute',
      { ...valid.strategic, attributeIds: [] },
      'attributeIds',
    ],
    [
      'a strategic plan with only one skill',
      { ...valid.strategic, skills: [primary(s1)] },
      'skills',
    ],
    ['a plan that ends before it starts', { ...valid.tactical, periodEnd: end(-1) }, 'periodEnd'],
    [
      'the same skill chosen twice',
      { ...valid.tactical, skills: [primary(s1), secondary(s1)] },
      'skills',
    ],
  ])('refuses %s', (_name, input, field) => {
    expect(validatePlanTierComposition(input)?.field).toBe(field);
  });
});
