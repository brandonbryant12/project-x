# ADR 0025: Development plans come in three tiers, roll up into Attributes, and track KPIs that never mint credit

- Status: Accepted
- Date: 2026-11-28
- Builds on: [ADR 0007](./0007-credit-only-from-signed-observations.md)

## Context

Business feedback said the single "development plan with 1–3 focus skills"
did not match how people grow. Leaders described three distinct horizons:

1. **Point-in-Time** (1–3 weeks): a few targeted tasks to move one skill.
2. **Tactical** (4–6 weeks): one primary skill and a couple of secondary
   skills, measured by KPI lift as well as tasks and observations.
3. **Strategic** (3+ months): broader **Attributes** spanning several skills
   and KPIs, aimed at a next role or deep expertise.

These run concurrently: a strategic arc can hold a tactical plan, which can
hold a short sprint. Nothing is deployed yet, so the schema could change
without a data migration.

The rules that must survive are unchanged: credit only from a signed
observation (I2), no client PII (I7), structural tenancy (I9), and append-only
facts (I3).

## Decision

**A plan has a tier, `point_in_time`, `tactical` or `strategic`, whose shape
is fixed in one pure table (`PLAN_TIER_CONFIG` in
`packages/domain/src/plans.ts`) and checked on every create and update.
Plans group skills into firm-defined Attributes, carry KPIs with append-only
checkpoints, and may nest under a broader plan. Attribute readiness is
derived from signed credit; KPIs and tasks never write credit.**

- **Tier shape** (`validatePlanTierComposition`, I35): horizon in days,
  primary and secondary skill counts, linked attributes, KPI cap, and how many
  may be active at once (3 / 2 / 1). The database also refuses a second
  current strategic plan (`plan_one_current_strategic_per_owner`).
- **Attributes** (`attribute`, `attribute_skill`; reference data): a
  catalog-owned grouping of weighted skills with target roles and suggested
  KPIs. Readiness (0–100) is computed by `evaluateAttributeProgress` from net
  credit and badges, so it can never disagree with the ledger and needs no
  stored score.
- **KPIs** (`plan_kpi`, `plan_kpi_checkpoint`): owner-named measures with
  baseline, target and direction. Checkpoints are append-only (I36) and their
  notes pass `screenLocally`. The domain journal records only numbers and ids.
  A KPI never writes credit: business lift and skill evidence stay separate.
- **Tasks** (`activity`): gain `task_kind`, `position` and `completed_at`. The
  activity lifecycle now allows `planned → COMPLETE → done` and
  `done → REOPEN → underway | planned`, so `done` is no longer terminal. Ticking
  a task off is audited and still never credits a skill (I36).
- **Nesting**: `parent_plan_id` links a plan to a broader plan of the same
  owner.
- **Ad hoc work** is filed under the narrowest active plan that shares a skill
  (`resolveTargetPlanForSkills`), or the plan the person picked.

## Alternatives considered

- **Keep one plan and add a "type" label.** It loses concurrency (a sprint
  beside a long arc), which was the main ask.
- **Store attribute readiness as points.** That is a second source of truth
  beside the ledger, and it needs rewrites whenever rules change.
- **Let KPIs or completed tasks award credit.** That breaks I2 and makes
  self-reported numbers look like verified skill.

## Consequences

- Plans, Home and Team views now show several plans per person. The view
  loader is shared in `features/shared/plan-cards.ts`.
- `done` tasks can be reopened. Anything that treated `done` as final must
  check the lifecycle, not the state name.
- New free-text columns (KPI name, description, unit, checkpoint note, target
  role) are user-written and screened for client details like other notes.
- Tier limits are product guesses. If pilots keep hitting the caps or
  abandoning strategic plans, revisit `PLAN_TIER_CONFIG`; it is one table.
