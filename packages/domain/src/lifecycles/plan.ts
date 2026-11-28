import { setup } from 'xstate';
import { PLAN_TIER_CONFIG } from '../plans.ts';
import type { PlanTier } from '../vocabulary.ts';
import { defineLifecycle } from './lifecycle.ts';

/**
 * DevelopmentPlan: a coachee's plan across one of 3 tiers (`point_in_time`,
 * `tactical`, `strategic`). Starts active immediately by default, or flows
 * through `PROPOSE` / `AGREE` / `ENDORSE` when formal alignment is used.
 */
export interface PlanFacts {
  readonly focusSkillCount: number;
  readonly activityCount: number;
  readonly endorsed: boolean;
  readonly tier?: PlanTier;
  readonly attributeCount?: number;
}

export const MAX_FOCUS_SKILLS = 6;

export type PlanEvent =
  | { readonly type: 'PROPOSE' }
  | { readonly type: 'REVISE' }
  | { readonly type: 'AGREE' }
  | { readonly type: 'ENDORSE' }
  | { readonly type: 'PAUSE' }
  | { readonly type: 'RESUME' }
  | { readonly type: 'COMPLETE' }
  | { readonly type: 'CANCEL' }
  | { readonly type: 'EXPIRE' };

const planMachine = setup({
  types: { context: {} as PlanFacts, events: {} as PlanEvent },
  guards: {
    proposable: ({ context }) => {
      const tier = context.tier ?? 'tactical';
      const cfg = PLAN_TIER_CONFIG[tier];
      const skillsOk =
        context.focusSkillCount >= cfg.minTotalSkills &&
        context.focusSkillCount <= cfg.maxTotalSkills;
      const attrsOk =
        context.attributeCount === undefined
          ? true
          : context.attributeCount >= cfg.minAttributes &&
            context.attributeCount <= cfg.maxAttributes;
      return skillsOk && attrsOk;
    },
    notEndorsed: ({ context }) => !context.endorsed,
  },
}).createMachine({
  id: 'plan',
  initial: 'draft',
  context: { focusSkillCount: 0, activityCount: 0, endorsed: false },
  states: {
    draft: {
      on: { PROPOSE: { target: 'proposed', guard: 'proposable' }, CANCEL: 'canceled' },
    },
    proposed: {
      on: {
        AGREE: 'active',
        REVISE: 'draft',
        ENDORSE: { target: 'proposed', guard: 'notEndorsed' },
        CANCEL: 'canceled',
        EXPIRE: 'expired',
      },
    },
    active: {
      on: {
        ENDORSE: { target: 'active', guard: 'notEndorsed' },
        PAUSE: 'paused',
        COMPLETE: 'completed',
        CANCEL: 'canceled',
        EXPIRE: 'expired',
      },
    },
    paused: { on: { RESUME: 'active', CANCEL: 'canceled', EXPIRE: 'expired' } },
    completed: { type: 'final' },
    canceled: { type: 'final' },
    expired: { type: 'final' },
  },
});

export const PlanLifecycle = defineLifecycle({
  name: 'plan',
  machine: planMachine,
  states: ['draft', 'proposed', 'active', 'paused', 'completed', 'canceled', 'expired'],
  events: [
    'PROPOSE',
    'REVISE',
    'AGREE',
    'ENDORSE',
    'PAUSE',
    'RESUME',
    'COMPLETE',
    'CANCEL',
    'EXPIRE',
  ],
  initialStates: ['draft', 'active'],
  terminalStates: ['completed', 'canceled', 'expired'],
});

export type PlanStatus = (typeof PlanLifecycle.states)[number];
export type PlanEventType = PlanEvent['type'];
/** States considered open/current for plan tier concurrency limits. */
export const CURRENT_PLAN_STATES = ['draft', 'proposed', 'active', 'paused'] as const;
/** Default grace days after period end before an unfinished plan expires. */
export const PLAN_GRACE_DAYS = 14;
