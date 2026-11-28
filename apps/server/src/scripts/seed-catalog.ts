import type {
  AttributeCategory,
  InteractionKind,
  KpiTemplate,
  Level,
  SkillDomain,
  SkillResource,
} from '@repo/domain';

/**
 * Starter catalog for a wealth-management firm (fictional content, written to
 * be observable behavior, not traits — docs/research § 5). Each level has
 * indicators an observer can actually see. A real tenant's keepers replace this.
 */
export interface SeedSkill {
  readonly slug: string;
  readonly name: string;
  readonly domain: SkillDomain;
  readonly summary: string;
  readonly outcome: string;
  readonly tags: ReadonlyArray<string>;
  readonly resources?: ReadonlyArray<SkillResource>;
  readonly suggestedKpis?: ReadonlyArray<KpiTemplate>;
  readonly levels: readonly [SeedLevel, SeedLevel, SeedLevel, SeedLevel];
}
interface SeedLevel {
  readonly summary: string;
  readonly indicators: ReadonlyArray<readonly [lineageKey: string, text: string]>;
}

export interface SeedAttribute {
  readonly slug: string;
  readonly name: string;
  readonly category: AttributeCategory;
  readonly summary: string;
  readonly targetRoles: ReadonlyArray<string>;
  readonly recommendedKpis: ReadonlyArray<KpiTemplate>;
  readonly skills: ReadonlyArray<{
    readonly slug: string;
    readonly weight: number;
    readonly expectedLevel: Level;
  }>;
}

export const SEED_SKILLS: ReadonlyArray<SeedSkill> = [
  {
    slug: 'client-discovery',
    name: 'Client discovery',
    domain: 'client_discovery',
    summary:
      'Uncovers what a client actually wants their money to do, before talking about products.',
    outcome: 'Client trust',
    tags: ['core', 'client-facing', 'meetings', 'new-clients'],
    suggestedKpis: [
      {
        name: 'Discovery-to-plan conversion rate',
        description: 'Share of new discovery households adopting a written plan within 30 days.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 42,
        suggestedTarget: 70,
      },
    ],
    resources: [
      {
        id: 'res_disc_l2_script',
        level: 2,
        kind: 'script',
        title: '5 open discovery prompts that avoid product talk',
        summary:
          'Use these five phrasing starters in the first 10 minutes to get clients speaking in their own words.',
        url: null,
        durationMinutes: 5,
      },
      {
        id: 'res_disc_l3_playbook',
        level: 3,
        kind: 'playbook',
        title: 'Surfacing unstated household trade-offs',
        summary:
          'Step-by-step debrief structure for pausing before projections and reflecting priorities back to both spouses.',
        url: null,
        durationMinutes: 12,
      },
      {
        id: 'res_disc_l4_call',
        level: 4,
        kind: 'sample_call',
        title: 'Gold-standard discovery debrief checklist',
        summary:
          'How senior advisors run a 15-minute post-call debrief to sharpen a colleague’s questioning rhythm.',
        url: null,
        durationMinutes: 15,
      },
    ],
    levels: [
      {
        summary: 'Follows a discovery checklist with support.',
        indicators: [
          ['l1-uses-guide', 'Works through the discovery guide without skipping sections'],
          ['l1-records-goals', 'Writes down the goals the client states in their own words'],
        ],
      },
      {
        summary: 'Asks open questions; still steers toward familiar topics.',
        indicators: [
          ['l2-open-questions', 'Asks open questions about what matters to the client'],
          ['l2-lets-client-talk', 'Lets the client finish before responding'],
          ['l2-confirms', 'Confirms understanding by repeating key points back'],
        ],
      },
      {
        summary: 'Leads a discovery conversation that changes the plan.',
        indicators: [
          ['l3-surfaces-unstated', 'Surfaces a goal or worry the client had not stated'],
          [
            'l3-summarizes-before-advice',
            'Summarizes the client’s priorities before discussing any solution',
          ],
          ['l3-explores-tradeoffs', 'Explores how the client feels about trade-offs between goals'],
        ],
      },
      {
        summary: 'Helps colleagues run better discovery.',
        indicators: [
          ['l4-models', 'Models a discovery conversation for a colleague and debriefs it'],
          ['l4-feedback', 'Gives a colleague specific feedback on their questions'],
          ['l4-improves-guide', 'Improves the team’s discovery guide from real meetings'],
        ],
      },
    ],
  },
  {
    slug: 'goals-based-planning',
    name: 'Goals-based planning',
    domain: 'planning_advice',
    summary: 'Turns a client’s goals into a plan they understand and act on.',
    outcome: 'Plan adoption',
    tags: ['core', 'planning', 'client-facing'],
    levels: [
      {
        summary: 'Builds a plan from a template with review.',
        indicators: [
          ['l1-uses-tool', 'Enters goals and assumptions in the planning tool accurately'],
          ['l1-asks-review', 'Asks for a review before presenting a plan'],
        ],
      },
      {
        summary: 'Connects recommendations to stated goals.',
        indicators: [
          ['l2-links-goals', 'Links each recommendation to a goal the client named'],
          ['l2-explains-assumptions', 'States the key assumptions behind the plan'],
          ['l2-next-steps', 'Agrees concrete next steps with the client'],
        ],
      },
      {
        summary: 'Adapts the plan in the conversation as priorities shift.',
        indicators: [
          ['l3-scenarios', 'Shows a scenario that answers a client’s “what if” on the spot'],
          ['l3-prioritizes', 'Helps the client prioritize when goals compete'],
          [
            'l3-checks-commitment',
            'Checks the client is committed to each step, not just agreeable',
          ],
        ],
      },
      {
        summary: 'Raises the planning standard of the team.',
        indicators: [
          ['l4-reviews-plans', 'Reviews a colleague’s plan and improves its logic'],
          ['l4-teaches-scenarios', 'Teaches others to use scenarios in client meetings'],
          ['l4-shares-patterns', 'Shares patterns from plans that clients acted on'],
        ],
      },
    ],
  },
  {
    slug: 'behavioral-coaching',
    name: 'Behavioral coaching',
    domain: 'behavioral_coaching',
    summary: 'Helps clients stay the course when markets or emotions push them off it.',
    outcome: 'Client retention through volatility',
    tags: ['common', 'volatility', 'retention', 'client-facing'],
    suggestedKpis: [
      {
        name: 'Proactive volatility check-in calls',
        description: 'Weekly proactive outreach calls completed during market swings.',
        metricKind: 'number',
        unit: 'calls/wk',
        direction: 'higher_is_better',
        suggestedBaseline: 2,
        suggestedTarget: 6,
      },
      {
        name: 'Clients staying invested post-call',
        description: 'Percentage of anxious clients staying on plan after coaching outreach.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 72,
        suggestedTarget: 90,
      },
    ],
    resources: [
      {
        id: 'res_beh_l2_guide',
        level: 2,
        kind: 'guide',
        title: 'Name the emotion before the numbers',
        summary:
          'Three-step cadence for turbulent market calls: acknowledge fear, anchor to the written plan, avoid short-term predictions.',
        url: null,
        durationMinutes: 8,
      },
      {
        id: 'res_beh_l3_playbook',
        level: 3,
        kind: 'playbook',
        title: 'Setting a 48-hour decision checkpoint',
        summary:
          'How to help an anxious client pause an impulsive move without pressure or lectures.',
        url: null,
        durationMinutes: 10,
      },
    ],
    levels: [
      {
        summary: 'Reassures with facts from a script.',
        indicators: [
          ['l1-uses-talking-points', 'Uses the firm’s market talking points accurately'],
          ['l1-escalates', 'Brings a worried client’s concerns to a senior colleague'],
        ],
      },
      {
        summary: 'Acknowledges emotion before discussing the plan.',
        indicators: [
          ['l2-acknowledges', 'Names the client’s concern before offering information'],
          ['l2-reconnects-goals', 'Reconnects the conversation to the client’s long-term goals'],
          ['l2-avoids-predictions', 'Avoids predicting short-term market moves'],
        ],
      },
      {
        summary: 'Changes the client’s decision without pressure.',
        indicators: [
          ['l3-reframes', 'Reframes a short-term fear in terms of the client’s own plan'],
          ['l3-asks-not-tells', 'Asks questions that let the client reach the decision themselves'],
          ['l3-agrees-checkpoint', 'Agrees a checkpoint instead of an impulsive change'],
        ],
      },
      {
        summary: 'Prepares the team for difficult markets.',
        indicators: [
          ['l4-rehearses', 'Rehearses volatility conversations with colleagues'],
          ['l4-debriefs', 'Debriefs difficult calls with a colleague afterward'],
          ['l4-shares-language', 'Shares language that worked with the team'],
        ],
      },
    ],
  },
  {
    slug: 'explaining-simply',
    name: 'Explaining complex ideas simply',
    domain: 'communication',
    summary: 'Makes complex financial ideas clear without jargon or condescension.',
    outcome: 'Client understanding',
    tags: ['core', 'communication', 'client-facing'],
    levels: [
      {
        summary: 'Explains accurately using prepared material.',
        indicators: [
          ['l1-accurate', 'Explains a product or concept accurately using prepared material'],
          ['l1-checks-questions', 'Asks if the client has questions'],
        ],
      },
      {
        summary: 'Uses plain language and checks understanding.',
        indicators: [
          ['l2-plain-language', 'Replaces jargon with plain language'],
          ['l2-teach-back', 'Asks the client to explain it back in their own words'],
          ['l2-one-idea', 'Covers one idea at a time'],
        ],
      },
      {
        summary: 'Tailors the explanation to the person in front of them.',
        indicators: [
          ['l3-analogy', 'Uses an analogy drawn from the client’s own life'],
          ['l3-visual', 'Draws or shows a simple picture to make a point'],
          ['l3-adjusts', 'Adjusts the explanation when the client looks unsure'],
        ],
      },
      {
        summary: 'Helps others explain clearly.',
        indicators: [
          ['l4-rewrites', 'Rewrites a colleague’s explanation to be clearer'],
          ['l4-coaches', 'Coaches a colleague before a complex explanation'],
          ['l4-library', 'Adds a proven explanation to the team’s library'],
        ],
      },
    ],
  },
  {
    slug: 'transparency',
    name: 'Trust and transparency',
    domain: 'trust_integrity',
    summary: 'Is open about fees, conflicts and limits, so clients never feel surprised.',
    outcome: 'Client trust',
    tags: ['core', 'trust', 'fees', 'conflicts'],
    suggestedKpis: [
      {
        name: 'Reviews opening with fee discussion',
        description:
          'Percentage of annual reviews where fees are raised proactively in the first 10 minutes.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 25,
        suggestedTarget: 80,
      },
    ],
    resources: [
      {
        id: 'res_trust_l2_script',
        level: 2,
        kind: 'script',
        title: 'Plain-English fee & compensation opener',
        summary: 'Bring up fees proactively in the first meeting before a client has to ask.',
        url: null,
        durationMinutes: 6,
      },
      {
        id: 'res_trust_l3_guide',
        level: 3,
        kind: 'guide',
        title: 'Delivering difficult portfolio news early',
        summary: 'Framework for transparent, calm updates paired with concrete next options.',
        url: null,
        durationMinutes: 10,
      },
    ],
    levels: [
      {
        summary: 'Discloses what is required, when prompted.',
        indicators: [
          ['l1-required-disclosures', 'Delivers required disclosures accurately'],
          ['l1-escalates-questions', 'Escalates fee questions they cannot answer'],
        ],
      },
      {
        summary: 'Raises fees and conflicts without being asked.',
        indicators: [
          ['l2-raises-fees', 'Raises fees before the client asks'],
          ['l2-explains-conflicts', 'Explains how they are paid in plain terms'],
          ['l2-admits-limits', 'Says “I don’t know, I will find out” when unsure'],
        ],
      },
      {
        summary: 'Turns transparency into trust.',
        indicators: [
          ['l3-compares', 'Explains what the client gets for the fee compared with alternatives'],
          ['l3-bad-news', 'Delivers bad news early and with a plan'],
          ['l3-invites-challenge', 'Invites the client to challenge a recommendation'],
        ],
      },
      {
        summary: 'Sets the standard for candor on the team.',
        indicators: [
          ['l4-models-candor', 'Models a difficult disclosure conversation for a colleague'],
          ['l4-reviews', 'Reviews how a colleague handled a fee objection'],
          ['l4-raises-issues', 'Raises a team practice that could surprise clients'],
        ],
      },
    ],
  },
  {
    slug: 'relationship-deepening',
    name: 'Relationship deepening',
    domain: 'relationship_growth',
    summary: 'Grows relationships across the household and across generations.',
    outcome: 'Retained and growing books',
    tags: ['common', 'households', 'next-generation', 'growth'],
    levels: [
      {
        summary: 'Keeps contact regular and accurate.',
        indicators: [
          ['l1-cadence', 'Keeps to the agreed contact schedule'],
          ['l1-records', 'Records household relationships accurately'],
        ],
      },
      {
        summary: 'Engages the wider household.',
        indicators: [
          ['l2-invites-spouse', 'Invites the spouse or partner into planning conversations'],
          ['l2-asks-family', 'Asks about family members who rely on the plan'],
          ['l2-follows-up', 'Follows up on a personal detail from the last conversation'],
        ],
      },
      {
        summary: 'Earns introductions without asking for them crudely.',
        indicators: [
          ['l3-next-gen', 'Meets the next generation on their own terms'],
          ['l3-value-ask', 'Asks for an introduction by explaining who they help best'],
          ['l3-professional-network', 'Collaborates with the client’s accountant or attorney'],
        ],
      },
      {
        summary: 'Builds the team’s relationship practices.',
        indicators: [
          ['l4-shares-approach', 'Shares an approach to multigenerational meetings with the team'],
          ['l4-joint', 'Brings a junior colleague into a family meeting and debriefs it'],
          ['l4-designs', 'Designs a household engagement plan the team uses'],
        ],
      },
    ],
  },
  {
    slug: 'book-stewardship',
    name: 'Book stewardship',
    domain: 'relationship_growth',
    summary: 'Runs a disciplined review of the book: who needs attention, and why.',
    outcome: 'Retained and growing books',
    tags: ['common', 'book-reviews', 'practice-management'],
    levels: [
      {
        summary: 'Prepares the book data for review.',
        indicators: [
          ['l1-prepares', 'Brings accurate book data to the review'],
          ['l1-flags', 'Flags clients they have not contacted recently'],
        ],
      },
      {
        summary: 'Segments the book and sets priorities.',
        indicators: [
          ['l2-segments', 'Segments clients by need, not only by assets'],
          ['l2-priorities', 'Leaves the review with named priority clients'],
          ['l2-risk', 'Identifies relationships at risk and why'],
        ],
      },
      {
        summary: 'Turns the review into a plan they follow.',
        indicators: [
          ['l3-plans', 'Sets specific actions with dates for priority clients'],
          ['l3-follows-through', 'Reports progress on last review’s actions'],
          ['l3-capacity', 'Matches service model to their real capacity'],
        ],
      },
      {
        summary: 'Improves how the team reviews books.',
        indicators: [
          ['l4-facilitates', 'Facilitates a colleague’s book review'],
          ['l4-template', 'Improves the team’s review template'],
          ['l4-mentors', 'Mentors a colleague on prioritization'],
        ],
      },
    ],
  },
  {
    slug: 'coaching-your-team',
    name: 'Coaching your team',
    domain: 'leadership',
    summary: 'Develops people through observation and specific feedback, not just targets.',
    outcome: 'Team capability',
    tags: ['common', 'leadership', 'coaching'],
    levels: [
      {
        summary: 'Holds regular one-to-ones.',
        indicators: [
          ['l1-cadence', 'Holds one-to-ones on schedule'],
          ['l1-listens', 'Asks what support the person needs'],
        ],
      },
      {
        summary: 'Observes real work and gives specific feedback.',
        indicators: [
          ['l2-observes', 'Observes a colleague’s real client work'],
          ['l2-specific', 'Gives feedback that names a specific behavior'],
          ['l2-next-step', 'Agrees a concrete next step with the person'],
        ],
      },
      {
        summary: 'Builds the person’s own judgment.',
        indicators: [
          ['l3-asks', 'Asks questions that help the person assess their own work'],
          ['l3-follows-up', 'Follows up on the agreed next step'],
          ['l3-stretch', 'Gives the person a stretch assignment with support'],
        ],
      },
      {
        summary: 'Develops other coaches and leaders.',
        indicators: [
          ['l4-coaches-coaches', 'Coaches another leader on their coaching'],
          ['l4-calibrates', 'Calibrates observation standards with other observers'],
          ['l4-culture', 'Makes observation part of how the team works'],
        ],
      },
    ],
  },
  {
    slug: 'complex-case-collaboration',
    name: 'Complex case collaboration',
    domain: 'planning_advice',
    summary: 'Coordinates tax, estate, and lending specialists into one coherent household plan.',
    outcome: 'Holistic wealth advice',
    tags: ['common', 'specialists', 'private-wealth', 'planning'],
    suggestedKpis: [
      {
        name: 'Joint specialist client meetings',
        description:
          'Substantive household meetings co-led with a tax, estate, or lending specialist.',
        metricKind: 'number',
        unit: 'meetings/qtr',
        direction: 'higher_is_better',
        suggestedBaseline: 1,
        suggestedTarget: 5,
      },
    ],
    levels: [
      {
        summary: 'Prepares background briefs for specialist calls.',
        indicators: [
          ['l1-briefs', 'Shares an accurate household summary with the specialist beforehand'],
          ['l1-captures-actions', 'Records follow-up actions from specialist conversations'],
        ],
      },
      {
        summary: 'Frames the household context and guides introductions cleanly.',
        indicators: [
          ['l2-frames-goals', 'Opens joint meetings by anchoring on the client’s stated goals'],
          ['l2-translates', 'Translates specialist language back into plain household trade-offs'],
          ['l2-coordinates', 'Keeps client, CPA, and attorney aligned on next steps'],
        ],
      },
      {
        summary: 'Orchestrates multi-disciplinary strategies seamlessly.',
        indicators: [
          ['l3-anticipates', 'Identifies complex tax or estate gaps before the client asks'],
          ['l3-integrates', 'Integrates specialist recommendations into a single clear roadmap'],
          ['l3-owns-decision', 'Helps the family weigh competing specialist trade-offs calmly'],
        ],
      },
      {
        summary: 'Raises complex-case standards across the practice.',
        indicators: [
          ['l4-playbooks', 'Creates reusable specialist briefing templates for the branch'],
          ['l4-mentors-joint', 'Co-leads complex cases with developing advisors and debriefs'],
          ['l4-network', 'Builds trusted relationships with external estate and tax partners'],
        ],
      },
    ],
  },
  {
    slug: 'strategic-practice-leadership',
    name: 'Strategic practice leadership',
    domain: 'leadership',
    summary:
      'Elevates branch standards through calibration, peer learning, and role-model coaching.',
    outcome: 'Sustained branch excellence',
    tags: ['common', 'leadership', 'calibration', 'strategy'],
    suggestedKpis: [
      {
        name: 'Direct reports observed every 30 days',
        description: 'Percentage of team members receiving a first-hand observation each month.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 50,
        suggestedTarget: 100,
      },
    ],
    levels: [
      {
        summary: 'Participates actively in branch coaching routines.',
        indicators: [
          ['l1-prepares-huddle', 'Brings real practice examples to branch learning sessions'],
          ['l1-tracks-cadence', 'Maintains a consistent observation cadence across direct reports'],
        ],
      },
      {
        summary: 'Aligns team goals with observable skill standards.',
        indicators: [
          ['l2-connects-kpis', 'Links branch KPI goals to specific observable advisor habits'],
          ['l2-calibrates', 'Compares ratings with peer leaders to keep standards fair'],
          ['l2-spotlights', 'Spotlights strong advisor behaviors during team meetings'],
        ],
      },
      {
        summary: 'Builds a self-reinforcing culture of real-work coaching.',
        indicators: [
          [
            'l3-develops-designated',
            'Develops senior advisors as designated observers for newer peers',
          ],
          ['l3-closes-gaps', 'Targets scarce firm skills with deliberate multi-quarter plans'],
          [
            'l3-sustains-rigor',
            'Keeps feedback specific, timely, and balanced across the whole branch',
          ],
        ],
      },
      {
        summary: 'Shapes firm-wide development standards.',
        indicators: [
          [
            'l4-designs-programs',
            'Designs cross-branch coaching initiatives tied to client outcomes',
          ],
          ['l4-mentors-leaders', 'Mentors new branch leaders on observation-led development'],
          [
            'l4-stewards-catalog',
            'Contributes new observable indicators to the firm skill catalog',
          ],
        ],
      },
    ],
  },
];

export const SEED_ATTRIBUTES: ReadonlyArray<SeedAttribute> = [
  {
    slug: 'client-advisory-mastery',
    name: 'Client Advisory Mastery',
    category: 'client_craft',
    summary:
      'Leads high-trust discovery, adapts goals-based plans live, and keeps households steady through market turbulence.',
    targetRoles: ['Senior Financial Advisor', 'Lead Advisor'],
    recommendedKpis: [
      {
        name: 'Discovery-to-plan conversion rate',
        description: 'Share of discovery households adopting a formal written plan within 30 days.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 42,
        suggestedTarget: 70,
      },
      {
        name: 'Annual plan action follow-through',
        description:
          'Percentage of reviewed households completing agreed plan actions within 60 days.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 55,
        suggestedTarget: 80,
      },
    ],
    skills: [
      { slug: 'client-discovery', weight: 2, expectedLevel: 3 },
      { slug: 'goals-based-planning', weight: 2, expectedLevel: 3 },
      { slug: 'behavioral-coaching', weight: 2, expectedLevel: 3 },
    ],
  },
  {
    slug: 'fiduciary-trust-clarity',
    name: 'Fiduciary Trust & Clarity',
    category: 'trust_excellence',
    summary:
      'Earns durable client confidence through proactive fee transparency and jargon-free explanations.',
    targetRoles: ['Financial Advisor', 'Senior Financial Advisor'],
    recommendedKpis: [
      {
        name: 'Reviews opening with fee discussion',
        description: 'Percentage of annual reviews where fees and value are raised proactively.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 30,
        suggestedTarget: 85,
      },
      {
        name: 'Client plan clarity rating',
        description: 'Average post-review clarity pulse score from client households.',
        metricKind: 'rating',
        unit: '/5',
        direction: 'higher_is_better',
        suggestedBaseline: 3.8,
        suggestedTarget: 4.7,
      },
    ],
    skills: [
      { slug: 'transparency', weight: 2, expectedLevel: 3 },
      { slug: 'explaining-simply', weight: 2, expectedLevel: 3 },
    ],
  },
  {
    slug: 'book-growth-stewardship',
    name: 'Book Growth & Stewardship',
    category: 'practice_growth',
    summary:
      'Deepens multi-generational household ties, runs disciplined book reviews, and coordinates complex specialist cases.',
    targetRoles: ['Senior Financial Advisor', 'Lead Private Wealth Advisor'],
    recommendedKpis: [
      {
        name: 'Next-gen family meetings held',
        description:
          'Dedicated planning conversations with adult children or heirs of client households.',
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
    skills: [
      { slug: 'relationship-deepening', weight: 2, expectedLevel: 3 },
      { slug: 'book-stewardship', weight: 2, expectedLevel: 3 },
      { slug: 'complex-case-collaboration', weight: 1, expectedLevel: 2 },
    ],
  },
  {
    slug: 'advisory-leadership',
    name: 'Advisory Leadership',
    category: 'leadership',
    summary:
      'Builds an observation-first coaching culture that elevates advisor judgment and branch standards.',
    targetRoles: ['Branch Leader', 'Regional Director'],
    recommendedKpis: [
      {
        name: 'Monthly first-hand observations given',
        description: 'Live or reviewed advisor interactions observed and signed each month.',
        metricKind: 'number',
        unit: 'obs/mo',
        direction: 'higher_is_better',
        suggestedBaseline: 3,
        suggestedTarget: 12,
      },
      {
        name: 'Direct reports observed every 30 days',
        description: 'Percentage of direct reports observed first-hand each month.',
        metricKind: 'percentage',
        unit: '%',
        direction: 'higher_is_better',
        suggestedBaseline: 50,
        suggestedTarget: 100,
      },
    ],
    skills: [
      { slug: 'coaching-your-team', weight: 3, expectedLevel: 3 },
      { slug: 'strategic-practice-leadership', weight: 2, expectedLevel: 3 },
      { slug: 'behavioral-coaching', weight: 1, expectedLevel: 3 },
    ],
  },
];

export interface SeedTemplate {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly kind: InteractionKind;
  readonly skills: ReadonlyArray<string>;
  readonly minutes: number;
  readonly tip: string;
}

export const SEED_TEMPLATES: ReadonlyArray<SeedTemplate> = [
  {
    slug: 'discovery-meeting',
    name: 'Discovery meeting with a new client',
    description:
      'A first substantive meeting to understand what the client wants their money to do.',
    kind: 'client_meeting',
    skills: ['client-discovery', 'explaining-simply'],
    minutes: 60,
    tip: 'Watch the first ten minutes: who talks more, and what gets summarized.',
  },
  {
    slug: 'annual-review',
    name: 'Annual plan review',
    description: 'Review progress against the plan and reset priorities with the household.',
    kind: 'client_meeting',
    skills: ['goals-based-planning', 'relationship-deepening'],
    minutes: 60,
    tip: 'Listen for whether goals are re-confirmed or assumed.',
  },
  {
    slug: 'volatility-check-in',
    name: 'Market-volatility check-in call',
    description: 'Proactive call to a client likely to be anxious after a market move.',
    kind: 'client_meeting',
    skills: ['behavioral-coaching'],
    minutes: 20,
    tip: 'Notice whether emotion is acknowledged before facts.',
  },
  {
    slug: 'book-review',
    name: 'Book review with your leader',
    description: 'A structured review of the book: priorities, risks and actions.',
    kind: 'book_review',
    skills: ['book-stewardship'],
    minutes: 45,
    tip: 'Look for named clients and dated actions, not general intentions.',
  },
  {
    slug: 'fees-conversation',
    name: 'Fees and conflicts conversation',
    description: 'Explaining how you are paid and what the client gets for the fee.',
    kind: 'client_meeting',
    skills: ['transparency', 'explaining-simply'],
    minutes: 30,
    tip: 'Did the advisor raise it before being asked?',
  },
  {
    slug: 'introduction-conversation',
    name: 'Introduction conversation',
    description: 'Asking a satisfied client to introduce someone they think you could help.',
    kind: 'client_meeting',
    skills: ['relationship-deepening'],
    minutes: 15,
    tip: 'Is the ask grounded in who the advisor helps best?',
  },
  {
    slug: 'team-huddle',
    name: 'Team huddle you lead',
    description: 'A short team meeting you run to share learning or solve a problem.',
    kind: 'team_conversation',
    skills: ['coaching-your-team'],
    minutes: 30,
    tip: 'Who speaks, and does anyone leave with a specific next step?',
  },
  {
    slug: 'proposal-walkthrough',
    name: 'Walking a household through a proposal',
    description: 'Explaining a recommendation to everyone who has a say in the decision.',
    kind: 'presentation',
    skills: ['explaining-simply', 'goals-based-planning'],
    minutes: 45,
    tip: 'Watch for teach-back and for the quieter partner’s questions.',
  },
  {
    slug: 'joint-meeting',
    name: 'Joint meeting with a specialist',
    description: 'A client meeting run together with a planning, tax or lending specialist.',
    kind: 'client_meeting',
    skills: ['relationship-deepening', 'transparency'],
    minutes: 60,
    tip: 'Who leads, and how is the specialist introduced?',
  },
  {
    slug: 'next-gen-meeting',
    name: 'Meeting the next generation',
    description: 'A conversation with an adult child or heir of an existing client.',
    kind: 'client_meeting',
    skills: ['relationship-deepening', 'client-discovery'],
    minutes: 45,
    tip: 'Is the conversation about their goals, or their parents’ assets?',
  },
];
