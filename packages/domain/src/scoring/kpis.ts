import type { IsoDate } from '../ids.ts';
import { daysBetweenIso } from '../plans.ts';
import type { KpiDirection, KpiStatus } from '../vocabulary.ts';

export interface KpiEvaluationInput {
  readonly baselineValue: number;
  readonly targetValue: number;
  readonly currentValue: number;
  readonly direction: KpiDirection;
  readonly checkpointCount: number;
  readonly periodStart: IsoDate;
  readonly periodEnd: IsoDate;
  readonly asOf: IsoDate;
}

export interface KpiEvaluation {
  readonly delta: number;
  readonly progressPercent: number;
  readonly status: KpiStatus;
}

const clamp = (min: number, max: number, value: number) => Math.max(min, Math.min(max, value));
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Pure KPI progress & health evaluator for Tactical and Strategic plans.
 * KPIs track practice/business outcomes and NEVER write skill credit (Rule 1).
 */
export const evaluateKpi = (input: KpiEvaluationInput): KpiEvaluation => {
  const { baselineValue, targetValue, currentValue, direction, checkpointCount } = input;
  const delta = round2(currentValue - baselineValue);

  let progressPercent = 0;
  if (targetValue === baselineValue) {
    const met =
      direction === 'higher_is_better' ? currentValue >= targetValue : currentValue <= targetValue;
    progressPercent = met ? 100 : 0;
  } else if (direction === 'higher_is_better') {
    progressPercent = clamp(
      0,
      100,
      Math.round(((currentValue - baselineValue) / (targetValue - baselineValue)) * 100),
    );
  } else {
    progressPercent = clamp(
      0,
      100,
      Math.round(((baselineValue - currentValue) / (baselineValue - targetValue)) * 100),
    );
  }

  let status: KpiStatus;
  if (progressPercent >= 100) {
    status = 'achieved';
  } else if (checkpointCount === 0 && currentValue === baselineValue) {
    status = 'not_started';
  } else {
    const totalDays = Math.max(1, daysBetweenIso(input.periodStart, input.periodEnd));
    const elapsedDays = clamp(0, totalDays, daysBetweenIso(input.periodStart, input.asOf));
    const timePct = (elapsedDays / totalDays) * 100;
    status = progressPercent >= Math.max(0, timePct - 20) ? 'on_track' : 'at_risk';
  }

  return { delta, progressPercent, status };
};
