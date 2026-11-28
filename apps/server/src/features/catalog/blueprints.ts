import type { ActivityTaskKind, KpiTemplate, Level, PlanSkillRole, PlanTier } from '@repo/domain';

export interface SeedPlanBlueprint {
  readonly id: string;
  readonly tier: PlanTier;
  readonly title: string;
  readonly intent: string;
  readonly durationDays: number;
  readonly targetRole: string | null;
  readonly attributeSlugs: ReadonlyArray<string>;
  readonly skills: ReadonlyArray<{
    readonly slug: string;
    readonly role: PlanSkillRole;
    readonly targetLevel: Level;
    readonly targetDemonstrations: number | null;
  }>;
  readonly starterTasks: ReadonlyArray<{
    readonly title: string;
    readonly description: string;
    readonly taskKind: ActivityTaskKind;
    readonly templateSlug: string | null;
    readonly skillSlugs: ReadonlyArray<string>;
    readonly offsetDays: number;
  }>;
  readonly starterKpis: ReadonlyArray<KpiTemplate>;
}

/**
 * Nine curated starter blueprints across all 3 plan tiers (3 Point-in-Time,
 * 3 Tactical, 3 Strategic) that power the 30-second Guided Plan Builder.
 */
export const PLAN_BLUEPRINTS: ReadonlyArray<SeedPlanBlueprint> = [
  // ── Point-in-Time (1–3 weeks) ─────────────────────────────────────────────
  {
    id: 'bp_pit_discovery_questions',
    tier: 'point_in_time',
    title: 'Sharpen household discovery questions',
    intent:
      'Pause before product talk and surface unstated household priorities in the first ten minutes.',
    durationDays: 14,
    targetRole: null,
    attributeSlugs: ['client-advisory-mastery'],
    skills: [
      { slug: 'client-discovery', role: 'primary', targetLevel: 3, targetDemonstrations: 2 },
    ],
    starterTasks: [
      {
        title: 'Rehearse 5 open discovery prompts before Tuesday meetings',
        description: 'Review the open discovery prompt script and pick two openers to test.',
        taskKind: 'practice',
        templateSlug: null,
        skillSlugs: ['client-discovery'],
        offsetDays: 3,
      },
      {
        title: 'Run a discovery meeting with a new household',
        description:
          'Summarize stated priorities back to both partners before discussing solutions.',
        taskKind: 'observable_work',
        templateSlug: 'discovery-meeting',
        skillSlugs: ['client-discovery'],
        offsetDays: 8,
      },
      {
        title: 'Debrief a recorded discovery call with your coach',
        description: 'Review the first ten minutes together and capture one question to refine.',
        taskKind: 'observable_work',
        templateSlug: 'discovery-meeting',
        skillSlugs: ['client-discovery'],
        offsetDays: 13,
      },
    ],
    starterKpis: [],
  },
  {
    id: 'bp_pit_fee_opener',
    tier: 'point_in_time',
    title: 'Proactive fee disclosure sprint',
    intent:
      'Bring up fees and compensation clearly in the opening minutes before a client has to ask.',
    durationDays: 14,
    targetRole: null,
    attributeSlugs: ['fiduciary-trust-clarity'],
    skills: [{ slug: 'transparency', role: 'primary', targetLevel: 3, targetDemonstrations: 2 }],
    starterTasks: [
      {
        title: 'Practice the plain-English fee opener script',
        description: 'Time a 90-second explanation of how you are paid and what clients receive.',
        taskKind: 'practice',
        templateSlug: null,
        skillSlugs: ['transparency'],
        offsetDays: 3,
      },
      {
        title: 'Raise fees proactively in an upcoming annual review',
        description: 'Invite questions on fees and alternatives early in the agenda.',
        taskKind: 'observable_work',
        templateSlug: 'fees-conversation',
        skillSlugs: ['transparency'],
        offsetDays: 9,
      },
    ],
    starterKpis: [],
  },
  {
    id: 'bp_pit_plain_proposal',
    tier: 'point_in_time',
    title: 'Plain-language proposal walkthrough drill',
    intent: 'Replace jargon with one clear visual and a teach-back check in client presentations.',
    durationDays: 21,
    targetRole: null,
    attributeSlugs: ['fiduciary-trust-clarity'],
    skills: [
      { slug: 'explaining-simply', role: 'primary', targetLevel: 2, targetDemonstrations: 2 },
    ],
    starterTasks: [
      {
        title: 'Simplify one client proposal deck to one idea per page',
        description: 'Strip technical acronyms and add a single timeline visual.',
        taskKind: 'practice',
        templateSlug: null,
        skillSlugs: ['explaining-simply'],
        offsetDays: 5,
      },
      {
        title: 'Walk a household through their proposal with teach-back',
        description: 'Ask both partners to summarize the key trade-off in their own words.',
        taskKind: 'observable_work',
        templateSlug: 'proposal-walkthrough',
        skillSlugs: ['explaining-simply'],
        offsetDays: 14,
      },
    ],
    starterKpis: [],
  },

  // ── Tactical (4–6 weeks) ──────────────────────────────────────────────────
  {
    id: 'bp_tac_volatility_coaching',
    tier: 'tactical',
    title: 'Steady clients through market volatility',
    intent: 'Reach anxious households early, acknowledge emotion first, and keep plans intact.',
    durationDays: 35,
    targetRole: null,
    attributeSlugs: ['client-advisory-mastery'],
    skills: [
      { slug: 'behavioral-coaching', role: 'primary', targetLevel: 3, targetDemonstrations: 3 },
      { slug: 'explaining-simply', role: 'secondary', targetLevel: 2, targetDemonstrations: 2 },
      { slug: 'transparency', role: 'secondary', targetLevel: 2, targetDemonstrations: 1 },
    ],
    starterTasks: [
      {
        title: 'Build prioritized outreach list of rate-sensitive households',
        description: 'Identify top households likely to worry during market swings.',
        taskKind: 'practice',
        templateSlug: null,
        skillSlugs: ['behavioral-coaching'],
        offsetDays: 5,
      },
      {
        title: 'Lead proactive market-volatility check-in calls',
        description: 'Acknowledge concern before numbers and agree on a 2-week checkpoint.',
        taskKind: 'observable_work',
        templateSlug: 'volatility-check-in',
        skillSlugs: ['behavioral-coaching', 'explaining-simply'],
        offsetDays: 18,
      },
      {
        title: 'Mid-plan KPI & recording review with coach',
        description: 'Review two volatility calls and check outreach KPI progress.',
        taskKind: 'milestone',
        templateSlug: null,
        skillSlugs: ['behavioral-coaching'],
        offsetDays: 28,
      },
    ],
    starterKpis: [
      {
        name: 'Proactive volatility check-in calls',
        description: 'Weekly proactive outreach calls completed with anxious households.',
        metricKind: 'number',
        unit: 'calls/wk',
        direction: 'higher_is_better',
        suggestedBaseline: 2,
        suggestedTarget: 6,
      },
      {
        name: 'Clients staying invested post-call',
        description: 'Share of worried clients who stay on plan without impulsive liquidation.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 75,
        suggestedTarget: 92,
      },
    ],
  },
  {
    id: 'bp_tac_discovery_to_plan',
    tier: 'tactical',
    title: 'Discovery-to-plan conversion lift',
    intent: 'Connect deeper first-meeting discovery directly to actionable goals-based plans.',
    durationDays: 42,
    targetRole: null,
    attributeSlugs: ['client-advisory-mastery'],
    skills: [
      { slug: 'client-discovery', role: 'primary', targetLevel: 3, targetDemonstrations: 3 },
      { slug: 'goals-based-planning', role: 'secondary', targetLevel: 3, targetDemonstrations: 2 },
    ],
    starterTasks: [
      {
        title: 'Run structured discovery meetings with prospective households',
        description: 'Document stated and unstated trade-offs before modeling scenarios.',
        taskKind: 'observable_work',
        templateSlug: 'discovery-meeting',
        skillSlugs: ['client-discovery'],
        offsetDays: 14,
      },
      {
        title: 'Present live what-if scenarios during plan walkthroughs',
        description: 'Link every recommendation explicitly back to a client-named goal.',
        taskKind: 'observable_work',
        templateSlug: 'proposal-walkthrough',
        skillSlugs: ['goals-based-planning'],
        offsetDays: 30,
      },
    ],
    starterKpis: [
      {
        name: 'Discovery-to-plan conversion rate',
        description:
          'Percentage of discovery households adopting a formal written plan within 30 days.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 45,
        suggestedTarget: 70,
      },
      {
        name: 'Days from discovery to written plan',
        description: 'Median business days from initial discovery meeting to delivered plan.',
        metricKind: 'duration_days',
        unit: 'days',
        direction: 'lower_is_better',
        suggestedBaseline: 14,
        suggestedTarget: 7,
      },
    ],
  },
  {
    id: 'bp_tac_annual_review_deepening',
    tier: 'tactical',
    title: 'Elevate annual reviews & household engagement',
    intent: 'Engage both partners in annual reviews and deepen multi-generational trust.',
    durationDays: 35,
    targetRole: null,
    attributeSlugs: ['book-growth-stewardship'],
    skills: [
      { slug: 'relationship-deepening', role: 'primary', targetLevel: 3, targetDemonstrations: 3 },
      { slug: 'goals-based-planning', role: 'secondary', targetLevel: 2, targetDemonstrations: 2 },
    ],
    starterTasks: [
      {
        title: 'Invite both partners into upcoming annual reviews',
        description: 'Send a brief pre-meeting agenda asking each partner for one priority.',
        taskKind: 'observable_work',
        templateSlug: 'annual-review',
        skillSlugs: ['relationship-deepening', 'goals-based-planning'],
        offsetDays: 15,
      },
      {
        title: 'Hold a focused introduction conversation with an advocate client',
        description: 'Explain clearly who you help best without pressure.',
        taskKind: 'observable_work',
        templateSlug: 'introduction-conversation',
        skillSlugs: ['relationship-deepening'],
        offsetDays: 28,
      },
    ],
    starterKpis: [
      {
        name: 'Dual-partner review attendance',
        description: 'Share of household annual reviews attended by both decision-makers.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 55,
        suggestedTarget: 85,
      },
    ],
  },

  // ── Strategic (3+ months) ─────────────────────────────────────────────────
  {
    id: 'bp_str_senior_advisor',
    tier: 'strategic',
    title: 'Grow into Senior Financial Advisor',
    intent:
      'Build independent mastery across discovery, planning, and behavioral coaching to lead complex households.',
    durationDays: 180,
    targetRole: 'Senior Financial Advisor',
    attributeSlugs: ['client-advisory-mastery'],
    skills: [
      { slug: 'client-discovery', role: 'primary', targetLevel: 3, targetDemonstrations: 4 },
      { slug: 'goals-based-planning', role: 'primary', targetLevel: 3, targetDemonstrations: 4 },
      { slug: 'behavioral-coaching', role: 'secondary', targetLevel: 3, targetDemonstrations: 3 },
    ],
    starterTasks: [
      {
        title: 'Lead full-lifecycle discovery and plan delivery for complex households',
        description:
          'Demonstrate independent discovery and scenario adaptation across multiple observers.',
        taskKind: 'observable_work',
        templateSlug: 'discovery-meeting',
        skillSlugs: ['client-discovery', 'goals-based-planning'],
        offsetDays: 45,
      },
      {
        title: '90-day Attribute readiness & KPI checkpoint with leader and coach',
        description: 'Review Attribute readiness score, badge progress, and KPI trend.',
        taskKind: 'milestone',
        templateSlug: null,
        skillSlugs: ['client-discovery', 'goals-based-planning', 'behavioral-coaching'],
        offsetDays: 90,
      },
    ],
    starterKpis: [
      {
        name: 'Discovery-to-plan conversion rate',
        description:
          'Percentage of new discovery meetings resulting in an adopted goals-based plan.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 42,
        suggestedTarget: 70,
      },
      {
        name: 'Annual plan action follow-through',
        description: 'Share of reviewed households completing agreed action items within 60 days.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 55,
        suggestedTarget: 80,
      },
    ],
  },
  {
    id: 'bp_str_private_wealth_book',
    tier: 'strategic',
    title: 'Private wealth book growth & stewardship',
    intent:
      'Expand multi-generational relationships and specialist collaboration across high-complexity households.',
    durationDays: 180,
    targetRole: 'Lead Private Wealth Advisor',
    attributeSlugs: ['book-growth-stewardship'],
    skills: [
      { slug: 'relationship-deepening', role: 'primary', targetLevel: 3, targetDemonstrations: 4 },
      { slug: 'book-stewardship', role: 'secondary', targetLevel: 3, targetDemonstrations: 3 },
      {
        slug: 'complex-case-collaboration',
        role: 'secondary',
        targetLevel: 2,
        targetDemonstrations: 2,
      },
    ],
    starterTasks: [
      {
        title: 'Segment top 25 households and schedule next-gen introductions',
        description: 'Run a disciplined quarterly book review with dated outreach actions.',
        taskKind: 'observable_work',
        templateSlug: 'book-review',
        skillSlugs: ['book-stewardship'],
        offsetDays: 30,
      },
      {
        title: 'Co-lead joint meetings with tax or estate planning specialists',
        description: 'Set the agenda, frame goals, and synthesize clear household takeaways.',
        taskKind: 'observable_work',
        templateSlug: 'joint-meeting',
        skillSlugs: ['complex-case-collaboration', 'relationship-deepening'],
        offsetDays: 75,
      },
      {
        title: 'Host dedicated next-generation family conversations',
        description: 'Meet adult heirs on their own terms to understand their goals.',
        taskKind: 'observable_work',
        templateSlug: 'next-gen-meeting',
        skillSlugs: ['relationship-deepening'],
        offsetDays: 120,
      },
    ],
    starterKpis: [
      {
        name: 'Next-gen family meetings held',
        description:
          'Substantive conversations held with adult children or heirs of client households.',
        metricKind: 'number',
        unit: 'meetings',
        direction: 'higher_is_better',
        suggestedBaseline: 1,
        suggestedTarget: 6,
      },
      {
        name: 'Warm client introductions',
        description: 'Qualified introductions earned from existing advocate households.',
        metricKind: 'number',
        unit: 'intros',
        direction: 'higher_is_better',
        suggestedBaseline: 2,
        suggestedTarget: 8,
      },
    ],
  },
  {
    id: 'bp_str_branch_leadership',
    tier: 'strategic',
    title: 'Build an observation-first branch culture',
    intent:
      'Develop advisors through regular first-hand observation, calibration, and team practice huddles.',
    durationDays: 180,
    targetRole: 'Regional Director',
    attributeSlugs: ['advisory-leadership'],
    skills: [
      { slug: 'coaching-your-team', role: 'primary', targetLevel: 3, targetDemonstrations: 4 },
      {
        slug: 'strategic-practice-leadership',
        role: 'secondary',
        targetLevel: 3,
        targetDemonstrations: 3,
      },
    ],
    starterTasks: [
      {
        title: 'Facilitate weekly skill-focused branch huddles',
        description:
          'Anchor each 30-minute huddle on one real client scenario and concrete commitment.',
        taskKind: 'observable_work',
        templateSlug: 'team-huddle',
        skillSlugs: ['coaching-your-team'],
        offsetDays: 30,
      },
      {
        title: 'Run quarterly observation calibration with practice coaches',
        description: 'Compare ratings across two recordings to align level expectations.',
        taskKind: 'milestone',
        templateSlug: null,
        skillSlugs: ['strategic-practice-leadership', 'coaching-your-team'],
        offsetDays: 90,
      },
    ],
    starterKpis: [
      {
        name: 'Monthly first-hand observations given',
        description: 'Live or recorded advisor interactions observed and signed per month.',
        metricKind: 'number',
        unit: 'obs/mo',
        direction: 'higher_is_better',
        suggestedBaseline: 3,
        suggestedTarget: 12,
      },
      {
        name: 'Direct reports observed every 30 days',
        description:
          'Percentage of direct reports receiving at least one signed observation monthly.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 50,
        suggestedTarget: 100,
      },
    ],
  },
];
