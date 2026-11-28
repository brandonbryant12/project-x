# Product overview

**A development program where skills grow through real work, and only what
someone actually saw counts.**

The firm names the skills that matter, such as client discovery, behavioral
coaching and trust. Advisors, coaches and leaders develop them in the course
of the job: client meetings, book reviews, team conversations. Credit is given
only when an eligible observer who saw the work signs an observation: the
person's coach or direct leader. Recognition is earned, specific and
explainable.

## Why

The firm's current coaching tool (Salesforce Sales Programs and custom
coaching objects) counts logged CRM activity, depends on the coachee asking
for feedback, and has no real model of skills. People stop using it once the
mandate fades.

| Today                               | Here                                                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Progress counts logged CRM activity | Progress counts **observed** behavior, rated against a skill's levels                                |
| The rep chooses who reviews them    | **Eligible observers only**: your coach or your direct leader, as of the date of the work            |
| No real skill model                 | A **governed skill catalog** with levels and observable indicators, versioned                        |
| More data entry                     | Log in 30 seconds; an observer signs in under a minute on a phone                                    |
| Opaque or gameable                  | Every badge shows **how it was earned**: who saw what, when, and why it counted                      |
| AI add-ons that score people        | AI **only assists**. It flags privacy risks and helps observers be specific. It never grants credit. |

## Who it serves

```mermaid
flowchart TB
  leader(("Leader<br/>runs a team"))
  coach(("Coach<br/>develops anyone"))
  coachee(("Coachee<br/>anyone developing"))
  leader -- "reporting line<br/>(observes, endorses plans)" --> coachee
  coach -- "coaching engagement<br/>(observes, agrees plans)" --> coachee
  leader -. "coaches report to leaders" .-> coach
  coach -. "may coach leaders too" .-> leader
```

- **Everyone can be developing.** A leader can have a coach and a plan of
  their own. These are relationships, not job titles.
- **Coaching is a mesh, not a hierarchy.** Any coach can coach anyone, and
  coaching carries no reporting authority.
- **Supporting roles:** _tenant admins_ release privacy holds, resolve
  escalations, void observations and see the audit trail; _program owners_ see adoption in aggregate, never per person.
  The skill catalog is seeded.

## The core loop

```mermaid
flowchart LR
  plan["1 · Focus skills<br/>Pick 1–3 skills with target levels<br/>active right away"]
  work["2 · Ask for feedback<br/>pick your coach or leader +<br/>a quick note in one step"]
  observe["3 · Give feedback<br/>coach or leader who saw it:<br/>level + one specific comment"]
  sign["4 · Published<br/>feedback shared & progress updates"]
  badge["5 · Skill badge<br/>2 observations · first-hand<br/>(configurable per firm)"]
  plan --> work --> observe --> sign --> badge
  sign -. "try next time" .-> work
```

```mermaid
sequenceDiagram
  actor A as Advisor
  actor C as Coach
  participant App
  A->>App: Ask for feedback ("Discovery call" + optional note)
  App->>App: automated privacy check (blocks client names/accounts)
  App-->>C: Email + "Action needed": "Feedback for Maya"
  C->>App: Level "Doing independently" + what went well + try next time
  C->>App: Publish feedback
  App-->>A: Coaching note visible on Home & My skills · progress updates
  App-->>A: Badge earned · how it was earned: 2 observations · first-hand
```

Other journeys:

- **"Give feedback"**: an observer records and publishes feedback directly after
  watching good work, in one screen.
- **Configurable rigor**: POC defaults start plans active immediately and award
  badges after 2 first-hand observations. Tenants can switch to the strict
  enterprise preset (3 demonstrations, 2 observers, 4+ weeks) in tenant settings
  without changing code.
- **My team**: a leader sees coverage (who has been observed recently) and
  what is waiting on them, with one-click Give feedback. Never rankings.
- **Privacy hold**: a note with client details is flagged locally and held until
  revised. A complaint or a specific recommendation goes to compliance.
- **Contest**: a coachee can acknowledge a published observation or ask for a review.

## How growth is planned

A person can run several development plans at once, each at a different
horizon. The tier fixes the plan's shape (`PLAN_TIER_CONFIG` in
`packages/domain/src/plans.ts`, [ADR 0025](../adr/0025-three-tier-plans-attributes-and-kpis.md)):

| Tier              | Horizon   | Shape                                                             | Measured by                           |
| ----------------- | --------- | ----------------------------------------------------------------- | ------------------------------------- |
| **Point-in-Time** | 1–3 weeks | One targeted skill and a few tasks                                | Tasks done and observations           |
| **Tactical**      | 4–6 weeks | One primary skill and up to two secondary skills                  | KPI lift, plus tasks and observations |
| **Strategic**     | 3+ months | One or two **Attributes** (groups of skills) aimed at a next role | Attribute readiness and several KPIs  |

- **Attributes** group skills into broader capabilities, such as _Client
  Advisory Mastery_. Readiness is computed from signed credit, never entered.
- **KPIs** track business results (baseline, target, dated check-ins). They
  show whether the practice is paying off; they never earn skill credit.
- Ticking off a task never earns credit either. Only a signed observation does.

The tier limits (horizon, skill counts, how many may run at once) are
first-draft product guesses, set in one table so an SME can change them.

## Principles

1. **Observed evidence is the only currency.** No self-reported completion,
   no credit for logging, no points, no AI-granted credit.
2. **Make the observer fast.** A level plus one specific comment is enough;
   indicators are optional.
3. **Specific beats generic.** Narratives are nudged toward "the behavior I
   saw, its effect, the next step", and recognition quotes them back.
4. **Many observations from many observers.** No single friendly signature
   earns a badge.
5. **Personal trajectory, not rank.** No leaderboards, streaks or rewards.
   Team views show coverage, never totals. Nothing is tied to pay.
6. **Roles are relationships.** One app adapts to the relationships a person
   has.
7. **Explicit lifecycles.** Every stateful thing is a tested state machine,
   and nothing waits forever: requests expire.
8. **AI may hold or advise, never clear.** Humans decide, and their decisions
   are recorded.
9. **Privacy by design.** No client names or account details, only opaque
   client references. Everything is audited and explainable.
10. **Private where it should be.** The catalog and earned badges are visible
    tenant-wide. Progress is visible to the person, their coaches and their
    leader chain. Narratives are narrower: the person, the observer, their
    coaches and their direct leader.

## How we will know it works

The program owner's adoption view
([ADR 0021](../adr/0021-program-owner-and-adoption-view.md)) shows four
numbers, aggregates only, with any figure from fewer than five people hidden:

- people with an active plan;
- of those, how many were observed for work in the last 42 days (coverage);
- **median days from logging work to a signed observation**, the north star,
  because observer time limits the whole product;
- the share of observation requests that closed unsigned (expiry rate).

Nobody sees a per-person activity count, and there is no daily-active number
for advisors. Business outcomes such as client trust are studied in aggregate
and offline; they never feed recognition.

## Status

| Area                                      | State                                                                                                                                                                                                                        |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain rules, data model, API, auth, seed | Built and tested (Postgres 18)                                                                                                                                                                                               |
| Web app                                   | Built: Home, Plans (three tiers, guided builder, plan page), Skills & attributes, Feedback, People & coaching, Directory, Program (adoption, policy, privacy checks, audit trail). See [DESIGN.md](../../apps/web/DESIGN.md) |
| Notifications                             | Email (immediate and a weekly digest) through the notification outbox; two settings: email on or off, digest on or off                                                                                                       |
| Directory                                 | CSV import with a dry run (API only); Graph sync waits for IT                                                                                                                                                                |
| Behind a switch, off by default           | Designated observers (`FEATURE_DESIGNATED_OBSERVERS`, [ADR 0020](../adr/0020-designated-observers.md))                                                                                                                       |
| Deferred or not built                     | See the [backlog](../backlog.md)                                                                                                                                                                                             |
| Needs a client decision                   | See [open questions](open-questions.md) and [questions for domain experts](domain-expert-questions.md)                                                                                                                       |
