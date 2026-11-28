import { setup } from 'xstate';
import { defineLifecycle } from './lifecycle.ts';

/**
 * Activity (Plan Task / Practice Activity): one item of planned or ad-hoc work.
 * Can be checked off directly (`planned -> COMPLETE -> done`), reopened cleanly
 * (`done -> REOPEN -> underway|planned`), or progressed through real-work
 * interactions (`LOG_INTERACTION`). Checking off a task NEVER writes skill credit.
 */
export interface ActivityFacts {
  readonly hasInteractions?: boolean;
}

export type ActivityEvent =
  | { readonly type: 'LOG_INTERACTION' }
  | { readonly type: 'COMPLETE' }
  | { readonly type: 'REOPEN' }
  | { readonly type: 'CANCEL' }
  | { readonly type: 'EXPIRE' };

const activityMachine = setup({
  types: { context: {} as ActivityFacts, events: {} as ActivityEvent },
  guards: {
    hasInteractions: ({ context }) => context.hasInteractions === true,
  },
}).createMachine({
  id: 'activity',
  initial: 'planned',
  context: { hasInteractions: false },
  states: {
    planned: {
      on: {
        LOG_INTERACTION: 'underway',
        COMPLETE: 'done',
        CANCEL: 'canceled',
        EXPIRE: 'expired',
      },
    },
    underway: {
      on: {
        LOG_INTERACTION: 'underway',
        COMPLETE: 'done',
        CANCEL: 'canceled',
      },
    },
    done: {
      on: {
        REOPEN: [{ target: 'underway', guard: 'hasInteractions' }, { target: 'planned' }],
      },
    },
    canceled: { type: 'final' },
    expired: { type: 'final' },
  },
});

export const ActivityLifecycle = defineLifecycle({
  name: 'activity',
  machine: activityMachine,
  states: ['planned', 'underway', 'done', 'canceled', 'expired'],
  events: ['LOG_INTERACTION', 'COMPLETE', 'REOPEN', 'CANCEL', 'EXPIRE'],
  initialStates: ['planned', 'underway'],
  terminalStates: ['canceled', 'expired'],
});

export type ActivityStatus = (typeof ActivityLifecycle.states)[number];
export type ActivityEventType = ActivityEvent['type'];
/** Days after the due date before an activity with no interactions expires. */
export const ACTIVITY_GRACE_DAYS = 14;
