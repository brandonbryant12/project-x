import {
  ACTIVITY_ORIGINS,
  ACTIVITY_TASK_KINDS,
  CURRENT_PLAN_STATES,
  KPI_DIRECTIONS,
  KPI_METRIC_KINDS,
  OBSERVATION_MODES,
  PLAN_SKILL_ROLES,
  PLAN_TIERS,
  ActivityLifecycle,
  EvidenceLifecycle,
  INTERACTION_KINDS,
  LEVELS,
  PlanLifecycle,
  type ActivityId,
  type ActivityTemplateId,
  type AttributeId,
  type EvidenceId,
  type InteractionId,
  type JobFamilyId,
  type KpiCheckpointId,
  type PersonId,
  type PlanId,
  type PlanKpiId,
  type SkillId,
} from '@repo/domain';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { activityTemplate, attributeFk, skillFk } from './catalog.ts';
import {
  createdAt,
  inList,
  instant,
  isoDate,
  oneOf,
  oneOfOrNull,
  tenantIdColumn,
  updatedAt,
  versionColumn,
} from './columns.ts';
import { jobFamily, personFk } from './directory.ts';

export const PLAN_OUTCOMES = ['achieved', 'partly', 'carried_over', 'not_pursued'] as const;

/**
 * A multi-tier development plan (`point_in_time`, `tactical`, `strategic`).
 * A person may hold at most 1 active `strategic` plan (enforced by partial unique
 * index) alongside concurrent `tactical` (≤2) and `point_in_time` (≤3) plans.
 */
export const plan = pgTable(
  'plan',
  {
    id: text('id').$type<PlanId>().primaryKey(),
    tenantId: tenantIdColumn(),
    ownerId: text('owner_id').$type<PersonId>().notNull(),
    tier: text('tier').notNull().default('tactical'),
    title: text('title').notNull(),
    /** Why this matters to my practice (free text; zero client PII). */
    intent: text('intent').notNull().default(''),
    periodStart: isoDate('period_start').notNull(),
    periodEnd: isoDate('period_end').notNull(),
    status: text('status').notNull(),
    /** Next role / career goal targeted by a Strategic plan. */
    targetRole: text('target_role'),
    targetJobFamilyId: text('target_job_family_id').$type<JobFamilyId>(),
    /** Optional broader parent plan (e.g. a Tactical sprint supporting a Strategic plan). */
    parentPlanId: text('parent_plan_id').$type<PlanId>(),
    agreedById: text('agreed_by_id').$type<PersonId>(),
    agreedAt: instant('agreed_at'),
    endorsedById: text('endorsed_by_id').$type<PersonId>(),
    endorsedAt: instant('endorsed_at'),
    /** Closing review written when the plan completes. */
    closingSummary: text('closing_summary'),
    version: versionColumn(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('plan_tenant_id_key').on(t.tenantId, t.id),
    unique('plan_owner_key').on(t.tenantId, t.id, t.ownerId),
    personFk('plan_owner_fk', t.tenantId, t.ownerId),
    personFk('plan_agreed_by_fk', t.tenantId, t.agreedById),
    personFk('plan_endorsed_by_fk', t.tenantId, t.endorsedById),
    foreignKey({
      name: 'plan_target_job_family_fk',
      columns: [t.tenantId, t.targetJobFamilyId],
      foreignColumns: [jobFamily.tenantId, jobFamily.id],
    }),
    foreignKey({
      name: 'plan_parent_plan_fk',
      columns: [t.tenantId, t.parentPlanId],
      foreignColumns: [t.tenantId as AnyPgColumn, t.id as AnyPgColumn],
    }),
    oneOf('plan_tier_check', t.tier, PLAN_TIERS),
    oneOf('plan_status_check', t.status, PlanLifecycle.states),
    check('plan_period', sql`${t.periodEnd} > ${t.periodStart}`),
    check('plan_not_self_parent', sql`${t.parentPlanId} is null or ${t.parentPlanId} <> ${t.id}`),
    check('plan_agreed_pair', sql`(${t.agreedById} is null) = (${t.agreedAt} is null)`),
    check('plan_not_self_agreed', sql`${t.agreedById} is null or ${t.agreedById} <> ${t.ownerId}`),
    uniqueIndex('plan_one_current_strategic_per_owner')
      .on(t.tenantId, t.ownerId)
      .where(sql`${t.tier} = 'strategic' and ${inList(t.status, CURRENT_PLAN_STATES)}`),
    index('plan_owner_status_tier_idx').on(t.tenantId, t.ownerId, t.status, t.tier),
    index('plan_period_end_idx').on(t.status, t.periodEnd),
  ],
);

/** Focus skill of a plan, distinguishing `primary` vs `secondary` role and target level. */
export const planSkill = pgTable(
  'plan_skill',
  {
    tenantId: tenantIdColumn(),
    planId: text('plan_id').$type<PlanId>().notNull(),
    skillId: text('skill_id').$type<SkillId>().notNull(),
    role: text('role').notNull().default('primary'),
    targetLevel: integer('target_level').notNull(),
    targetDemonstrations: integer('target_demonstrations'),
    position: integer('position').notNull().default(0),
    /** Set in the closing review. */
    outcome: text('outcome'),
  },
  (t) => [
    primaryKey({ columns: [t.planId, t.skillId] }),
    foreignKey({
      name: 'plan_skill_plan_fk',
      columns: [t.tenantId, t.planId],
      foreignColumns: [plan.tenantId, plan.id],
    }),
    skillFk('plan_skill_skill_fk', t.tenantId, t.skillId),
    oneOf('plan_skill_role_check', t.role, PLAN_SKILL_ROLES),
    oneOf('plan_skill_target_level_check', t.targetLevel, LEVELS),
    oneOfOrNull('plan_skill_outcome_check', t.outcome, PLAN_OUTCOMES),
    check(
      'plan_skill_target_demos_check',
      sql`${t.targetDemonstrations} is null or ${t.targetDemonstrations} between 1 and 20`,
    ),
    check('plan_skill_position_check', sql`${t.position} between 0 and 7`),
    unique('plan_skill_position_key').on(t.planId, t.position),
    index('plan_skill_skill_idx').on(t.tenantId, t.skillId),
  ],
);

/** Attributes linked to a plan (mandatory for Strategic plans; optional/inferred for others). */
export const planAttribute = pgTable(
  'plan_attribute',
  {
    tenantId: tenantIdColumn(),
    planId: text('plan_id').$type<PlanId>().notNull(),
    attributeId: text('attribute_id').$type<AttributeId>().notNull(),
    targetReadiness: integer('target_readiness').notNull().default(80),
    position: integer('position').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.planId, t.attributeId] }),
    foreignKey({
      name: 'plan_attribute_plan_fk',
      columns: [t.tenantId, t.planId],
      foreignColumns: [plan.tenantId, plan.id],
    }),
    attributeFk('plan_attribute_attribute_fk', t.tenantId, t.attributeId),
    check('plan_attribute_readiness_check', sql`${t.targetReadiness} between 1 and 100`),
    check('plan_attribute_position_check', sql`${t.position} between 0 and 2`),
    index('plan_attribute_attribute_idx').on(t.tenantId, t.attributeId),
  ],
);

/**
 * Measurable practice KPI tracked on a Tactical or Strategic plan.
 * Tracks practice/business outcomes; NEVER writes skill credit (Rule 1).
 */
export const planKpi = pgTable(
  'plan_kpi',
  {
    id: text('id').$type<PlanKpiId>().primaryKey(),
    tenantId: tenantIdColumn(),
    planId: text('plan_id').$type<PlanId>().notNull(),
    ownerId: text('owner_id').$type<PersonId>().notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    metricKind: text('metric_kind').notNull(),
    unit: text('unit').notNull(),
    direction: text('direction').notNull().default('higher_is_better'),
    baselineValue: doublePrecision('baseline_value').notNull(),
    targetValue: doublePrecision('target_value').notNull(),
    currentValue: doublePrecision('current_value').notNull(),
    linkedSkillId: text('linked_skill_id').$type<SkillId>(),
    linkedAttributeId: text('linked_attribute_id').$type<AttributeId>(),
    position: integer('position').notNull().default(0),
    version: versionColumn(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('plan_kpi_tenant_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'plan_kpi_plan_owner_fk',
      columns: [t.tenantId, t.planId, t.ownerId],
      foreignColumns: [plan.tenantId, plan.id, plan.ownerId],
    }),
    skillFk('plan_kpi_skill_fk', t.tenantId, t.linkedSkillId),
    attributeFk('plan_kpi_attribute_fk', t.tenantId, t.linkedAttributeId),
    oneOf('plan_kpi_metric_kind_check', t.metricKind, KPI_METRIC_KINDS),
    oneOf('plan_kpi_direction_check', t.direction, KPI_DIRECTIONS),
    check('plan_kpi_position_check', sql`${t.position} between 0 and 9`),
    index('plan_kpi_plan_idx').on(t.tenantId, t.planId),
  ],
);

/**
 * Append-only KPI reading history for sparklines and auditability (enforced by
 * trigger in `*_integrity`). Notes are screened locally to keep client PII out.
 */
export const planKpiCheckpoint = pgTable(
  'plan_kpi_checkpoint',
  {
    id: text('id').$type<KpiCheckpointId>().primaryKey(),
    tenantId: tenantIdColumn(),
    kpiId: text('kpi_id').$type<PlanKpiId>().notNull(),
    recordedById: text('recorded_by_id').$type<PersonId>().notNull(),
    recordedOn: isoDate('recorded_on').notNull(),
    value: doublePrecision('value').notNull(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'plan_kpi_checkpoint_kpi_fk',
      columns: [t.tenantId, t.kpiId],
      foreignColumns: [planKpi.tenantId, planKpi.id],
    }),
    personFk('plan_kpi_checkpoint_recorded_by_fk', t.tenantId, t.recordedById),
    index('plan_kpi_checkpoint_kpi_date_idx').on(t.tenantId, t.kpiId, t.recordedOn),
  ],
);

/**
 * Planned real work or practice task. `plan_id` is null only for ad hoc work
 * not attached to a plan (an observer's "I saw this"). Checking a task done
 * never credits a skill — only signed observations credit skills.
 */
export const activity = pgTable(
  'activity',
  {
    id: text('id').$type<ActivityId>().primaryKey(),
    tenantId: tenantIdColumn(),
    planId: text('plan_id').$type<PlanId>(),
    ownerId: text('owner_id').$type<PersonId>().notNull(),
    templateId: text('template_id').$type<ActivityTemplateId>(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    taskKind: text('task_kind').notNull().default('observable_work'),
    position: integer('position').notNull().default(0),
    dueOn: isoDate('due_on'),
    origin: text('origin').notNull().default('planned'),
    /** Observation commitment made when planning (red-team: plans name their observers). */
    intendedObserverId: text('intended_observer_id').$type<PersonId>(),
    intendedMode: text('intended_mode'),
    status: text('status').notNull(),
    completedAt: instant('completed_at'),
    version: versionColumn(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('activity_tenant_id_key').on(t.tenantId, t.id),
    unique('activity_owner_key').on(t.tenantId, t.id, t.ownerId),
    // An activity in a plan belongs to the plan's owner.
    foreignKey({
      name: 'activity_plan_owner_fk',
      columns: [t.tenantId, t.planId, t.ownerId],
      foreignColumns: [plan.tenantId, plan.id, plan.ownerId],
    }),
    foreignKey({
      name: 'activity_template_fk',
      columns: [t.tenantId, t.templateId],
      foreignColumns: [activityTemplate.tenantId, activityTemplate.id],
    }),
    personFk('activity_owner_fk', t.tenantId, t.ownerId),
    personFk('activity_intended_observer_fk', t.tenantId, t.intendedObserverId),
    oneOf('activity_status_check', t.status, ActivityLifecycle.states),
    oneOf('activity_origin_check', t.origin, ACTIVITY_ORIGINS),
    oneOf('activity_task_kind_check', t.taskKind, ACTIVITY_TASK_KINDS),
    oneOfOrNull('activity_intended_mode_check', t.intendedMode, OBSERVATION_MODES),
    check('activity_plan_or_ad_hoc', sql`${t.planId} is not null or ${t.origin} = 'ad_hoc'`),
    check('activity_position_check', sql`${t.position} >= 0`),
    index('activity_plan_idx').on(t.tenantId, t.planId),
    index('activity_owner_idx').on(t.tenantId, t.ownerId),
  ],
);

export const activitySkill = pgTable(
  'activity_skill',
  {
    tenantId: tenantIdColumn(),
    activityId: text('activity_id').$type<ActivityId>().notNull(),
    skillId: text('skill_id').$type<SkillId>().notNull(),
    position: integer('position').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.activityId, t.skillId] }),
    foreignKey({
      name: 'activity_skill_activity_fk',
      columns: [t.tenantId, t.activityId],
      foreignColumns: [activity.tenantId, activity.id],
    }),
    skillFk('activity_skill_skill_fk', t.tenantId, t.skillId),
  ],
);

/** One dated occurrence of doing the work. Logging it never credits anything. */
export const interaction = pgTable(
  'interaction',
  {
    id: text('id').$type<InteractionId>().primaryKey(),
    tenantId: tenantIdColumn(),
    activityId: text('activity_id').$type<ActivityId>().notNull(),
    ownerId: text('owner_id').$type<PersonId>().notNull(),
    loggedById: text('logged_by_id').$type<PersonId>().notNull(),
    occurredOn: isoDate('occurred_on').notNull(),
    kind: text('kind').notNull(),
    /** Opaque CRM reference only — never a client name (ADR 0012). */
    clientRef: text('client_ref'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('interaction_tenant_id_key').on(t.tenantId, t.id),
    unique('interaction_owner_key').on(t.tenantId, t.id, t.ownerId),
    unique('interaction_date_key').on(t.tenantId, t.id, t.occurredOn),
    // The interaction belongs to the activity's owner.
    foreignKey({
      name: 'interaction_activity_owner_fk',
      columns: [t.tenantId, t.activityId, t.ownerId],
      foreignColumns: [activity.tenantId, activity.id, activity.ownerId],
    }),
    personFk('interaction_owner_fk', t.tenantId, t.ownerId),
    personFk('interaction_logged_by_fk', t.tenantId, t.loggedById),
    oneOf('interaction_kind_check', t.kind, INTERACTION_KINDS),
    check(
      'interaction_client_ref_shape',
      sql`${t.clientRef} is null or ${t.clientRef} ~ '^[A-Za-z0-9_-]{1,64}$'`,
    ),
    index('interaction_activity_idx').on(t.tenantId, t.activityId),
    index('interaction_owner_idx').on(t.tenantId, t.ownerId, t.occurredOn),
  ],
);

/** Screened text about an interaction (purgeable content). */
export const evidence = pgTable(
  'evidence',
  {
    id: text('id').$type<EvidenceId>().primaryKey(),
    tenantId: tenantIdColumn(),
    interactionId: text('interaction_id').$type<InteractionId>().notNull(),
    authorId: text('author_id').$type<PersonId>().notNull(),
    /** Content; null once purged. */
    body: text('body'),
    /** SHA-256 of the body; survives a purge so audit and AI records still resolve. */
    contentDigest: text('content_digest').notNull(),
    purgedAt: instant('purged_at'),
    status: text('status').notNull(),
    holdReason: text('hold_reason'),
    version: versionColumn(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('evidence_tenant_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'evidence_interaction_fk',
      columns: [t.tenantId, t.interactionId],
      foreignColumns: [interaction.tenantId, interaction.id],
    }),
    personFk('evidence_author_fk', t.tenantId, t.authorId),
    oneOf('evidence_status_check', t.status, EvidenceLifecycle.states),
    check('evidence_purge_shape', sql`(${t.body} is null) = (${t.purgedAt} is not null)`),
    index('evidence_interaction_idx').on(t.tenantId, t.interactionId),
    index('evidence_status_idx').on(t.tenantId, t.status),
  ],
);
