import { describe, expect, it } from 'vitest';
import {
  ALL_LIFECYCLES,
  EngagementLifecycle,
  ObservationLifecycle,
  PlanLifecycle,
  MIN_NARRATIVE_LENGTH,
} from './index.ts';

type RawTransition = string | { readonly target?: string };

/** State graph of a machine; a guarded event lists its candidate transitions in order. */
const edgesOf = (lifecycle: (typeof ALL_LIFECYCLES)[number]) => {
  const states = (lifecycle.machine.config.states ?? {}) as Record<
    string,
    { on?: Record<string, RawTransition | ReadonlyArray<RawTransition>> }
  >;
  const adj = new Map<string, Set<string>>();
  for (const [from, def] of Object.entries(states)) {
    const targets = Object.values(def.on ?? {})
      .flat()
      .map((t) => (typeof t === 'string' ? t : (t.target ?? from)).replace(/^\./, ''));
    adj.set(from, new Set(targets));
  }
  return adj;
};

const reachableFrom = (starts: ReadonlyArray<string>, adj: ReadonlyMap<string, Set<string>>) => {
  const seen = new Set(starts);
  const queue = [...starts];
  for (let cur = queue.shift(); cur !== undefined; cur = queue.shift()) {
    for (const next of adj.get(cur) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
};

describe('every lifecycle', () => {
  for (const lifecycle of ALL_LIFECYCLES) {
    describe(`${lifecycle.name}`, () => {
      it('declares exactly the machine’s states', () => {
        expect(Object.keys(lifecycle.machine.config.states ?? {}).toSorted()).toEqual(
          [...lifecycle.states].toSorted(),
        );
      });

      it('declares exactly the events the machine handles', () => {
        const handled = new Set(
          Object.values(lifecycle.machine.config.states ?? {}).flatMap((s) =>
            Object.keys((s as { on?: object }).on ?? {}),
          ),
        );
        expect([...handled].toSorted()).toEqual([...lifecycle.events].toSorted());
      });

      it('marks terminal states final and nothing else', () => {
        const finals = Object.entries(lifecycle.machine.config.states ?? {})
          .filter(([, s]) => (s as { type?: string }).type === 'final')
          .map(([name]) => name)
          .toSorted();
        expect(finals).toEqual([...lifecycle.terminalStates].toSorted());
      });

      it('reaches every state, and every state can still reach an end (no dead ends)', () => {
        const adj = edgesOf(lifecycle);
        const reachable = reachableFrom(lifecycle.initialStates, adj);
        expect(lifecycle.states.filter((s) => !reachable.has(s))).toEqual([]);
        if (lifecycle.terminalStates.length === 0) return;
        const deadEnds = lifecycle.states.filter((state) => {
          const canReach = reachableFrom([state], adj);
          return !lifecycle.terminalStates.some((t) => canReach.has(t));
        });
        expect(deadEnds).toEqual([]);
      });
    });
  }
});

describe('observation', () => {
  const ready = {
    ratingsComplete: true,
    narrativeLength: MIN_NARRATIVE_LENGTH,
    privacyHold: false,
    acknowledged: false,
  };
  const L = ObservationLifecycle;

  it.each([
    ['requested', 'START', 'drafting'],
    ['requested', 'SIGN', 'signed'],
    ['drafting', 'SAVE_DRAFT', 'drafting'],
    ['drafting', 'SIGN', 'signed'],
    ['drafting', 'RETURN', 'returned'],
    ['returned', 'RESUBMIT', 'requested'],
    ['requested', 'EXPIRE', 'expired'],
    ['returned', 'EXPIRE', 'expired'],
    ['signed', 'VOID', 'voided'],
    ['signed', 'ACKNOWLEDGE', 'signed'],
  ] as const)('%s --%s--> %s', (from, type, to) => {
    expect(L.next(from, ready, { type })).toBe(to);
  });

  it.each([
    ['signed', 'EXPIRE'],
    ['signed', 'WITHDRAW'],
    ['expired', 'SIGN'],
    ['declined', 'RESUBMIT'],
    ['returned', 'SIGN'],
  ] as const)('rejects %s --%s', (from, type) => {
    expect(L.next(from, ready, { type })).toBeNull();
  });

  it('refuses to sign without complete ratings, a real narrative, or under a privacy hold', () => {
    expect(L.next('drafting', { ...ready, ratingsComplete: false }, { type: 'SIGN' })).toBeNull();
    expect(L.next('drafting', { ...ready, narrativeLength: 4 }, { type: 'SIGN' })).toBeNull();
    expect(L.next('drafting', { ...ready, privacyHold: true }, { type: 'SIGN' })).toBeNull();
  });

  it('lets the subject acknowledge a signed observation once', () => {
    const acknowledged = { ...ready, acknowledged: true };
    expect(L.next('signed', acknowledged, { type: 'ACKNOWLEDGE' })).toBeNull();
  });

  it('lists only the events allowed in a state', () => {
    const candidates = L.events.map((type) => ({ type }));
    expect(L.allowed('returned', ready, candidates)).toEqual(['RESUBMIT', 'WITHDRAW', 'EXPIRE']);
  });
});

describe('plan', () => {
  it('can be proposed with 1-3 focus skills even before activities are logged', () => {
    const facts = { focusSkillCount: 2, activityCount: 0, endorsed: false };
    expect(PlanLifecycle.next('draft', facts, { type: 'PROPOSE' })).toBe('proposed');
    expect(
      PlanLifecycle.next('draft', { ...facts, focusSkillCount: 4 }, { type: 'PROPOSE' }),
    ).toBeNull();
    expect(
      PlanLifecycle.next('draft', { ...facts, focusSkillCount: 0 }, { type: 'PROPOSE' }),
    ).toBeNull();
  });

  it('accepts one endorsement', () => {
    const facts = { focusSkillCount: 1, activityCount: 1, endorsed: false };
    expect(PlanLifecycle.next('active', facts, { type: 'ENDORSE' })).toBe('active');
    expect(
      PlanLifecycle.next('active', { ...facts, endorsed: true }, { type: 'ENDORSE' }),
    ).toBeNull();
  });
});

describe('engagement', () => {
  it('cannot be accepted when the coach no longer holds the coach grant', () => {
    expect(
      EngagementLifecycle.next('proposed', { coachGrantActive: false }, { type: 'ACCEPT' }),
    ).toBeNull();
    expect(
      EngagementLifecycle.next('proposed', { coachGrantActive: true }, { type: 'ACCEPT' }),
    ).toBe('active');
  });
});
