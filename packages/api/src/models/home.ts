import { EngagementId, EngagementLifecycle, IsoDate, PlanId, PlanTier } from '@repo/domain';
import { Schema } from 'effect';
import { AttributeProgressView, Instant, PersonSummary, ProgressView, SkillRef } from './common.ts';
import { PlanCardSummary, PlanKpiSummary, PlanTryNextTime } from './development.ts';
import { EligibleObserverSummary } from './observations.ts';

export const QueueItem = Schema.Struct({
  kind: Schema.Literals([
    'sign_observation',
    'continue_draft',
    'revise_returned',
    'agree_plan',
    'accept_engagement',
    'request_observation',
    'held_evidence',
    'kpi_checkin_due',
  ]),
  id: Schema.String,
  title: Schema.String,
  detail: Schema.NullOr(Schema.String),
  person: Schema.NullOr(PersonSummary),
  relation: Schema.String,
  dueAt: Schema.NullOr(Instant),
  href: Schema.String,
  actionLabel: Schema.String,
});
export type QueueItem = typeof QueueItem.Type;

export const FeedItem = Schema.Struct({
  kind: Schema.Literals([
    'signed_about_you',
    'badge_earned',
    'badge_earned_by_supported',
    /** Closes the loop for the observer: "Maya read this". */
    'read_by_subject',
  ]),
  at: Instant,
  person: PersonSummary,
  observer: Schema.NullOr(PersonSummary),
  skill: SkillRef,
  level: Schema.Number,
  levelName: Schema.String,
  quote: Schema.NullOr(Schema.String),
  href: Schema.String,
});
export type FeedItem = typeof FeedItem.Type;

/** One person worth observing, and why. Never a ranking, never someone already waiting. */
export const ObserveSuggestion = Schema.Struct({
  person: PersonSummary,
  reason: Schema.Literals(['planned_this_week', 'longest_unobserved', 'second_observer']),
  sentence: Schema.String,
  href: Schema.String,
});

export const HomeKpiHighlight = Schema.Struct({
  ...PlanKpiSummary.fields,
  planId: PlanId,
  planTitle: Schema.String,
  planTier: PlanTier,
});
export type HomeKpiHighlight = typeof HomeKpiHighlight.Type;

/** Home Command Center: waiting on you, active plans across all 3 tiers, KPI momentum, and recently. */
export const HomeView = Schema.Struct({
  firstName: Schema.String,
  needsYou: Schema.Array(QueueItem),
  needsYouTotal: Schema.Number,
  nextStep: Schema.NullOr(Schema.Struct({ skill: SkillRef, sentence: Schema.String })),
  tryNextTime: Schema.NullOr(PlanTryNextTime),
  recently: Schema.Array(FeedItem),
  activePlans: Schema.Array(PlanCardSummary),
  kpiHighlights: Schema.Array(HomeKpiHighlight),
  almostUnlockedSkills: Schema.Array(ProgressView),
  attributes: Schema.Array(AttributeProgressView),
  coaches: Schema.Array(PersonSummary),
  leader: Schema.NullOr(PersonSummary),
  /** Observers: people worth observing this week, at most three. Part of "Waiting on you". */
  toObserve: Schema.Array(ObserveSuggestion),
  /** Focus skill progress across active plans. */
  progress: Schema.Array(ProgressView),
  /** People who can observe the current user today (for 1-click feedback requests). */
  eligibleObservers: Schema.Array(EligibleObserverSummary),
  /** Program owners: the adoption view's first two numbers (ADR 0021). Null for everyone else. */
  programHealth: Schema.NullOr(
    Schema.Struct({
      withPlan: Schema.Number,
      /** Null under the minimum cell size. */
      observedRecently: Schema.NullOr(Schema.Number),
      minimumCell: Schema.Number,
    }),
  ),
});
export type HomeView = typeof HomeView.Type;

export const CoverageDot = Schema.Struct({
  skill: SkillRef,
  observedRecently: Schema.Boolean,
  lastObservedOn: Schema.NullOr(IsoDate),
  lastObserver: Schema.NullOr(Schema.String),
});

export const SupportRow = Schema.Struct({
  person: PersonSummary,
  activePlans: Schema.Array(PlanCardSummary),
  waitingOnYou: Schema.Number,
  lastObservedOn: Schema.NullOr(IsoDate),
  coverage: Schema.Array(CoverageDot),
});
export type SupportRow = typeof SupportRow.Type;

export const TeamView = Schema.Struct({
  rows: Schema.Array(SupportRow),
  waitingOnYou: Schema.Number,
  unobservedCount: Schema.Number,
});
export type TeamView = typeof TeamView.Type;

export const EngagementEventType = Schema.Literals(EngagementLifecycle.events);

export const EngagementView = Schema.Struct({
  id: EngagementId,
  status: EngagementLifecycle.Status,
  coach: PersonSummary,
  coachee: PersonSummary,
  proposedBy: PersonSummary,
  note: Schema.NullOr(Schema.String),
  acceptedOn: Schema.NullOr(IsoDate),
  expiresAt: Schema.NullOr(Instant),
  actions: Schema.Array(EngagementEventType),
  row: Schema.NullOr(SupportRow),
});
export type EngagementView = typeof EngagementView.Type;

export const CoachingView = Schema.Struct({
  asCoach: Schema.Array(EngagementView),
  asCoachee: Schema.Array(EngagementView),
  isCoach: Schema.Boolean,
});
export type CoachingView = typeof CoachingView.Type;
