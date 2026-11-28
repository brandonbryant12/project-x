import {
  ActivityId,
  ActivityLifecycle,
  ActivityOrigin,
  ActivityTaskKind,
  ActivityTemplateId,
  AttributeId,
  EvidenceLifecycle,
  InteractionId,
  InteractionKind,
  IsoDate,
  JobFamilyId,
  KpiCheckpointId,
  KpiDirection,
  KpiMetricKind,
  KpiStatus,
  Level,
  ObservationId,
  ObservationLifecycle,
  ObservationMode,
  ObserverBasis,
  PersonId,
  PlanId,
  PlanKpiId,
  PlanLifecycle,
  PlanSkillRole,
  PlanTier,
  SkillId,
} from '@repo/domain';
import { Schema } from 'effect';
import {
  AttributeProgressView,
  AttributeRef,
  CriterionView,
  Instant,
  PersonSummary,
  ProgressView,
  SkillRef,
} from './common.ts';

export const PlanEventType = Schema.Literals(PlanLifecycle.events);
export const ActivityEventType = Schema.Literals(ActivityLifecycle.events);

export const InteractionSummary = Schema.Struct({
  id: InteractionId,
  occurredOn: IsoDate,
  kind: InteractionKind,
  evidenceStatus: Schema.NullOr(EvidenceLifecycle.Status),
  observations: Schema.Array(
    Schema.Struct({
      id: ObservationId,
      status: ObservationLifecycle.Status,
      observer: PersonSummary,
    }),
  ),
  /** Owner may request an observation (no open or signed one from every eligible observer). */
  canRequestObservation: Schema.Boolean,
});
export type InteractionSummary = typeof InteractionSummary.Type;

export const ActivityView = Schema.Struct({
  id: ActivityId,
  title: Schema.String,
  description: Schema.String,
  taskKind: ActivityTaskKind,
  position: Schema.Number,
  status: ActivityLifecycle.Status,
  origin: ActivityOrigin,
  dueOn: Schema.NullOr(IsoDate),
  completedAt: Schema.NullOr(Instant),
  template: Schema.NullOr(Schema.Struct({ id: ActivityTemplateId, name: Schema.String })),
  targetSkills: Schema.Array(SkillRef),
  intendedObserver: Schema.NullOr(PersonSummary),
  intendedMode: Schema.NullOr(ObservationMode),
  interactions: Schema.Array(InteractionSummary),
  actions: Schema.Array(ActivityEventType),
});
export type ActivityView = typeof ActivityView.Type;

export const PlanKpiCheckpointView = Schema.Struct({
  id: KpiCheckpointId,
  recordedOn: IsoDate,
  value: Schema.Number,
  note: Schema.NullOr(Schema.String),
  recordedBy: PersonSummary,
  createdAt: Instant,
});
export type PlanKpiCheckpointView = typeof PlanKpiCheckpointView.Type;

export const PlanKpiSummary = Schema.Struct({
  id: PlanKpiId,
  name: Schema.String,
  unit: Schema.String,
  metricKind: KpiMetricKind,
  direction: KpiDirection,
  baselineValue: Schema.Number,
  targetValue: Schema.Number,
  currentValue: Schema.Number,
  delta: Schema.Number,
  progressPercent: Schema.Number,
  status: KpiStatus,
  /** Chronological series (baseline + checkpoints) ready for SVG sparklines. */
  sparklineValues: Schema.Array(Schema.Number),
  updatedAt: Instant,
});
export type PlanKpiSummary = typeof PlanKpiSummary.Type;

export const PlanKpiView = Schema.Struct({
  ...PlanKpiSummary.fields,
  description: Schema.String,
  linkedSkill: Schema.NullOr(SkillRef),
  linkedAttribute: Schema.NullOr(AttributeRef),
  checkpoints: Schema.Array(PlanKpiCheckpointView),
  canRecordCheckpoint: Schema.Boolean,
});
export type PlanKpiView = typeof PlanKpiView.Type;

export const PlanSkillView = Schema.Struct({
  skill: SkillRef,
  role: PlanSkillRole,
  targetLevel: Schema.Number,
  targetLevelName: Schema.String,
  targetDemonstrations: Schema.NullOr(Schema.Number),
  demonstrationsInPeriod: Schema.Number,
  outcome: Schema.NullOr(Schema.String),
  progress: ProgressView,
});
export type PlanSkillView = typeof PlanSkillView.Type;

export const PlanAttributeView = Schema.Struct({
  attribute: AttributeRef,
  targetReadiness: Schema.Number,
  progress: AttributeProgressView,
});
export type PlanAttributeView = typeof PlanAttributeView.Type;

export const RecentObservationItem = Schema.Struct({
  id: ObservationId,
  status: ObservationLifecycle.Status,
  occurredOn: IsoDate,
  signedAt: Schema.NullOr(Instant),
  activityTitle: Schema.String,
  kind: InteractionKind,
  observer: PersonSummary,
  mode: ObservationMode,
  ratings: Schema.Array(
    Schema.Struct({
      skill: SkillRef,
      level: Schema.NullOr(Schema.Number),
      levelName: Schema.NullOr(Schema.String),
      credit: Schema.Boolean,
    }),
  ),
  narrativeSaw: Schema.String,
  narrativeNext: Schema.String,
  narrativeVisible: Schema.Boolean,
  evidenceStatus: Schema.NullOr(EvidenceLifecycle.Status),
});
export type RecentObservationItem = typeof RecentObservationItem.Type;

export const PlanTryNextTime = Schema.Struct({
  sentence: Schema.String,
  observer: PersonSummary,
  signedAt: Instant,
  observationId: ObservationId,
});
export type PlanTryNextTime = typeof PlanTryNextTime.Type;

export const PlanCardSummary = Schema.Struct({
  id: PlanId,
  tier: PlanTier,
  title: Schema.String,
  intent: Schema.String,
  status: PlanLifecycle.Status,
  periodStart: IsoDate,
  periodEnd: IsoDate,
  daysRemaining: Schema.Number,
  timeElapsedPercent: Schema.Number,
  targetRole: Schema.NullOr(Schema.String),
  primarySkill: Schema.NullOr(SkillRef),
  secondarySkills: Schema.Array(SkillRef),
  skills: Schema.Array(
    Schema.Struct({
      skill: SkillRef,
      role: PlanSkillRole,
      targetLevel: Schema.Number,
      currentLevel: Schema.Number,
      nextCriterion: Schema.NullOr(CriterionView),
    }),
  ),
  attributes: Schema.Array(AttributeRef),
  taskDone: Schema.Number,
  taskTotal: Schema.Number,
  /** Top open/recent tasks for inline checklist preview on Home & Plans Hub. */
  nextTasks: Schema.Array(
    Schema.Struct({
      id: ActivityId,
      title: Schema.String,
      status: ActivityLifecycle.Status,
      dueOn: Schema.NullOr(IsoDate),
      taskKind: ActivityTaskKind,
    }),
  ),
  observationCountInPeriod: Schema.Number,
  kpis: Schema.Array(PlanKpiSummary),
  kpiSummary: Schema.Struct({
    total: Schema.Number,
    achieved: Schema.Number,
    onTrack: Schema.Number,
    atRisk: Schema.Number,
    headlineKpi: Schema.NullOr(PlanKpiSummary),
  }),
  agreedBy: Schema.NullOr(PersonSummary),
  endorsedBy: Schema.NullOr(PersonSummary),
  actions: Schema.Array(PlanEventType),
});
export type PlanCardSummary = typeof PlanCardSummary.Type;

export const PlanView = Schema.Struct({
  id: PlanId,
  tier: PlanTier,
  title: Schema.String,
  intent: Schema.String,
  status: PlanLifecycle.Status,
  periodStart: IsoDate,
  periodEnd: IsoDate,
  daysRemaining: Schema.Number,
  timeElapsedPercent: Schema.Number,
  targetRole: Schema.NullOr(Schema.String),
  targetJobFamily: Schema.NullOr(Schema.Struct({ id: JobFamilyId, name: Schema.String })),
  parentPlan: Schema.NullOr(Schema.Struct({ id: PlanId, title: Schema.String, tier: PlanTier })),
  childPlans: Schema.Array(
    Schema.Struct({
      id: PlanId,
      title: Schema.String,
      tier: PlanTier,
      status: PlanLifecycle.Status,
      periodEnd: IsoDate,
    }),
  ),
  owner: PersonSummary,
  coach: Schema.NullOr(PersonSummary),
  leader: Schema.NullOr(PersonSummary),
  attributes: Schema.Array(PlanAttributeView),
  skills: Schema.Array(PlanSkillView),
  kpis: Schema.Array(PlanKpiView),
  agreedBy: Schema.NullOr(PersonSummary),
  agreedAt: Schema.NullOr(Instant),
  endorsedBy: Schema.NullOr(PersonSummary),
  closingSummary: Schema.NullOr(Schema.String),
  /** The latest signed observation's "What next", when the viewer may read narratives (I13). */
  tryNextTime: Schema.NullOr(PlanTryNextTime),
  activities: Schema.Array(ActivityView),
  taskSummary: Schema.Struct({
    done: Schema.Number,
    underway: Schema.Number,
    planned: Schema.Number,
    total: Schema.Number,
  }),
  linkedObservations: Schema.Array(RecentObservationItem),
  heldInteractions: Schema.Array(
    Schema.Struct({
      interactionId: InteractionId,
      activityTitle: Schema.String,
      occurredOn: IsoDate,
      holdReason: Schema.NullOr(Schema.String),
    }),
  ),
  actions: Schema.Array(PlanEventType),
});
export type PlanView = typeof PlanView.Type;

export const DevelopmentView = Schema.Struct({
  person: PersonSummary,
  activePlans: Schema.Array(PlanCardSummary),
  pastPlans: Schema.Array(
    Schema.Struct({
      id: PlanId,
      tier: PlanTier,
      title: Schema.String,
      status: PlanLifecycle.Status,
      periodStart: IsoDate,
      periodEnd: IsoDate,
      targetRole: Schema.NullOr(Schema.String),
    }),
  ),
  /** All firm Attributes with this person's derived readiness standing. */
  attributes: Schema.Array(AttributeProgressView),
  /** Progress for skills with active focus or verified credit. */
  skillProgress: Schema.Array(ProgressView),
  /** Recent signed and open observations, newest first, for a clean coaching timeline. */
  recentObservations: Schema.Array(RecentObservationItem),
  summary: Schema.Struct({
    activeByTier: Schema.Struct({
      point_in_time: Schema.Number,
      tactical: Schema.Number,
      strategic: Schema.Number,
    }),
    totalKpis: Schema.Number,
    kpisOnTrackOrAchieved: Schema.Number,
    tasksDone: Schema.Number,
    tasksTotal: Schema.Number,
  }),
});
export type DevelopmentView = typeof DevelopmentView.Type;

const Title = Schema.String.pipe(Schema.check(Schema.isMinLength(1), Schema.isMaxLength(120)));
const SkillIds = (max: number) =>
  Schema.Array(SkillId).pipe(Schema.check(Schema.isMinLength(1), Schema.isMaxLength(max)));

export const PlanSkillInput = Schema.Struct({
  skillId: SkillId,
  role: PlanSkillRole,
  targetLevel: Level,
  targetDemonstrations: Schema.optional(
    Schema.NullOr(
      Schema.Number.pipe(
        Schema.check(
          Schema.isInt(),
          Schema.isGreaterThanOrEqualTo(1),
          Schema.isLessThanOrEqualTo(20),
        ),
      ),
    ),
  ),
});
export type PlanSkillInput = typeof PlanSkillInput.Type;

export const CreatePlanKpiInput = Schema.Struct({
  name: Schema.String.pipe(Schema.check(Schema.isMinLength(2), Schema.isMaxLength(120))),
  description: Schema.optional(Schema.String.pipe(Schema.check(Schema.isMaxLength(400)))),
  metricKind: KpiMetricKind,
  unit: Schema.String.pipe(Schema.check(Schema.isMinLength(1), Schema.isMaxLength(32))),
  direction: KpiDirection,
  baselineValue: Schema.Number,
  targetValue: Schema.Number,
  linkedSkillId: Schema.optional(Schema.NullOr(SkillId)),
  linkedAttributeId: Schema.optional(Schema.NullOr(AttributeId)),
});
export type CreatePlanKpiInput = typeof CreatePlanKpiInput.Type;

export const UpdatePlanKpiInput = Schema.Struct({
  name: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMinLength(2), Schema.isMaxLength(120))),
  ),
  description: Schema.optional(Schema.String.pipe(Schema.check(Schema.isMaxLength(400)))),
  unit: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMinLength(1), Schema.isMaxLength(32))),
  ),
  direction: Schema.optional(KpiDirection),
  baselineValue: Schema.optional(Schema.Number),
  targetValue: Schema.optional(Schema.Number),
  linkedSkillId: Schema.optional(Schema.NullOr(SkillId)),
  linkedAttributeId: Schema.optional(Schema.NullOr(AttributeId)),
});
export type UpdatePlanKpiInput = typeof UpdatePlanKpiInput.Type;

export const RecordKpiCheckpointInput = Schema.Struct({
  recordedOn: IsoDate,
  value: Schema.Number,
  note: Schema.optional(Schema.NullOr(Schema.String.pipe(Schema.check(Schema.isMaxLength(400))))),
});
export type RecordKpiCheckpointInput = typeof RecordKpiCheckpointInput.Type;

export const AddActivityInput = Schema.Struct({
  templateId: Schema.NullOr(ActivityTemplateId),
  title: Title,
  description: Schema.String.pipe(Schema.check(Schema.isMaxLength(600))),
  taskKind: Schema.optional(ActivityTaskKind),
  targetSkillIds: SkillIds(3),
  dueOn: Schema.NullOr(IsoDate),
  /** The observation commitment: who will see this, and how. */
  intendedObserverId: Schema.NullOr(PersonId),
  intendedMode: Schema.NullOr(ObservationMode),
});
export type AddActivityInput = typeof AddActivityInput.Type;

export const UpdateActivityInput = Schema.Struct({
  title: Schema.optional(Title),
  description: Schema.optional(Schema.String.pipe(Schema.check(Schema.isMaxLength(600)))),
  taskKind: Schema.optional(ActivityTaskKind),
  dueOn: Schema.optional(Schema.NullOr(IsoDate)),
  targetSkillIds: Schema.optional(SkillIds(3)),
  intendedObserverId: Schema.optional(Schema.NullOr(PersonId)),
  intendedMode: Schema.optional(Schema.NullOr(ObservationMode)),
});
export type UpdateActivityInput = typeof UpdateActivityInput.Type;

export const CreatePlanInput = Schema.Struct({
  tier: PlanTier,
  title: Title,
  intent: Schema.String.pipe(Schema.check(Schema.isMaxLength(600))),
  periodStart: IsoDate,
  periodEnd: IsoDate,
  targetRole: Schema.optional(
    Schema.NullOr(Schema.String.pipe(Schema.check(Schema.isMaxLength(120)))),
  ),
  targetJobFamilyId: Schema.optional(Schema.NullOr(JobFamilyId)),
  parentPlanId: Schema.optional(Schema.NullOr(PlanId)),
  attributeIds: Schema.optional(
    Schema.Array(AttributeId).pipe(Schema.check(Schema.isMaxLength(2))),
  ),
  skills: Schema.Array(PlanSkillInput).pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(6)),
  ),
  initialActivities: Schema.optional(
    Schema.Array(AddActivityInput).pipe(Schema.check(Schema.isMaxLength(12))),
  ),
  initialKpis: Schema.optional(
    Schema.Array(CreatePlanKpiInput).pipe(Schema.check(Schema.isMaxLength(6))),
  ),
  /** Defaults to true (instant-active); pass false to start in draft for formal agreement. */
  startActive: Schema.optional(Schema.Boolean),
});
export type CreatePlanInput = typeof CreatePlanInput.Type;

export const UpdatePlanInput = Schema.Struct({
  title: Schema.optional(Title),
  intent: Schema.optional(Schema.String.pipe(Schema.check(Schema.isMaxLength(600)))),
  targetRole: Schema.optional(
    Schema.NullOr(Schema.String.pipe(Schema.check(Schema.isMaxLength(120)))),
  ),
  targetJobFamilyId: Schema.optional(Schema.NullOr(JobFamilyId)),
  attributeIds: Schema.optional(
    Schema.Array(AttributeId).pipe(Schema.check(Schema.isMaxLength(2))),
  ),
  skills: Schema.optional(
    Schema.Array(PlanSkillInput).pipe(Schema.check(Schema.isMinLength(1), Schema.isMaxLength(6))),
  ),
  periodEnd: Schema.optional(IsoDate),
  closingSummary: Schema.optional(Schema.String.pipe(Schema.check(Schema.isMaxLength(2000)))),
});
export type UpdatePlanInput = typeof UpdatePlanInput.Type;

/** Self-report is fine for the *event*; it never credits (domain-model.md). */
export const LogInteractionInput = Schema.Struct({
  planId: Schema.optional(Schema.NullOr(PlanId)),
  activityId: Schema.NullOr(ActivityId),
  /** Required when `activityId` is null: creates an ad hoc activity. */
  adHocTitle: Schema.NullOr(Schema.String),
  adHocSkillIds: Schema.Array(SkillId),
  occurredOn: IsoDate,
  kind: InteractionKind,
  clientRef: Schema.NullOr(Schema.String.pipe(Schema.check(Schema.isMaxLength(64)))),
  reflection: Schema.String.pipe(Schema.check(Schema.isMaxLength(4000))),
});
export type LogInteractionInput = typeof LogInteractionInput.Type;

export const InteractionView = Schema.Struct({
  id: InteractionId,
  activityId: ActivityId,
  activityTitle: Schema.String,
  occurredOn: IsoDate,
  kind: InteractionKind,
  clientRef: Schema.NullOr(Schema.String),
  owner: PersonSummary,
  evidence: Schema.NullOr(
    Schema.Struct({
      status: EvidenceLifecycle.Status,
      body: Schema.NullOr(Schema.String),
      holdReason: Schema.NullOr(Schema.String),
    }),
  ),
  eligibleObservers: Schema.Array(
    Schema.Struct({
      person: PersonSummary,
      basis: ObserverBasis,
      /** e.g. "Would count as your second observer". */
      hint: Schema.NullOr(Schema.String),
      alreadyAsked: Schema.Boolean,
    }),
  ),
});
export type InteractionView = typeof InteractionView.Type;
