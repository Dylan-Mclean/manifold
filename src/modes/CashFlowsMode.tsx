import { useEffect, useMemo } from 'react';
import { useStore } from '../core/store';
import { uid } from '../core/defaults';
import type { TabState } from '../core/types';
import { SERIES_COLOURS } from '../core/types';
import {
  analyseBond,
  analyseCashFlows,
  couponCount,
  npvProfile,
  periodRate,
  priceYieldCurve,
  solveYield,
  type BondAnalysis,
  type CashFlow,
  type CashFlowAnalysis,
} from '../core/finance/dcf';
import { Plot2D } from '../components/plot/Plot2D';
import { usePlot2DRef } from '../components/shell/PlotContext';
import { SandboxLayout } from '../components/sandbox/SandboxLayout';
import { AnalyticCard } from '../components/sandbox/AnalyticCard';
import type { AnalyticResult } from '../core/physics/analytic';
import {
  Button,
  Callout,
  Field,
  IconButton,
  NumberField,
  Panel,
  Row,
  SegmentedControl,
  Slider,
  Stat,
  StatList,
  Toggle,
  fmt,
} from '../components/ui/controls';
import { IconPlus, IconTrash } from '../components/ui/Icons';
import type { Layer, PlotScene } from '../plot/scene';
import { withAlpha } from '../plot/scene';
import { toCsv } from '../core/serialize';

/* Money now against money later.
 *
 * Three views, two subjects:
 *
 *   Flows — each cash flow as a pale bar, its present value as a solid one
 *     inside it, and the running total of present values as a line. Where that
 *     line ends is the NPV; where it crosses zero is the discounted payback.
 *   Profile — NPV against the discount rate. Every place the curve crosses zero
 *     is an IRR, and the chart is the honest answer to "what is the IRR?" when
 *     there is more than one.
 *   Bond — price against yield, with modified duration as the tangent at the
 *     current yield and convexity as the parabola that hugs the curve better.
 *     The gap between the tangent and the curve is the convexity, drawn.
 */

const VIEWS = [
  { value: 'flows' as const, label: 'Flows', title: 'Each cash flow and what it is worth today.' },
  { value: 'profile' as const, label: 'NPV profile', title: 'NPV against the discount rate; zeros are IRRs.' },
  { value: 'bond' as const, label: 'Bond', title: 'Price against yield, with duration and convexity.' },
];

const FREQUENCIES = [
  { value: '1', label: 'Annual' },
  { value: '2', label: '½ year' },
  { value: '4', label: 'Quarterly' },
  { value: '12', label: 'Monthly' },
];

const PERIOD_NAME: Record<number, string> = { 1: 'year', 2: 'half-year', 4: 'quarter', 12: 'month' };

const NOMINAL = '#94a3b8';
const PV = SERIES_COLOURS[0];
const CUMULATIVE = '#fbbf24';
const NEGATIVE = '#fb7185';
const PRICE = SERIES_COLOURS[1];
const TANGENT = '#fb7185';
const CONVEX = '#34d399';

function money(value: number, currency: string): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1e6) return `${sign}${currency}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e4) return `${sign}${currency}${Math.round(abs / 1000)}k`;
  return `${sign}${currency}${Math.round(abs).toLocaleString()}`;
}

const exact = (value: number, currency: string): string =>
  `${value < 0 ? '−' : ''}${currency}${Math.abs(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const pct = (value: number, digits = 3) => `${fmt(value, digits + 2)}%`;

// ------------------------------------------------------------------- framing

interface Frame {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

/** The rate range the profile covers: wide enough to show every IRR and the
 * current rate with room either side. */
function profileRange(tab: TabState, analysis: CashFlowAnalysis): [number, number] {
  const marks = [tab.cashflows.world.annualRate, ...analysis.irrsAnnual.filter((r) => r < 500)];
  const hi = Math.max(20, ...marks.map((m) => m * 1.6 + 2));
  const lo = Math.min(0, ...marks.map((m) => (m < 0 ? m * 1.4 - 2 : 0)));
  return [Math.max(-95, lo), Math.min(1000, hi)];
}

function bondRange(tab: TabState): [number, number] {
  const b = tab.cashflows.bond;
  const hi = Math.max(10, b.yieldPercent * 2 + 2, b.couponRate * 2 + 2);
  return [Math.max(-5, Math.min(0, b.yieldPercent - 2)), Math.min(100, hi)];
}

function frameFor(tab: TabState, analysis: CashFlowAnalysis): Frame {
  const cfg = tab.cashflows;
  if (cfg.view === 'flows') {
    let lo = 0;
    let hi = 0;
    for (const r of analysis.rows) {
      lo = Math.min(lo, r.amount, r.cumulativePresentValue);
      hi = Math.max(hi, r.amount, r.cumulativePresentValue);
    }
    const span = Math.max(1, hi - lo);
    // Extra room on the right for the NPV label on the last point.
    return { xMin: -0.7, xMax: Math.max(3, analysis.rows.length) + 0.6, yMin: lo - span * 0.08, yMax: hi + span * 0.14 };
  }
  if (cfg.view === 'profile') {
    const [x0, x1] = profileRange(tab, analysis);
    const curve = npvProfile(cfg.world, x0, x1, 200);
    let lo = 0;
    let hi = 0;
    for (const y of curve.ys) {
      if (!Number.isFinite(y)) continue;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const span = Math.max(1, hi - lo);
    return { xMin: x0, xMax: x1, yMin: lo - span * 0.08, yMax: hi + span * 0.12 };
  }
  const [x0, x1] = bondRange(tab);
  const top = Math.max(1, ...[x0, x1].map((y) => priceYieldCurve(cfg.bond, y, y, 1).price[0]));
  return { xMin: x0, xMax: x1, yMin: 0, yMax: top * 1.1 };
}

// ------------------------------------------------------------------- scenes

function buildScene(tab: TabState, analysis: CashFlowAnalysis, bond: BondAnalysis): PlotScene {
  const cfg = tab.cashflows;
  const layers: Layer[] = [];
  const legend: { label: string; colour: string; dashed?: boolean }[] = [];
  const unit = PERIOD_NAME[cfg.world.periodsPerYear] ?? 'period';
  let xLabel = '';
  let yLabel = '';
  let caption = analysis.message;
  let formatX: ((v: number) => string) | undefined;

  if (cfg.view === 'flows') {
    for (const r of analysis.rows) {
      layers.push({
        type: 'rect',
        x0: r.period - 0.38,
        x1: r.period + 0.38,
        y0: 0,
        y1: r.amount,
        fill: withAlpha(NOMINAL, 0.22),
        stroke: withAlpha(NOMINAL, 0.6),
      });
      layers.push({
        type: 'rect',
        x0: r.period - 0.22,
        x1: r.period + 0.22,
        y0: 0,
        y1: r.presentValue,
        fill: withAlpha(r.presentValue < 0 ? NEGATIVE : PV, 0.85),
      });
    }
    legend.push({ label: 'cash flow', colour: NOMINAL });
    legend.push({ label: 'present value', colour: PV });
    if (analysis.rows.length) {
      layers.push({
        type: 'polyline',
        xs: analysis.rows.map((r) => r.period),
        ys: analysis.rows.map((r) => r.cumulativePresentValue),
        colour: CUMULATIVE,
        width: 2.2,
      });
      layers.push({
        type: 'points',
        xs: analysis.rows.map((r) => r.period),
        ys: analysis.rows.map((r) => r.cumulativePresentValue),
        colour: CUMULATIVE,
        radius: 3,
      });
      legend.push({ label: 'running NPV', colour: CUMULATIVE });
    if (analysis.discountedPayback !== null) legend.push({ label: 'discounted payback', colour: CONVEX, dashed: true });
      const last = analysis.rows[analysis.rows.length - 1];
      layers.push({
        type: 'marker',
        x: last.period,
        y: last.cumulativePresentValue,
        colour: CUMULATIVE,
        label: `NPV ${money(analysis.npv, cfg.currency)}`,
      });
    }
    if (analysis.discountedPayback !== null) {
      layers.push({
        type: 'vline',
        x: analysis.discountedPayback,
        colour: withAlpha(CONVEX, 0.8),
        style: 'dotted',
        width: 1.4,
      });
    }
    layers.push({ type: 'hline', y: 0, colour: withAlpha('#94a3b8', 0.6), width: 1 });
    xLabel = `${unit}s from now`;
    yLabel = cfg.currency;
  } else if (cfg.view === 'profile') {
    const [x0, x1] = profileRange(tab, analysis);
    const curve = npvProfile(cfg.world, x0, x1);
    layers.push({ type: 'hline', y: 0, colour: withAlpha('#94a3b8', 0.6), width: 1 });
    layers.push({ type: 'polyline', xs: curve.xs, ys: curve.ys, colour: PV, width: 2.6 });
    legend.push({ label: 'NPV at this rate', colour: PV });
    layers.push({
      type: 'vline',
      x: cfg.world.annualRate,
      colour: withAlpha(CUMULATIVE, 0.75),
      style: 'dashed',
      width: 1.2,
    });
    // Discounting at (nearly) an IRR puts both markers on one spot; the IRR
    // label is the one worth reading there.
    const span = profileRange(tab, analysis);
    const nearIrr = analysis.irrsAnnual.some((r) => Math.abs(r - cfg.world.annualRate) < (span[1] - span[0]) * 0.03);
    layers.push({
      type: 'marker',
      x: cfg.world.annualRate,
      y: analysis.npv,
      colour: CUMULATIVE,
      label: nearIrr ? '' : `${pct(cfg.world.annualRate, 2)}: ${money(analysis.npv, cfg.currency)}`,
    });
    analysis.irrsAnnual.forEach((r, i) => {
      layers.push({
        type: 'marker',
        x: r,
        y: 0,
        colour: CONVEX,
        label: `IRR ${pct(r, 2)}`,
        offset: [8, i % 2 ? 16 : -16],
      });
    });
    xLabel = 'discount rate (% a year)';
    yLabel = `NPV (${cfg.currency})`;
    formatX = (v) => `${fmt(v, 3)}%`;
  } else {
    const [x0, x1] = bondRange(tab);
    const curve = priceYieldCurve(cfg.bond, x0, x1);
    layers.push({
      type: 'hline',
      y: cfg.bond.face,
      colour: withAlpha('#94a3b8', 0.6),
      style: 'dashed',
      width: 1,
      label: 'par',
    });
    layers.push({ type: 'polyline', xs: curve.xs, ys: curve.price, colour: PRICE, width: 2.6 });
    legend.push({ label: 'price', colour: PRICE });
    if (cfg.showDuration) {
      layers.push({ type: 'polyline', xs: curve.xs, ys: curve.tangent, colour: TANGENT, width: 1.6, style: 'dashed' });
      legend.push({ label: 'duration (tangent)', colour: TANGENT, dashed: true });
    }
    if (cfg.showConvexity) {
      layers.push({ type: 'polyline', xs: curve.xs, ys: curve.convex, colour: CONVEX, width: 1.6, style: 'dotted' });
      legend.push({ label: 'duration + convexity', colour: CONVEX, dashed: true });
    }
    layers.push({
      type: 'marker',
      x: cfg.bond.yieldPercent,
      y: bond.price,
      colour: CUMULATIVE,
      label: `${pct(cfg.bond.yieldPercent, 2)}: ${fmt(bond.price, 5)}`,
    });
    xLabel = 'yield to maturity (% a year)';
    yLabel = `price (${cfg.currency})`;
    formatX = (v) => `${fmt(v, 3)}%`;
    caption = `${bond.coupons} coupons of ${exact(bond.coupon, cfg.currency)}, priced on a coupon date.`;
  }

  return {
    viewport: tab.viewport,
    layers,
    showGrid: tab.showGrid,
    showMinorGrid: tab.showMinorGrid,
    showAxes: tab.showAxes,
    xLabel,
    yLabel,
    formatX,
    formatY: (v) => money(v, cfg.currency),
    legend,
    caption,
  };
}

// -------------------------------------------------------------------- panel

export function CashFlowsPanel({ tab }: { tab: TabState }) {
  const cfg = tab.cashflows;
  const setCashFlows = useStore((s) => s.setCashFlows);
  const commit = useStore((s) => s.commit);

  const setWorld = (patch: Partial<typeof cfg.world>) => setCashFlows({ world: { ...cfg.world, ...patch } });
  const setBond = (patch: Partial<typeof cfg.bond>) => setCashFlows({ bond: { ...cfg.bond, ...patch } });
  const patchFlow = (id: string, patch: Partial<CashFlow>) =>
    setWorld({ flows: cfg.world.flows.map((f) => (f.id === id ? { ...f, ...patch } : f)) });

  const unit = PERIOD_NAME[cfg.world.periodsPerYear] ?? 'period';
  const bond = analyseBond(cfg.bond);

  return (
    <>
      <Panel title="View">
        <SegmentedControl size="sm" value={cfg.view} onChange={(view) => setCashFlows({ view })} options={VIEWS} />
      </Panel>

      {cfg.view !== 'bond' ? (
        <>
          <Panel title="Discount rate">
            <Field
              label={
                cfg.world.periodsPerYear > 1
                  ? `${pct(cfg.world.annualRate, 2)} a year — ${pct(
                      periodRate(cfg.world.annualRate, cfg.world.periodsPerYear, cfg.world.conversion) * 100,
                      3,
                    )} a ${unit}`
                  : `${pct(cfg.world.annualRate, 2)} a year`
              }
            >
              <Slider
                value={cfg.world.annualRate}
                min={0}
                max={40}
                step={0.05}
                onChange={(annualRate) => setWorld({ annualRate })}
              />
            </Field>
            <div data-testid="cf-rate">
              <NumberField
                value={cfg.world.annualRate}
                min={-99}
                max={1000}
                step={0.25}
                suffix="%"
                onChange={(annualRate) => {
                  commit();
                  setWorld({ annualRate });
                }}
              />
            </div>
            <Field label="One period is">
              <SegmentedControl
                size="sm"
                value={String(cfg.world.periodsPerYear)}
                onChange={(v) => {
                  commit();
                  setWorld({ periodsPerYear: Number(v) });
                }}
                options={FREQUENCIES}
              />
            </Field>
            {cfg.world.periodsPerYear > 1 && (
              <Field
                label="The annual rate means"
                hint="Effective: compounding the per-period rate gives the annual one. Nominal: the annual rate is divided by the number of periods."
              >
                <SegmentedControl
                  size="sm"
                  value={cfg.world.conversion}
                  onChange={(conversion) => {
                    commit();
                    setWorld({ conversion });
                  }}
                  options={[
                    { value: 'effective', label: 'effective' },
                    { value: 'nominal', label: 'nominal ÷ periods' },
                  ]}
                />
              </Field>
            )}
          </Panel>

          <Panel title="Cash flows">
            <div className="pb-1 text-2xs text-ink-faint">
              Positive is money in, negative is money out. Each flow lands at the end of its {unit}; the first is now.
            </div>
            <div className="space-y-1.5" data-testid="cf-flows">
              {cfg.world.flows.map((f, i) => (
                <Row key={f.id}>
                  <div className="w-14 shrink-0 text-2xs text-ink-faint">{i === 0 ? 'Now' : `${unit} ${i}`}</div>
                  <div className="flex-1">
                    <NumberField
                      value={f.amount}
                      step={100}
                      onChange={(amount) => {
                        commit();
                        patchFlow(f.id, { amount });
                      }}
                    />
                  </div>
                  {cfg.world.flows.length > 1 && (
                    <IconButton
                      title="Remove this flow"
                      onClick={() => {
                        commit();
                        setWorld({ flows: cfg.world.flows.filter((x) => x.id !== f.id) });
                      }}
                    >
                      <IconTrash />
                    </IconButton>
                  )}
                </Row>
              ))}
            </div>
            <Button
              testId="cf-add"
              onClick={() => {
                commit();
                // A new period repeats the last flow, which is what a run of
                // equal inflows needs and is easy to change otherwise.
                const last = cfg.world.flows[cfg.world.flows.length - 1];
                setWorld({ flows: [...cfg.world.flows, { id: uid('cf'), amount: last?.amount ?? 0, label: '' }] });
              }}
            >
              <IconPlus /> Add a {unit}
            </Button>
          </Panel>
        </>
      ) : (
        <>
          <Panel title="The bond">
            <Field label={`Face value — ${exact(cfg.bond.face, cfg.currency)}`}>
              <NumberField
                value={cfg.bond.face}
                min={0}
                step={100}
                onChange={(face) => {
                  commit();
                  setBond({ face });
                }}
              />
            </Field>
            <Field label={`Coupon — ${pct(cfg.bond.couponRate, 2)} a year`}>
              <Slider
                value={cfg.bond.couponRate}
                min={0}
                max={15}
                step={0.05}
                onChange={(couponRate) => setBond({ couponRate })}
              />
            </Field>
            <div data-testid="bond-coupon">
              <NumberField
                value={cfg.bond.couponRate}
                min={0}
                max={100}
                step={0.125}
                suffix="%"
                onChange={(couponRate) => {
                  commit();
                  setBond({ couponRate });
                }}
              />
            </div>
            <Field label="Paid">
              <SegmentedControl
                size="sm"
                value={String(cfg.bond.frequency)}
                onChange={(v) => {
                  commit();
                  setBond({ frequency: Number(v) });
                }}
                options={FREQUENCIES}
              />
            </Field>
            <Field label={`Matures in ${fmt(cfg.bond.years, 4)} years — ${couponCount(cfg.bond)} coupons`}>
              <Slider value={cfg.bond.years} min={0.5} max={50} step={0.5} onChange={(years) => setBond({ years })} />
            </Field>
            <div data-testid="bond-years">
              <NumberField
                value={cfg.bond.years}
                min={0}
                max={100}
                step={1}
                onChange={(years) => {
                  commit();
                  setBond({ years });
                }}
              />
            </div>
          </Panel>

          <Panel title="Market">
            <Field
              label={`Yield — ${pct(cfg.bond.yieldPercent, 3)} a year`}
              hint="Quoted at the coupon frequency, as bond markets do: 5% on a half-yearly bond is 2.5% a half-year."
            >
              <Slider
                value={cfg.bond.yieldPercent}
                min={0}
                max={20}
                step={0.01}
                onChange={(yieldPercent) => setBond({ yieldPercent })}
              />
            </Field>
            <div data-testid="bond-yield">
              <NumberField
                value={cfg.bond.yieldPercent}
                min={-40}
                max={100}
                step={0.05}
                suffix="%"
                onChange={(yieldPercent) => {
                  commit();
                  setBond({ yieldPercent });
                }}
              />
            </div>
            {/* The same fact run backwards: type the price the market is
                paying and read off the yield it implies. */}
            <Field label="Or set the price, and solve for the yield">
              <div data-testid="bond-price">
                <NumberField
                  value={Number(bond.price.toFixed(4))}
                  min={0}
                  step={0.5}
                  precision={4}
                  onChange={(price) => {
                    const y = solveYield(cfg.bond, price);
                    if (y === null) return;
                    commit();
                    setBond({ yieldPercent: y });
                  }}
                />
              </div>
            </Field>
          </Panel>

          <Panel title="Marks">
            <Toggle
              label="Duration tangent"
              checked={cfg.showDuration}
              onChange={(showDuration) => setCashFlows({ showDuration })}
            />
            <Toggle
              label="Convexity correction"
              checked={cfg.showConvexity}
              onChange={(showConvexity) => setCashFlows({ showConvexity })}
            />
          </Panel>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ surface

export function CashFlowsSurface({ tab }: { tab: TabState }) {
  const cfg = tab.cashflows;
  const setViewport = useStore((s) => s.setViewport);
  const fitViewport = useStore((s) => s.fitViewport);
  const plotRef = usePlot2DRef();

  const analysis = useMemo(() => analyseCashFlows(cfg.world), [cfg.world]);
  const bond = useMemo(() => analyseBond(cfg.bond), [cfg.bond]);
  const scene = useMemo(() => buildScene(tab, analysis, bond), [tab, analysis, bond]);

  /* Reframed when the shape of the answer changes, not on every slider tick:
   * the frame is rounded so that dragging the rate a little does not make the
   * axes jitter under the cursor. */
  const frame = useMemo(() => frameFor(tab, analysis), [tab, analysis]);
  const round = (v: number) => Number(v.toPrecision(2));
  const frameKey = `${cfg.view}|${round(frame.xMin)}|${round(frame.xMax)}|${round(frame.yMin)}|${round(frame.yMax)}`;
  useEffect(() => {
    fitViewport(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey]);

  const unit = PERIOD_NAME[cfg.world.periodsPerYear] ?? 'period';

  return (
    <SandboxLayout
      storageKey="cashflows"
      canvas={
        <div className="h-full w-full">
          <Plot2D
            ref={plotRef}
            scene={scene}
            onViewportChange={setViewport}
            readout={(x, y) =>
              cfg.view === 'flows'
                ? `${unit} ${Math.round(x)}\n${money(y, cfg.currency)}`
                : `${fmt(x, 4)}%\n${money(y, cfg.currency)}`
            }
          />
        </div>
      }
      instruments={
        <>
          {cfg.view === 'bond' ? (
            <BondReadout tab={tab} bond={bond} />
          ) : (
            <FlowsReadout tab={tab} analysis={analysis} />
          )}
          <AnalyticCard result={cfg.view === 'bond' ? analyseBondCard() : analyseFlowsCard(tab)} />
        </>
      }
    />
  );
}

function FlowsReadout({ tab, analysis }: { tab: TabState; analysis: CashFlowAnalysis }) {
  const cfg = tab.cashflows;
  const unit = PERIOD_NAME[cfg.world.periodsPerYear] ?? 'period';
  const irrLabel =
    analysis.irrsAnnual.length === 0
      ? 'none'
      : analysis.irrsAnnual.map((r) => pct(r, 3)).join(', ');
  return (
    <div className="border-b border-edge px-3 py-2.5">
      <StatList>
        <Stat label="NPV" value={exact(analysis.npv, cfg.currency)} emphasis />
        <Stat label={analysis.irrsAnnual.length > 1 ? 'IRRs' : 'IRR'} value={irrLabel} emphasis />
        {cfg.world.periodsPerYear > 1 && analysis.irrs.length > 0 && (
          <Stat label={`IRR a ${unit}`} value={analysis.irrs.map((r) => pct(r * 100, 3)).join(', ')} />
        )}
        {analysis.profitabilityIndex !== null && (
          <Stat label="Profitability index" value={fmt(analysis.profitabilityIndex, 4)} />
        )}
        <Stat
          label="Payback"
          value={analysis.payback === null ? 'never' : `${fmt(analysis.payback, 3)} ${unit}s`}
        />
        <Stat
          label="Discounted payback"
          value={analysis.discountedPayback === null ? 'never' : `${fmt(analysis.discountedPayback, 3)} ${unit}s`}
        />
      </StatList>
      {(analysis.irrs.length !== 1 || analysis.signChanges > 1) && (
        <div className="pt-2">
          <Callout kind="warn">{analysis.message}</Callout>
        </div>
      )}
    </div>
  );
}

function BondReadout({ tab, bond }: { tab: TabState; bond: BondAnalysis }) {
  const cfg = tab.cashflows;
  const premium = bond.price > cfg.bond.face + 1e-9 ? 'premium' : bond.price < cfg.bond.face - 1e-9 ? 'discount' : 'par';
  return (
    <div className="border-b border-edge px-3 py-2.5">
      <StatList>
        <Stat label="Price" value={exact(bond.price, cfg.currency)} emphasis />
        <Stat label="Per 100 of face" value={fmt(bond.pricePercent, 6)} />
        <Stat label="Trades at" value={premium} />
        <Stat label="Macaulay duration" value={`${fmt(bond.macaulay, 5)} years`} emphasis />
        <Stat label="Modified duration" value={fmt(bond.modified, 5)} emphasis />
        <Stat label="Convexity" value={fmt(bond.convexity, 5)} />
        {/* Four places: a basis point on a £100 bond is pennies, and two
            decimals would round most of the information away. */}
        <Stat label="DV01" value={`${cfg.currency}${bond.dv01.toFixed(4)}`} />
        <Stat label="Current yield" value={pct(bond.currentYield, 3)} />
      </StatList>
    </div>
  );
}

function analyseFlowsCard(tab: TabState): AnalyticResult {
  const multi = tab.cashflows.world.periodsPerYear > 1;
  return {
    title: 'Discounting',
    equations: [
      String.raw`\mathrm{NPV}(r) = \sum_{t=0}^{N} \frac{C_t}{(1+r)^t}`,
      String.raw`\mathrm{NPV}(\mathrm{IRR}) = 0`,
      multi
        ? String.raw`r = (1+R)^{1/m} - 1 \ \text{(effective)}, \qquad r = R/m \ \text{(nominal)}`
        : String.raw`\mathrm{PI} = \frac{\sum \mathrm{PV}^{+}}{\sum \lvert \mathrm{PV}^{-} \rvert}`,
    ],
    quantities: [],
    overlay: null,
    caveat:
      'There is no formula for the IRR beyond a couple of periods. It is found by scanning NPV across rates from −99% to +1000% a period for every sign change and bisecting each one, so a project with two IRRs shows both rather than whichever a solver happened to find first.',
  };
}

function analyseBondCard(): AnalyticResult {
  return {
    title: 'Price, duration and convexity',
    equations: [
      String.raw`P(y) = \sum_{k=1}^{n} \frac{c}{(1+y/f)^k} + \frac{F}{(1+y/f)^n}`,
      String.raw`D_{\mathrm{mac}} = \frac{1}{P f}\sum_{k} k\,\mathrm{PV}_k, \qquad D_{\mathrm{mod}} = \frac{D_{\mathrm{mac}}}{1+y/f}`,
      String.raw`\frac{\Delta P}{P} \approx -D_{\mathrm{mod}}\,\Delta y + \tfrac12 C\,(\Delta y)^2`,
    ],
    quantities: [],
    overlay: null,
    caveat:
      'Priced on a coupon date, so the price shown is both clean and dirty — there is no accrued interest to separate. The tangent is what duration alone predicts; the gap between it and the curve is convexity, which always works in the holder’s favour for a plain bond.',
  };
}

export function cashFlowsCsv(tab: TabState): string | null {
  const cfg = tab.cashflows;
  if (cfg.view === 'bond') {
    const [x0, x1] = bondRange(tab);
    const curve = priceYieldCurve(cfg.bond, x0, x1, 100);
    return toCsv(
      ['yield_percent', 'price', 'duration_estimate', 'duration_convexity_estimate'],
      Array.from(curve.xs, (x, i) => [x, curve.price[i], curve.tangent[i], curve.convex[i]]),
    );
  }
  const analysis = analyseCashFlows(cfg.world);
  if (!analysis.rows.length) return null;
  return toCsv(
    ['period', 'years', 'cash_flow', 'discount_factor', 'present_value', 'cumulative', 'cumulative_present_value'],
    analysis.rows.map((r) => [
      r.period,
      r.years,
      r.amount,
      r.discountFactor,
      r.presentValue,
      r.cumulative,
      r.cumulativePresentValue,
    ]),
  );
}
