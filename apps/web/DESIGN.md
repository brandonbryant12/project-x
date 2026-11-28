# DESIGN.md: Daylight Studio Design System

This document is the design contract for Coaching Catalyst. Every screen, component, and piece of copy in `packages/ui` and `apps/web` must follow these rules.

## Visual Direction: Daylight Studio

Coaching Catalyst is an everyday workspace for advisors, coaches, and leaders to plan growth, track measurable KPIs, and share observed coaching feedback from real client work.

- **Palette (beyond beige):** Crisp architectural gallery-light canvas (`#F6F7FA` / `oklch(0.976 0.004 255)`), pure white surfaces (`#FFFFFF`), deep slate ink (`#0F172A`), and a single deliberate **Cobalt** primary accent (`#2563EB` / `oklch(0.52 0.215 262)`). Dark mode uses deep navy-obsidian surfaces with zero neon glow.
- **3-Tier Plan Visual Encoding:** Every Development Plan communicates its horizon through color, icon, and structure (never color alone):
  - **Point-in-Time (1 to 3 weeks):** Warm Amber (`--tier-pit`) + `ZapIcon`. Short focused sprint on 1 skill with 2 to 4 concrete tasks.
  - **Tactical (4 to 6 weeks):** Deep Cobalt (`--tier-tactical`) + `TargetIcon`. Structured growth on 1 primary + 1 to 2 secondary skills measured by live KPIs and observations.
  - **Strategic (3+ months):** Rich Emerald (`--tier-strategic`) + `CompassIcon`. Long-horizon growth building broader Attributes spanning multiple skills, KPIs, and target role readiness.
- **Earned Recognition Gold (`--medal`):** Reserved exclusively for earned `BadgeSeal` stamps and badge-unlock receipts. Never used on buttons or generic highlights.

## Tokens (`packages/ui/src/styles/tokens.css`)

Use semantic tokens only. Never write raw hex, `oklch()`, or `rgb()` inside components.

- **Surfaces:** `bg-canvas` (page), `bg-surface` (cards), `bg-sunken` (wells, segmented tracks, table headers), `bg-raised` (overlays, dialogs, popovers).
- **Text (all >= 4.6:1 WCAG AA):** `text-ink` (primary), `text-ink-2` (secondary copy), `text-ink-3` (metadata, timestamps, hints).
- **Borders:** `border-line` (structure and dividers), `border-line-strong` (inputs, hover elevation, dashed empty states).
- **Brand:** `primary`, `primary-hover`, `primary-fg`, `primary-soft`, `primary-ink`.
- **Plan Tiers:** `tier-pit`, `tier-tactical`, `tier-strategic` (each with `-soft` and `-ink` variants).
- **Status:** `success`, `warning`, `info`, `danger` (each with `-soft` and `-ink` variants). Deadlines are never red.
- **Radii:** `rounded-control` (`8px`), `rounded-card` (`12px`), `rounded-dialog` (`16px`), pills full (controls and table status cells only).

## Typography (Strict 2-Family, 3-Size Body Discipline)

1. **At most 2 font families:**
   - `--font-display`: `Plus Jakarta Sans Variable`, self-hosted via `@fontsource-variable/plus-jakarta-sans` (the CSP allows only same-origin fonts) (brand wordmark, page `<h1>`, section `<h2>`, KPI primary figures).
   - `--font-sans`: `Geist Variable` (all body copy, buttons, lists, labels, tables).
   - **No 3rd monospace font:** Apply `.tabular` (`font-variant-numeric: tabular-nums`) on `--font-sans` for all KPIs, dates, counts, percentages, and IDs.
2. **Strict 3-size body scale** (page `<h1>` and navbar brand wordmark are exempt):
   - `--text-heading` (`18px` / `1.125rem`): section `<h2>`, plan card titles, dialog headers.
   - `--text-body` (`15px` / `0.9375rem`): all paragraphs, bullet lists, button text, nav labels, subheadings (`<h3>` via weight `600`). Cap reading prose at `65ch`.
   - `--text-sm` (`13px` / `0.8125rem`): metadata, timestamps, hints, chart labels, table headers. Never place `< 13px` text above the fold.
   - `--text-xs` (`12px` / `0.75rem`): dense governance/audit tables below the fold only.
3. **Sentence case everywhere:** No tracked-out `ALL CAPS` kickers or micro-labels.

## Mandatory Craft Guardrails (`gemini-frontend-design`)

- **Open directly into live content:** Every authenticated workspace screen opens directly into actionable content with zero marketing hero banners.
- **Zero pre-heading eyebrows:** Start sections directly with `<h1>` or `<h2>`. Do not perch eyebrow kickers above headings.
- **Zero decorative chips or tag confetti:** Do not attach non-interactive badges, category pills, or `#tag` clusters inside cards or above headings. Convey metadata with clean typographic hierarchy (`Primary: Client discovery · 4 to 6 weeks`). Reserve capsules strictly for interactive controls and semantic status cells inside data tables.
- **Zero nested card cages:** Never place a bordered card or tinted box inside another bordered card. Group sub-items with whitespace or `1px` `divide-y divide-line` dividers.
- **At most one primary CTA per section/header:** Use connected `SegmentedControl`, `Tabs`, radios, switches, or `<select>` for filters and mode selection instead of clusters of buttons.
- **Zero decorative numbering:** Do not prefix static headings with `01`, `02`, `03` (use step numbers only inside genuine interactive wizards like the Guided Plan Builder).
- **Direct, human copy:** Lead headings with user outcomes, keep headlines whole without `<br><em>` italic splits, and avoid em-dashes or spaced en-dashes in generated UI copy.
- **Calibrated motion:** Name explicit transition properties (`transition-[background-color,border-color,color,transform,box-shadow]`), never `transition: all` or `transition-all`. Use brisk `150ms` to `220ms` ease-out (`--ease-standard: cubic-bezier(0.22, 1, 0.36, 1)`) and honor `prefers-reduced-motion: reduce`.

## Unified Visual Primitives (`@repo/ui`)

- **Core Primitives:** `Button`, `Card`, `Checkbox`, `Command`, `Dialog`, `Drawer`, `DropdownMenu`, `EmptyState`, `Field`, `FieldHint`, `Input`, `Label`, `NativeSelect`, `Popover`, `SectionLabel` (sentence-case `<h2>`), `SegmentedControl`, `Separator`, `SheetContent`, `Skeleton`, `Tabs`, `Textarea`, `Tooltip`, `Toaster`.
- **Plan & Growth Primitives:**
  - `PlanTierBadge` & `PLAN_TIER_META`: Unmistakable icon + color + horizon presentation for `point_in_time`, `tactical`, and `strategic` plans (supports `inline` typographic mode for cards and `rail` accent helpers).
  - `SkillLevelTrack`: Unified 4-step plain-English horizontal progress track (`Learning`, `With support`, `Independent`, `Teaching`) with active observation progress and target level marker.
  - `KpiProgressRow`: Baseline -> current -> target readout (`tabular-nums`), directional delta, progress bar, inline SVG sparkline for checkpoints, and optional action slot (such as an inline checkpoint update trigger).
  - `AttributeRollupBar`: Aggregate Attribute readiness bar (`0` to `100` readiness score, skills at target ratio, optional 30-day delta, and expandable/linked skill summary).
  - `BadgeSeal`: Strictly reserved for earned badges and badge receipts. Never use a seal as a rating or unfinished progress indicator.
- **Coaching & Governance Primitives:** `BrandLockup`, `CatalystMark`, `PersonAvatar`, `PersonChip`, `LevelPicker`, `LevelMeter`, `IndicatorRow`, `DueLabel`, `StatusPill` (table cells only), `AssistantNote`, `AssistantPreRead`.

## Domain Behavior Rules

- **Lifecycle buttons come strictly from the server `actions` array.** Unavailable actions are omitted, never disabled.
- **Signing an observation is never optimistic.** Show "Posting to the record..." until confirmed, then the receipt. Non-ledger actions (like toggling a plan task) may be optimistic with an Undo toast.
- **No leaderboards, ranks, streaks, or comparisons between people.** Team views show coaching coverage and active plans only.
- **Expiry without anxiety:** Show calm dates ("Open until Mon 30 Nov") with a warning dot within 3 days; never red, never ticking timers.
- **Assistant clarity:** Dashed `info` border with "Automated privacy check. You decide." Never pre-fills or clears text automatically.

## Accessibility & Responsive Verification

- Visible Cobalt focus rings, radio semantics for `LevelPicker`, trapped focus in dialogs, `aria-live="polite"` for autosave/assistant status, `role="alert"` for sign failures, `>= 44px` hit targets on touch.
- Desktop layout cap `1240px` (`780px` reading/forms). Verify desktop (`1280x800`) and mobile (`390x844`) across both light and dark modes with zero horizontal overflow:

```bash
pnpm --filter @repo/web screenshots
```
