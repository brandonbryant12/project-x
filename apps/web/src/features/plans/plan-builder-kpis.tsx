import type { AttributeCard, SkillCard } from '@repo/api';
import {
  KPI_DIRECTIONS,
  KPI_METRIC_KINDS,
  PLAN_TIER_CONFIG,
  type KpiDirection,
  type KpiMetricKind,
  type KpiTemplate,
} from '@repo/domain';
import { Button, Card, Field, Input, Label, NativeSelect } from '@repo/ui';
import { CheckIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useMemo } from 'react';
import {
  blankKpi,
  makeDraftKpiFromTemplate,
  METRIC_UNIT_DEFAULT,
  updateKpi,
  type DraftKpi,
  type PlanDraft,
  type UpdateDraft,
} from './plan-draft.ts';

/** KPI templates recommended by the draft's attributes and skills, first mention wins. */
const useSuggestedKpis = (
  draft: PlanDraft,
  skills: ReadonlyArray<SkillCard>,
  attributes: ReadonlyArray<AttributeCard>,
) =>
  useMemo(() => {
    const fromAttrs = attributes
      .filter((a) => draft.attributeIds.includes(a.id))
      .flatMap((a) => a.recommendedKpis);
    const fromSkills = skills
      .filter((s) => draft.skills.some((sel) => sel.skillId === s.id))
      .flatMap((s) => s.suggestedKpis);
    const seen = new Set<string>();
    return [...fromAttrs, ...fromSkills].filter((k) => {
      if (seen.has(k.name)) return false;
      seen.add(k.name);
      return true;
    });
  }, [attributes, draft.attributeIds, skills, draft.skills]);

const KpiEditorRow = ({
  kpi,
  update,
}: {
  readonly kpi: DraftKpi;
  readonly update: UpdateDraft;
}) => {
  const patch = (p: Partial<Omit<DraftKpi, 'key'>>) => update((d) => updateKpi(d, kpi.key, p));
  return (
    <div className="grid gap-3 p-4">
      <div className="flex items-center gap-2">
        <Input
          aria-label="KPI name"
          placeholder="e.g. Discovery-to-plan conversion"
          value={kpi.name}
          onChange={(e) => patch({ name: e.target.value })}
          className="flex-1"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Remove KPI"
          onClick={() => update((d) => ({ ...d, kpis: d.kpis.filter((x) => x.key !== kpi.key) }))}
        >
          <Trash2Icon />
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field>
          <Label>Metric type</Label>
          <NativeSelect
            value={kpi.metricKind}
            onChange={(e) => {
              const metricKind = e.target.value as KpiMetricKind;
              patch({ metricKind, unit: METRIC_UNIT_DEFAULT[metricKind] });
            }}
          >
            {KPI_METRIC_KINDS.map((mk) => (
              <option key={mk} value={mk}>
                {mk.replace('_', ' ')}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <Label>Direction</Label>
          <NativeSelect
            value={kpi.direction}
            onChange={(e) => patch({ direction: e.target.value as KpiDirection })}
          >
            {KPI_DIRECTIONS.map((d) => (
              <option key={d} value={d}>
                {d === 'higher_is_better' ? 'Higher is better' : 'Lower is better'}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <Label>Baseline ({kpi.unit})</Label>
          <Input
            type="number"
            step="any"
            value={kpi.baselineValue}
            onChange={(e) => patch({ baselineValue: e.target.value })}
          />
        </Field>
        <Field>
          <Label>Target ({kpi.unit})</Label>
          <Input
            type="number"
            step="any"
            value={kpi.targetValue}
            onChange={(e) => patch({ targetValue: e.target.value })}
          />
        </Field>
      </div>
    </div>
  );
};

/** Measurable KPIs for Tactical and Strategic plans: suggested templates or custom metrics. */
export const KpiBuilder = ({
  draft,
  update,
  skills,
  attributes,
}: {
  readonly draft: PlanDraft;
  readonly update: UpdateDraft;
  readonly skills: ReadonlyArray<SkillCard>;
  readonly attributes: ReadonlyArray<AttributeCard>;
}) => {
  const maxKpis = PLAN_TIER_CONFIG[draft.tier].maxKpis;
  const suggested = useSuggestedKpis(draft, skills, attributes);
  const full = draft.kpis.length >= maxKpis;

  const addFromTemplate = (tpl: KpiTemplate) =>
    update((d) => {
      if (d.kpis.length >= maxKpis || d.kpis.some((k) => k.name === tpl.name)) return d;
      return { ...d, kpis: [...d.kpis, makeDraftKpiFromTemplate(tpl, d.kpis.length)] };
    });
  const addBlank = () =>
    update((d) => (d.kpis.length >= maxKpis ? d : { ...d, kpis: [...d.kpis, blankKpi()] }));

  return (
    <section className="grid gap-3" aria-labelledby="kpi-builder-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="kpi-builder-heading" className="font-display text-heading font-semibold text-ink">
            Measurable KPIs
          </h2>
          <p className="text-body text-ink-2">
            Define baseline and target metrics to measure real progress across your plan.
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" disabled={full} onClick={addBlank}>
          <PlusIcon /> Add custom KPI
        </Button>
      </div>

      {suggested.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink-3">Suggested for your selection:</span>
          {suggested.slice(0, 4).map((tpl) => {
            const already = draft.kpis.some((k) => k.name === tpl.name);
            return (
              <Button
                key={tpl.name}
                type="button"
                size="sm"
                variant={already ? 'soft' : 'secondary'}
                disabled={already || full}
                onClick={() => addFromTemplate(tpl)}
              >
                {already ? <CheckIcon /> : <PlusIcon />} {tpl.name}
              </Button>
            );
          })}
        </div>
      ) : null}

      {draft.kpis.length > 0 ? (
        <Card className="divide-y divide-line">
          {draft.kpis.map((kpi) => (
            <KpiEditorRow key={kpi.key} kpi={kpi} update={update} />
          ))}
        </Card>
      ) : null}
    </section>
  );
};
