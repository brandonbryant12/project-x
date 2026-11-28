import type { Actor, CoachingView, EngagementView, SupportRow } from '@repo/api';
import {
  EngagementLifecycle,
  coacheesOf,
  directReportsOf,
  hasCoachGrantOn,
  type EngagementEventType,
  type EngagementStatus,
  type IsoDate,
  type PersonId,
  type RelationshipFacts,
} from '@repo/domain';
import { Db, schema } from '@repo/db';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { Effect } from 'effect';
import { addDaysIso, today } from '../../platform/time.ts';
import { buildPlanCardSummaries } from '../shared/plan-cards.ts';
import { loadPeople, personFrom } from '../shared/people.ts';
import { activePlansForMany, planAgreers } from '../shared/plans.ts';
import { loadRelationshipFacts } from '../shared/relationships.ts';

const RECENT_DAYS = 42;

/**
 * Coverage rows for people the viewer supports across all active plan tiers.
 * Coverage and momentum only — never totals, ranks or sortable progress.
 */
export const supportRows = Effect.fn('support.rows')(function* (
  actor: Actor,
  personIds: ReadonlyArray<PersonId>,
  facts: RelationshipFacts,
  on: IsoDate,
) {
  if (personIds.length === 0) return [] as Array<SupportRow>;
  const db = yield* Db;
  const [plansByOwner, waiting, credits] = yield* Effect.all([
    activePlansForMany(actor.tenantId, personIds),
    db
      .select({ subjectId: schema.observation.subjectId })
      .from(schema.observation)
      .where(
        and(
          eq(schema.observation.observerId, actor.personId),
          inArray(schema.observation.subjectId, [...personIds]),
          inArray(schema.observation.status, ['requested', 'drafting']),
        ),
      ),
    db
      .select()
      .from(schema.creditEntry)
      .where(inArray(schema.creditEntry.personId, [...personIds]))
      .orderBy(desc(schema.creditEntry.demonstratedOn)),
  ]);

  const allPlans = [...plansByOwner.values()].flat();
  const [planCards, people] = yield* Effect.all([
    buildPlanCardSummaries(actor, allPlans),
    loadPeople(actor.tenantId, [...personIds, ...credits.map((c) => c.observerId)]),
  ]);
  const cardById = new Map(planCards.map((c) => [c.id, c]));
  const recentFrom = addDaysIso(on, -RECENT_DAYS);

  return personIds
    .map((personId): SupportRow => {
      const ownerPlans = plansByOwner.get(personId) ?? [];
      const cards = ownerPlans.flatMap((p) => {
        const card = cardById.get(p.id);
        return card ? [card] : [];
      });
      const theirs = credits.filter((c) => c.personId === personId);
      const canAgreeForPerson = planAgreers(facts, personId, on).includes(actor.personId);
      const agreeWaiting = canAgreeForPerson
        ? ownerPlans.filter((p) => p.status === 'proposed').length
        : 0;

      // Deduplicate focus skills across all active plans for coverage dots.
      const seenSkills = new Set<string>();
      const uniqueSkills = cards.flatMap((c) =>
        c.skills.flatMap((s) => {
          if (seenSkills.has(s.skill.id)) return [];
          seenSkills.add(s.skill.id);
          return [s.skill];
        }),
      );

      return {
        person: personFrom(people, personId),
        activePlans: cards,
        waitingOnYou: waiting.filter((w) => w.subjectId === personId).length + agreeWaiting,
        lastObservedOn: theirs[0]?.demonstratedOn ?? null,
        coverage: uniqueSkills.map((skill) => {
          const last = theirs.find((c) => c.skillId === skill.id);
          return {
            skill,
            observedRecently: last !== undefined && last.demonstratedOn >= recentFrom,
            lastObservedOn: last?.demonstratedOn ?? null,
            lastObserver: last ? personFrom(people, last.observerId).displayName : null,
          };
        }),
      };
    })
    .toSorted((a, b) => a.person.displayName.localeCompare(b.person.displayName));
});

export const buildTeam = Effect.fn('support.team')(function* (actor: Actor) {
  const facts = yield* loadRelationshipFacts(actor.tenantId);
  const on = yield* today;
  const rows = yield* supportRows(actor, directReportsOf(facts, actor.personId, on), facts, on);
  const recentFrom = addDaysIso(on, -RECENT_DAYS);
  return {
    rows,
    waitingOnYou: rows.reduce((n, r) => n + r.waitingOnYou, 0),
    unobservedCount: rows.filter((r) => r.lastObservedOn === null || r.lastObservedOn < recentFrom)
      .length,
  };
});

/** Who may send each engagement event (policy). The lifecycle decides which apply now. */
export const engagementPolicy = (
  actor: Actor,
  row: typeof schema.engagement.$inferSelect,
): Record<EngagementEventType, boolean> => {
  const isParty = row.coachId === actor.personId || row.coacheeId === actor.personId;
  const isProposer = row.proposedById === actor.personId;
  return {
    ACCEPT: isParty && !isProposer,
    DECLINE: isParty && !isProposer,
    WITHDRAW: isProposer,
    PAUSE: isParty,
    RESUME: isParty,
    END: isParty,
    EXPIRE: false,
  };
};

export const engagementActions = (
  actor: Actor,
  row: typeof schema.engagement.$inferSelect,
  coachGrantActive: boolean,
): ReadonlyArray<EngagementEventType> => {
  const permitted = engagementPolicy(actor, row);
  return EngagementLifecycle.allowed(
    row.status as EngagementStatus,
    { coachGrantActive },
    EngagementLifecycle.events.filter((e) => permitted[e]).map((type) => ({ type })),
  );
};

export const buildEngagementViews = Effect.fn('support.engagements')(function* (
  actor: Actor,
  rows: ReadonlyArray<typeof schema.engagement.$inferSelect>,
) {
  const facts = yield* loadRelationshipFacts(actor.tenantId);
  const on = yield* today;
  const people = yield* loadPeople(
    actor.tenantId,
    rows.flatMap((r) => [r.coachId, r.coacheeId, r.proposedById]),
  );
  const coacheeRows = yield* supportRows(
    actor,
    rows
      .filter((r) => r.coachId === actor.personId && r.status !== 'proposed')
      .map((r) => r.coacheeId),
    facts,
    on,
  );
  return rows.map((r): EngagementView => ({
    id: r.id,
    status: r.status as EngagementStatus,
    coach: personFrom(people, r.coachId),
    coachee: personFrom(people, r.coacheeId),
    proposedBy: personFrom(people, r.proposedById),
    note: r.note,
    acceptedOn: r.acceptedOn,
    expiresAt: r.expiresAt?.toISOString() ?? null,
    actions: engagementActions(actor, r, hasCoachGrantOn(facts, r.coachId, on)),
    row: coacheeRows.find((row) => row.person.id === r.coacheeId) ?? null,
  }));
});

export const buildCoaching = Effect.fn('support.coaching')(function* (actor: Actor) {
  const db = yield* Db;
  const rows = yield* db
    .select()
    .from(schema.engagement)
    .where(
      and(
        eq(schema.engagement.tenantId, actor.tenantId),
        or(
          eq(schema.engagement.coachId, actor.personId),
          eq(schema.engagement.coacheeId, actor.personId),
        ),
        inArray(schema.engagement.status, ['proposed', 'active', 'paused']),
      ),
    );
  const views = yield* buildEngagementViews(actor, rows);
  const facts = yield* loadRelationshipFacts(actor.tenantId);
  return {
    asCoach: views.filter((v) => v.coach.id === actor.personId),
    asCoachee: views.filter((v) => v.coachee.id === actor.personId),
    isCoach:
      hasCoachGrantOn(facts, actor.personId, yield* today) ||
      coacheesOf(facts, actor.personId, yield* today).length > 0,
  } satisfies CoachingView;
});
