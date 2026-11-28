import type { AttributeCard, PlanBlueprint, SkillCard } from '@repo/api';
import {
  PLAN_TIER_CONFIG,
  type ActivityTaskKind,
  type AttributeId,
  type IsoDate,
  type KpiDirection,
  type KpiMetricKind,
  type KpiTemplate,
  type Level,
  type PlanSkillRole,
  type PlanTier,
  type SkillId,
} from '@repo/domain';
import { addDaysIso, todayIso } from '@/lib/format.ts';

/**
 * The plan builder's working draft and the pure transitions on it. Kept free of React so
 * the rules for switching tiers, applying blueprints and picking skills read in one place.
 */

export interface DraftSkill {
  readonly skillId: SkillId;
  readonly role: PlanSkillRole;
  readonly targetLevel: Level;
}

export interface DraftKpi {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly metricKind: KpiMetricKind;
  readonly unit: string;
  readonly direction: KpiDirection;
  readonly baselineValue: string;
  readonly targetValue: string;
}

export interface DraftTask {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly taskKind: ActivityTaskKind;
  readonly dueOn: string;
  readonly targetSkillIds: ReadonlyArray<SkillId>;
}

export interface PlanDraft {
  readonly tier: PlanTier;
  readonly title: string;
  readonly intent: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly targetRole: string;
  readonly attributeIds: ReadonlyArray<AttributeId>;
  readonly skills: ReadonlyArray<DraftSkill>;
  readonly kpis: ReadonlyArray<DraftKpi>;
  readonly tasks: ReadonlyArray<DraftTask>;
}

export type UpdateDraft = (update: (draft: PlanDraft) => PlanDraft) => void;

export const TASK_KIND_LABEL: Record<ActivityTaskKind, string> = {
  practice: 'Practice task',
  observable_work: 'Observable client work',
  milestone: 'Milestone check-in',
};

export const METRIC_UNIT_DEFAULT: Record<KpiMetricKind, string> = {
  percentage: '%',
  number: 'count',
  currency: '$',
  rating: 'score',
  duration_days: 'days',
};

export const initialDraft = (opts: {
  readonly tier: PlanTier;
  readonly skillId?: string | undefined;
  readonly attributeId?: string | undefined;
}): PlanDraft => ({
  tier: opts.tier,
  title: '',
  intent: '',
  periodStart: todayIso(),
  periodEnd: addDaysIso(PLAN_TIER_CONFIG[opts.tier].defaultDays),
  targetRole: '',
  attributeIds: opts.attributeId ? [opts.attributeId as AttributeId] : [],
  skills: opts.skillId
    ? [{ skillId: opts.skillId as SkillId, role: 'primary', targetLevel: 3 }]
    : [],
  kpis: [],
  tasks: [],
});

export const makeDraftKpiFromTemplate = (t: KpiTemplate, idx: number): DraftKpi => ({
  key: `kpi-${idx}-${t.name}`,
  name: t.name,
  description: t.description ?? '',
  metricKind: t.metricKind,
  unit: t.unit,
  direction: t.direction,
  baselineValue: String(t.suggestedBaseline ?? 0),
  targetValue: String(t.suggestedTarget ?? 100),
});

export const blankKpi = (): DraftKpi => ({
  key: `custom-kpi-${Date.now()}`,
  name: '',
  description: '',
  metricKind: 'percentage',
  unit: '%',
  direction: 'higher_is_better',
  baselineValue: '0',
  targetValue: '100',
});

/** KPIs with a usable name; the rest are ignored on submit. */
export const namedKpis = (kpis: ReadonlyArray<DraftKpi>) =>
  kpis.filter((k) => k.name.trim().length >= 2);

const primaryOf = (skills: ReadonlyArray<DraftSkill>) =>
  skills.find((s) => s.role === 'primary') ?? skills[0];

/** Narrow the draft to what the next tier allows. */
export const switchTier = (draft: PlanDraft, next: PlanTier): PlanDraft => {
  const base = {
    ...draft,
    tier: next,
    periodEnd: addDaysIso(PLAN_TIER_CONFIG[next].defaultDays),
  };
  const primary = primaryOf(draft.skills);
  if (next === 'point_in_time') {
    return {
      ...base,
      skills: primary ? [{ ...primary, role: 'primary' }] : [],
      attributeIds: [],
      kpis: [],
    };
  }
  if (next === 'tactical') {
    const secondaries = draft.skills
      .filter((s) => s.skillId !== primary?.skillId)
      .slice(0, 2)
      .map((s) => ({ ...s, role: 'secondary' as const }));
    return { ...base, skills: primary ? [{ ...primary, role: 'primary' }, ...secondaries] : [] };
  }
  return base;
};

export const draftFromBlueprint = (bp: PlanBlueprint): PlanDraft => ({
  tier: bp.tier,
  title: bp.title,
  intent: bp.intent,
  periodStart: todayIso(),
  periodEnd: addDaysIso(bp.durationDays),
  targetRole: bp.targetRole ?? '',
  attributeIds: bp.attributes.map((a) => a.id),
  skills: bp.skills.map((s) => ({
    skillId: s.skill.id,
    role: s.role,
    targetLevel: s.targetLevel,
  })),
  kpis: bp.starterKpis.map((k, idx) => makeDraftKpiFromTemplate(k, idx)),
  tasks: bp.starterTasks.map((t, idx) => ({
    key: `bp-task-${idx}`,
    title: t.title,
    description: t.description,
    taskKind: t.taskKind,
    dueOn: addDaysIso(Math.max(2, Math.min(bp.durationDays, t.offsetDays))),
    targetSkillIds: t.targetSkillIds,
  })),
});

export const toggleSkill = (draft: PlanDraft, skill: SkillCard): PlanDraft => {
  const existing = draft.skills.find((s) => s.skillId === skill.id);
  if (existing) {
    const remaining = draft.skills.filter((s) => s.skillId !== skill.id);
    const [first, ...rest] = remaining;
    if (existing.role === 'primary' && first) {
      return { ...draft, skills: [{ ...first, role: 'primary' }, ...rest] };
    }
    return { ...draft, skills: remaining };
  }

  if (draft.tier === 'point_in_time') {
    return {
      ...draft,
      skills: [{ skillId: skill.id, role: 'primary', targetLevel: 3 }],
      title: draft.title.trim() ? draft.title : `Sharpen ${skill.name}`,
    };
  }

  if (draft.skills.length >= PLAN_TIER_CONFIG[draft.tier].maxTotalSkills) return draft;
  const role: PlanSkillRole = draft.skills.some((s) => s.role === 'primary')
    ? 'secondary'
    : 'primary';
  return { ...draft, skills: [...draft.skills, { skillId: skill.id, role, targetLevel: 3 }] };
};

/** Toggle an attribute; adding one also pulls in its skills up to the tier's limit. */
export const toggleAttribute = (draft: PlanDraft, attr: AttributeCard): PlanDraft => {
  if (draft.attributeIds.includes(attr.id)) {
    return { ...draft, attributeIds: draft.attributeIds.filter((id) => id !== attr.id) };
  }
  const cfg = PLAN_TIER_CONFIG[draft.tier];
  if (draft.attributeIds.length >= cfg.maxAttributes) return draft;

  const nextSkills = [...draft.skills];
  for (const s of attr.skills) {
    if (nextSkills.length >= cfg.maxTotalSkills) break;
    if (nextSkills.some((x) => x.skillId === s.id)) continue;
    const primaryCount = nextSkills.filter((x) => x.role === 'primary').length;
    nextSkills.push({
      skillId: s.id,
      role: primaryCount === 0 ? 'primary' : 'secondary',
      targetLevel: 3,
    });
  }
  const firstRole = attr.targetRoles[0];
  return {
    ...draft,
    attributeIds: [...draft.attributeIds, attr.id],
    title: draft.title.trim() ? draft.title : `Build ${attr.name}`,
    targetRole: !draft.targetRole.trim() && firstRole ? firstRole : draft.targetRole,
    skills: nextSkills,
  };
};

export const updateSkill = (
  draft: PlanDraft,
  skillId: SkillId,
  patch: Partial<Omit<DraftSkill, 'skillId'>>,
): PlanDraft => ({
  ...draft,
  skills: draft.skills.map((x) => (x.skillId === skillId ? { ...x, ...patch } : x)),
});

export const updateKpi = (
  draft: PlanDraft,
  key: string,
  patch: Partial<Omit<DraftKpi, 'key'>>,
): PlanDraft => ({
  ...draft,
  kpis: draft.kpis.map((x) => (x.key === key ? { ...x, ...patch } : x)),
});

/** Default plan title when the owner leaves it blank. */
export const suggestedTitle = (
  draft: PlanDraft,
  attributes: ReadonlyArray<AttributeCard>,
  skills: ReadonlyArray<SkillCard>,
  tierLabel: string,
) => {
  if (draft.title.trim()) return draft.title.trim();
  const firstAttributeId = draft.attributeIds[0];
  if (draft.tier === 'strategic' && firstAttributeId) {
    const attr = attributes.find((a) => a.id === firstAttributeId);
    if (attr) return `Grow ${attr.name}`;
  }
  const primary = primaryOf(draft.skills);
  const primarySkill = primary ? skills.find((s) => s.id === primary.skillId) : null;
  if (primarySkill) {
    return draft.tier === 'point_in_time'
      ? `${primarySkill.name} sprint`
      : `Advance ${primarySkill.name}`;
  }
  return `${tierLabel} development plan`;
};

/** The atomic `POST /plans` payload for a finished draft. */
export const createPlanPayload = (draft: PlanDraft, title: string) => {
  const fallbackSkillIds = draft.skills.slice(0, 1).map((s) => s.skillId);
  return {
    tier: draft.tier,
    title,
    intent: draft.intent.trim(),
    periodStart: draft.periodStart as IsoDate,
    periodEnd: draft.periodEnd as IsoDate,
    targetRole: draft.targetRole.trim() || null,
    attributeIds: [...draft.attributeIds],
    skills: draft.skills.map((s) => ({
      skillId: s.skillId,
      role: s.role,
      targetLevel: s.targetLevel,
    })),
    initialActivities: draft.tasks
      .filter((t) => t.title.trim().length > 0)
      .map((t) => ({
        templateId: null,
        title: t.title.trim(),
        description: t.description.trim(),
        taskKind: t.taskKind,
        targetSkillIds:
          t.targetSkillIds.length > 0 ? t.targetSkillIds.slice(0, 3) : [...fallbackSkillIds],
        dueOn: (t.dueOn || null) as IsoDate | null,
        intendedObserverId: null,
        intendedMode: null,
      })),
    initialKpis: namedKpis(draft.kpis).map((k) => ({
      name: k.name.trim(),
      description: k.description.trim(),
      metricKind: k.metricKind,
      unit: k.unit.trim() || METRIC_UNIT_DEFAULT[k.metricKind],
      direction: k.direction,
      baselineValue: Number(k.baselineValue) || 0,
      targetValue: Number(k.targetValue) || 0,
    })),
    startActive: true,
  };
};
