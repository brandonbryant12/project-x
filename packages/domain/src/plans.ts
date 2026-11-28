import type { AttributeId, IsoDate, SkillId } from './ids.ts';
import type { PlanSkillRole, PlanTier } from './vocabulary.ts';

export interface PlanTierConfig {
  readonly tier: PlanTier;
  readonly label: string;
  readonly horizonLabel: string;
  readonly summary: string;
  readonly minDays: number;
  readonly defaultDays: number;
  readonly maxDays: number;
  readonly maxActivePerPerson: number;
  readonly minPrimarySkills: number;
  readonly maxPrimarySkills: number;
  readonly minSecondarySkills: number;
  readonly maxSecondarySkills: number;
  readonly minTotalSkills: number;
  readonly maxTotalSkills: number;
  readonly minAttributes: number;
  readonly maxAttributes: number;
  readonly maxKpis: number;
  readonly recommendsKpis: boolean;
  readonly recommendsTargetRole: boolean;
  readonly graceDays: number;
}

/**
 * Single source of truth for the 3 Development Plan tiers shared across domain
 * validation, database/server rules, and the Guided Plan Builder UI.
 */
export const PLAN_TIER_CONFIG: Readonly<Record<PlanTier, PlanTierConfig>> = {
  point_in_time: {
    tier: 'point_in_time',
    label: 'Point-in-Time',
    horizonLabel: '1–3 weeks',
    summary: 'Short focused push with a few targeted tasks to move points in one skill.',
    minDays: 5,
    defaultDays: 14,
    maxDays: 28,
    maxActivePerPerson: 3,
    minPrimarySkills: 1,
    maxPrimarySkills: 1,
    minSecondarySkills: 0,
    maxSecondarySkills: 0,
    minTotalSkills: 1,
    maxTotalSkills: 1,
    minAttributes: 0,
    maxAttributes: 1,
    maxKpis: 1,
    recommendsKpis: false,
    recommendsTargetRole: false,
    graceDays: 7,
  },
  tactical: {
    tier: 'tactical',
    label: 'Tactical',
    horizonLabel: '4–6 weeks',
    summary:
      'Primary skill plus supporting skills paired with measurable KPI lift and observations.',
    minDays: 21,
    defaultDays: 35,
    maxDays: 63,
    maxActivePerPerson: 2,
    minPrimarySkills: 1,
    maxPrimarySkills: 1,
    minSecondarySkills: 0,
    maxSecondarySkills: 2,
    minTotalSkills: 1,
    maxTotalSkills: 3,
    minAttributes: 0,
    maxAttributes: 1,
    maxKpis: 4,
    recommendsKpis: true,
    recommendsTargetRole: false,
    graceDays: 14,
  },
  strategic: {
    tier: 'strategic',
    label: 'Strategic',
    horizonLabel: '3+ months',
    summary:
      'Long-horizon Attribute development across multiple skills and KPIs for next-role growth.',
    minDays: 75,
    defaultDays: 180,
    maxDays: 365,
    maxActivePerPerson: 1,
    minPrimarySkills: 1,
    maxPrimarySkills: 2,
    minSecondarySkills: 1,
    maxSecondarySkills: 5,
    minTotalSkills: 2,
    maxTotalSkills: 6,
    minAttributes: 1,
    maxAttributes: 2,
    maxKpis: 6,
    recommendsKpis: true,
    recommendsTargetRole: true,
    graceDays: 30,
  },
};

export const PLAN_GRACE_DAYS_BY_TIER: Readonly<Record<PlanTier, number>> = {
  point_in_time: PLAN_TIER_CONFIG.point_in_time.graceDays,
  tactical: PLAN_TIER_CONFIG.tactical.graceDays,
  strategic: PLAN_TIER_CONFIG.strategic.graceDays,
};

export const PLAN_TIER_ORDER: Readonly<Record<PlanTier, number>> = {
  point_in_time: 0,
  tactical: 1,
  strategic: 2,
};

const DAY_MS = 86_400_000;

export const daysBetweenIso = (start: IsoDate, end: IsoDate): number =>
  Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS);

export interface PlanCompositionInput {
  readonly tier: PlanTier;
  readonly periodStart: IsoDate;
  readonly periodEnd: IsoDate;
  readonly skills: ReadonlyArray<{ readonly skillId: SkillId; readonly role: PlanSkillRole }>;
  readonly attributeIds: ReadonlyArray<AttributeId>;
  readonly kpiCount?: number;
}

export interface PlanCompositionError {
  readonly field: 'periodEnd' | 'skills' | 'attributeIds' | 'kpis';
  readonly message: string;
}

/** Pure validation of a plan's duration, skill roles, attributes, and KPI limits against its tier. */
export const validatePlanTierComposition = (
  input: PlanCompositionInput,
): PlanCompositionError | null => {
  const cfg = PLAN_TIER_CONFIG[input.tier];
  const duration = daysBetweenIso(input.periodStart, input.periodEnd);
  if (duration <= 0) {
    return { field: 'periodEnd', message: 'The plan must end after it starts.' };
  }
  if (duration < cfg.minDays || duration > cfg.maxDays) {
    return {
      field: 'periodEnd',
      message: `${cfg.label} plans span ${cfg.horizonLabel} (${cfg.minDays}–${cfg.maxDays} days).`,
    };
  }
  const uniqueSkills = new Set(input.skills.map((s) => s.skillId));
  if (uniqueSkills.size !== input.skills.length) {
    return { field: 'skills', message: 'Each skill can be chosen once per plan.' };
  }
  const primaryCount = input.skills.filter((s) => s.role === 'primary').length;
  const secondaryCount = input.skills.filter((s) => s.role === 'secondary').length;
  if (primaryCount < cfg.minPrimarySkills || primaryCount > cfg.maxPrimarySkills) {
    return {
      field: 'skills',
      message:
        cfg.minPrimarySkills === cfg.maxPrimarySkills
          ? `${cfg.label} plans require exactly ${cfg.minPrimarySkills} primary skill.`
          : `${cfg.label} plans require ${cfg.minPrimarySkills}–${cfg.maxPrimarySkills} primary skills.`,
    };
  }
  if (secondaryCount < cfg.minSecondarySkills || secondaryCount > cfg.maxSecondarySkills) {
    return {
      field: 'skills',
      message:
        cfg.maxSecondarySkills === 0
          ? `${cfg.label} plans focus on a single primary skill without secondary skills.`
          : `${cfg.label} plans allow ${cfg.minSecondarySkills}–${cfg.maxSecondarySkills} secondary skills.`,
    };
  }
  if (input.skills.length < cfg.minTotalSkills || input.skills.length > cfg.maxTotalSkills) {
    return {
      field: 'skills',
      message: `${cfg.label} plans include ${cfg.minTotalSkills}–${cfg.maxTotalSkills} skills.`,
    };
  }
  const uniqueAttrs = new Set(input.attributeIds);
  if (uniqueAttrs.size !== input.attributeIds.length) {
    return { field: 'attributeIds', message: 'Each attribute can be linked once per plan.' };
  }
  if (uniqueAttrs.size < cfg.minAttributes || uniqueAttrs.size > cfg.maxAttributes) {
    return {
      field: 'attributeIds',
      message:
        cfg.minAttributes > 0
          ? `${cfg.label} plans require ${cfg.minAttributes}–${cfg.maxAttributes} linked attributes.`
          : `${cfg.label} plans allow at most ${cfg.maxAttributes} linked attribute.`,
    };
  }
  if (input.kpiCount !== undefined && input.kpiCount > cfg.maxKpis) {
    return {
      field: 'kpis',
      message: `${cfg.label} plans support up to ${cfg.maxKpis} KPIs.`,
    };
  }
  return null;
};
