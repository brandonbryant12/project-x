import type { AttributeId, IsoDate, SkillId } from '../ids.ts';
import type { BadgeLevel, Level } from '../vocabulary.ts';
import {
  DEFAULT_BADGE_CRITERIA,
  evaluateBadge,
  type BadgeCriteriaConfig,
  type CreditFact,
} from './badges.ts';

export interface AttributeSkillSpec {
  readonly skillId: SkillId;
  readonly expectedLevel: Level;
  readonly weight: number;
}

export interface AttributeCreditFact extends CreditFact {
  readonly skillId: SkillId;
}

export interface AttributeBadgeFact {
  readonly skillId: SkillId;
  readonly level: BadgeLevel;
}

export interface AttributeSkillEvaluation {
  readonly skillId: SkillId;
  readonly expectedLevel: Level;
  readonly weight: number;
  readonly heldLevel: number;
  readonly highestDemonstratedLevel: number;
  readonly demonstrations: number;
  /** 0–100 verified readiness score for this constituent skill. */
  readonly skillScore: number;
  readonly inActivePlan: boolean;
}

export interface AttributeProgressEvaluation {
  readonly attributeId: AttributeId;
  /** 0–100 weighted readiness score derived strictly from verified credits & badges. */
  readonly readinessScore: number;
  readonly earnedPoints: number;
  readonly maxPoints: number;
  /** Verified points gained over the last 30 days (asOf - 30d → asOf). */
  readonly recentDeltaPoints: number;
  /** Mean of max(heldLevel, highestDemonstratedLevel) across constituent skills (1 decimal). */
  readonly averageLevel: number;
  readonly skillsMastered: number;
  readonly skillsInProgress: number;
  readonly totalSkills: number;
  readonly skills: ReadonlyArray<AttributeSkillEvaluation>;
}

const DAY_MS = 86_400_000;
const shiftIso = (iso: IsoDate, days: number): IsoDate =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10) as IsoDate;

const scoreSkill = (
  spec: AttributeSkillSpec,
  credits: ReadonlyArray<CreditFact>,
  heldBadges: ReadonlyArray<BadgeLevel>,
  criteria: BadgeCriteriaConfig,
): {
  readonly heldLevel: number;
  readonly highestDemonstratedLevel: number;
  readonly demonstrations: number;
  readonly skillScore: number;
} => {
  const heldLevel = heldBadges.length > 0 ? Math.max(...heldBadges) : 0;
  const highestDemonstratedLevel =
    credits.length > 0 ? Math.max(...credits.map((c) => c.level)) : 0;
  const distinctInteractions = new Set(credits.map((c) => c.interactionId)).size;

  const target = Math.max(2, Math.min(3, spec.expectedLevel)) as BadgeLevel;
  if (heldLevel >= target) {
    return {
      heldLevel,
      highestDemonstratedLevel,
      demonstrations: distinctInteractions,
      skillScore: 100,
    };
  }

  const nextTarget: BadgeLevel = heldLevel >= 2 ? 3 : 2;
  const evalNext = evaluateBadge(credits, nextTarget, criteria);
  const demoRatio =
    criteria.minDemonstrations > 0
      ? Math.min(1, evalNext.demonstrations / criteria.minDemonstrations)
      : 0;

  let skillScore = 0;
  if (target <= 2) {
    if (credits.length > 0) {
      skillScore = Math.min(95, Math.round(15 + 80 * demoRatio));
    }
  } else if (heldLevel >= 2) {
    skillScore = Math.min(95, Math.round(60 + 35 * demoRatio));
  } else if (credits.length > 0) {
    skillScore = Math.min(55, Math.round(15 + 40 * demoRatio));
  }

  return {
    heldLevel,
    highestDemonstratedLevel,
    demonstrations: distinctInteractions,
    skillScore,
  };
};

const weightedReadiness = (
  specs: ReadonlyArray<AttributeSkillSpec>,
  scoresBySkill: ReadonlyMap<SkillId, number>,
): number => {
  const totalWeight = specs.reduce((acc, s) => acc + Math.max(1, s.weight), 0);
  if (totalWeight === 0) return 0;
  const weightedSum = specs.reduce(
    (acc, s) => acc + (scoresBySkill.get(s.skillId) ?? 0) * Math.max(1, s.weight),
    0,
  );
  return Math.round(weightedSum / totalWeight);
};

/**
 * Pure derivation of Attribute Readiness ("attribute points", 0–100) from signed
 * credit entries and active badges. Never stores mutable counters; voiding an
 * observation immediately recalculates readiness cleanly (ADR 0023).
 */
export const evaluateAttributeProgress = (input: {
  readonly attributeId: AttributeId;
  readonly skills: ReadonlyArray<AttributeSkillSpec>;
  readonly credits: ReadonlyArray<AttributeCreditFact>;
  readonly heldBadges: ReadonlyArray<AttributeBadgeFact>;
  readonly activePlanSkillIds?: ReadonlySet<SkillId>;
  readonly criteria?: BadgeCriteriaConfig;
  readonly asOf: IsoDate;
}): AttributeProgressEvaluation => {
  const criteria = input.criteria ?? DEFAULT_BADGE_CRITERIA;
  const activeSet = input.activePlanSkillIds ?? new Set<SkillId>();
  const cutoff = shiftIso(input.asOf, -30);

  const nowScores = new Map<SkillId, number>();
  const priorScores = new Map<SkillId, number>();
  const skillEvaluations: Array<AttributeSkillEvaluation> = [];

  for (const spec of input.skills) {
    const skillCredits = input.credits.filter((c) => c.skillId === spec.skillId);
    const skillBadges = input.heldBadges
      .filter((b) => b.skillId === spec.skillId)
      .map((b) => b.level);
    const current = scoreSkill(spec, skillCredits, skillBadges, criteria);
    nowScores.set(spec.skillId, current.skillScore);

    // Baseline 30 days ago using only credits demonstrated before cutoff.
    const priorCredits = skillCredits.filter((c) => c.demonstratedOn < cutoff);
    const priorBadges: Array<BadgeLevel> = ([2, 3] as const).filter(
      (lvl) => evaluateBadge(priorCredits, lvl, criteria).met,
    );
    const prior = scoreSkill(spec, priorCredits, priorBadges, criteria);
    priorScores.set(spec.skillId, prior.skillScore);

    skillEvaluations.push({
      skillId: spec.skillId,
      expectedLevel: spec.expectedLevel,
      weight: spec.weight,
      heldLevel: current.heldLevel,
      highestDemonstratedLevel: current.highestDemonstratedLevel,
      demonstrations: current.demonstrations,
      skillScore: current.skillScore,
      inActivePlan: activeSet.has(spec.skillId),
    });
  }

  const readinessScore = weightedReadiness(input.skills, nowScores);
  const priorReadiness = weightedReadiness(input.skills, priorScores);
  const recentDeltaPoints = Math.max(0, readinessScore - priorReadiness);

  const totalSkills = skillEvaluations.length;
  const skillsMastered = skillEvaluations.filter(
    (s) => s.heldLevel >= Math.max(2, Math.min(3, s.expectedLevel)),
  ).length;
  const skillsInProgress = skillEvaluations.filter(
    (s) =>
      s.heldLevel < Math.max(2, Math.min(3, s.expectedLevel)) &&
      (s.demonstrations > 0 || s.inActivePlan),
  ).length;
  const avgRaw =
    totalSkills > 0
      ? skillEvaluations.reduce(
          (acc, s) => acc + Math.max(s.heldLevel, s.highestDemonstratedLevel),
          0,
        ) / totalSkills
      : 0;
  const averageLevel = Math.round(avgRaw * 10) / 10;

  return {
    attributeId: input.attributeId,
    readinessScore,
    earnedPoints: readinessScore,
    maxPoints: 100,
    recentDeltaPoints,
    averageLevel,
    skillsMastered,
    skillsInProgress,
    totalSkills,
    skills: skillEvaluations,
  };
};
