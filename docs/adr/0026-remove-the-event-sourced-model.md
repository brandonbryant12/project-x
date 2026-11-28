# ADR 0026: Remove the event-sourced model; rules live in use cases, lifecycles and pure policy

- Status: Accepted
- Date: 2026-11-28
- Supersedes: ADR 0023 (deleted with this decision)

## Context

ADR 0023 added an `@alchemy.run/domain` model (`CoachingModel`: aggregates,
commands, views, projections) and a `domain_event` journal. A review for the
POC found that:

- The server never ran the model's command handlers. Use cases enforced the
  rules directly with XState lifecycles and pure policy functions, so every
  rule existed twice and had to change twice (the plan tiers did, in ADR 0025).
- Nothing read `domain_event`. It duplicated `audit_event`, which already
  records every transition with actor, states and policy version.
- Re-scoring under new rules never needed the journal: badges are computed
  from `credit_entry` against each tenant's current criteria.

## Decision

**Remove the model, the `domain_event` journal and the formal-verification
suite. Rules live in the use cases, the XState lifecycles and pure policy
functions in `packages/domain`; `credit_entry` and `audit_event` stay the
append-only record.**

- Deleted: `packages/domain/src/model`, `packages/domain/src/verification`,
  the domain-model diagram generator, `features/shared/domain-journal.ts`,
  the `domain_event` table and its metric, and the `@alchemy.run/domain`
  dependency. Invariants I33 and I34 are retired.
- Tenant policy bounds moved from the `TenantPolicy` aggregate to the pure
  `checkTenantPolicy` in `scoring/badges.ts`. The tenant-admin check moved
  into the `updateTenantPolicy` use case.
- The lifecycle reachability and dead-end check moved from `formal.test.ts`
  into `lifecycles.test.ts` (I12).

## Alternatives considered

- **Make the model the real write path** (commands decide, state is rebuilt
  from events). Full event sourcing brings projections, event versioning and
  replay tooling. A POC doesn't need any of them, and the ledger already gives
  the history that matters.
- **Keep the journal only.** It would still be a second audit trail that
  nothing reads.

## Consequences

- One place to change a rule. Fewer dependencies, and one fewer table.
- No event stream for downstream systems. If an integration needs one, add an
  outbox for those specific events rather than journaling everything.
- If the firm later needs "what did we know when" beyond `audit_event` and the
  ledger, revisit this.

## Also removed for the POC (same day)

- **The compliance-review path.** The `compliance_reviewer` grant and the
  `REQUEST_REVIEW` → `under_review` → `UPHOLD` states are gone. A subject
  acknowledges a signed observation; a tenant admin voids one (never about
  their own work), which still reverses credit and revokes any badge it held
  up. Tenant admins also resolve escalated evidence. Out-of-relationship
  narrative reads are gone, so narratives follow I13 for everyone.
- **Retention classes and compliance paperwork** (`retention.ts`, I22, the
  controls matrix, the AI system card, runbooks). Restore them before
  production; the product rules (credit only from signing, no client PII,
  tenancy, `audit_event`) are unchanged.
