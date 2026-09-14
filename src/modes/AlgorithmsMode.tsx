import { useMemo } from 'react';
import { useStore } from '../core/store';
import type { TabState } from '../core/types';
import { SERIES_COLOURS } from '../core/types';
import {
  ALGORITHM_BY_ID,
  algorithmsIn,
  datasetFor,
  FAMILIES,
  FAMILY_BY_ID,
  fitScale,
  LANGUAGES,
  listing,
  type Algorithm,
  type Family,
  type Language,
} from '../core/cs/algorithms';
import { ARRAY_SHAPES, INF, makeGraph } from '../core/cs/datasets';
import { measure, trace, type Frame, type Trace } from '../core/cs/trace';
import { describeFit, fit } from '../core/cs/complexity';
import type { Value } from '../core/cs/pylite';
import { Plot2D } from '../components/plot/Plot2D';
import { usePlot2DRef } from '../components/shell/PlotContext';
import { SandboxLayout } from '../components/sandbox/SandboxLayout';
import {
  Button,
  Callout,
  Collapsible,
  Field,
  NumberField,
  Row,
  Select,
  Slider,
  Stat,
  StatList,
  Toggle,
  fmt,
} from '../components/ui/controls';
import type { Layer, PlotScene } from '../plot/scene';
import { withAlpha } from '../plot/scene';
import { toCsv } from '../core/serialize';

/* Algorithms, one operation at a time.
 *
 * Three panes, and the division is the argument the mode is making. On the left
 * is the code — the actual text that runs, editable, in whichever of five
 * languages you want to read it in. In the middle is what that code is doing to
 * the data, scrubbable. On the right is what it costs, both as the analysis a
 * textbook would give and as a curve fitted to measurements of this very
 * program. A claim, a demonstration and a check, side by side.
 *
 * The clock is the tab's own timeline, so play, pause, scrub and speed all come
 * from the shell rather than being rebuilt here. Its `t` runs 0…tMax and is
 * mapped onto the frame list, which means a long trace and a short one both
 * play in the same wall-clock time — the right behaviour when the point is to
 * compare two algorithms on the same data.
 */

const SETTLED = '#38bdf8';
const FRONTIER = '#fbbf24';
const ROUTE = '#34d399';
const PROBE = '#f472b6';
const PLAIN = '#64748b';
const MEASURED = SERIES_COLOURS[0];
const THEORY = '#94a3b8';

/** Sizes the complexity fit is measured at. Doubling, so log-log is evenly spaced. */
const SIZES = [8, 16, 32, 64, 128, 256];
/** Pathfinding is Θ(V²) at best here, so it stops earlier to stay interactive. */
const PATH_SIZES = [8, 16, 32, 64, 128];

function sourceOf(tab: TabState): string {
  const cfg = tab.algorithms;
  if (cfg.source.trim()) return cfg.source;
  return ALGORITHM_BY_ID.get(cfg.algorithmId)?.python ?? '';
}

function currentAlgorithm(tab: TabState): Algorithm | null {
  return ALGORITHM_BY_ID.get(tab.algorithms.algorithmId) ?? null;
}

// ------------------------------------------------------------------- running

interface RunState {
  trace: Trace;
  frames: Frame[];
  dataset: ReturnType<typeof datasetFor>;
}

function useRun(tab: TabState): RunState {
  const cfg = tab.algorithms;
  const source = sourceOf(tab);
  return useMemo(() => {
    const family = FAMILY_BY_ID.get(cfg.family) ?? FAMILIES[0];
    const dataset = datasetFor(cfg.family, cfg.size, cfg.shape, cfg.seed);
    const result = trace(source, {
      globals: dataset.globals,
      observe: family.observe,
      watch: family.watch,
      // Enough to animate a quadratic sort of forty elements without the
      // timeline stopping half way, and few enough to scrub smoothly.
      maxFrames: 9000,
    });
    return { trace: result, frames: result.frames, dataset };
  }, [source, cfg.family, cfg.size, cfg.shape, cfg.seed]);
}

/** Where on the timeline we are, as an index into the frames. */
function frameIndex(tab: TabState, count: number): number {
  if (count <= 1) return 0;
  const span = Math.max(1e-9, tab.timeline.tMax - tab.timeline.tMin);
  const fraction = (tab.timeline.t - tab.timeline.tMin) / span;
  return Math.max(0, Math.min(count - 1, Math.round(fraction * (count - 1))));
}

const numbers = (v: Value | undefined): number[] =>
  Array.isArray(v) ? v.map((x) => (typeof x === 'number' ? x : NaN)) : [];

// ------------------------------------------------------------------- scenes

/** Bars, one per element, coloured by what this frame is doing to them. */
function sortScene(frame: Frame, done: boolean): PlotScene {
  const data = frame.data;
  const n = Math.max(1, data.length);
  const top = Math.max(1, ...data);
  const layers: Layer[] = [];

  const focus = new Set(frame.focus);
  for (let i = 0; i < n; i++) {
    const active = focus.has(i);
    layers.push({
      type: 'rect',
      x0: i + 0.12,
      y0: 0,
      x1: i + 0.88,
      y1: data[i],
      fill: done ? withAlpha(ROUTE, 0.85) : active ? (frame.kind === 'compare' ? FRONTIER : PROBE) : withAlpha(SETTLED, 0.55),
    });
  }

  return {
    viewport: { xMin: -0.5, xMax: n + 0.5, yMin: 0, yMax: top * 1.12 },
    layers,
    showGrid: false,
    showMinorGrid: false,
    showAxes: false,
    xLabel: 'index',
    yLabel: 'value',
    caption: done ? 'Sorted.' : undefined,
  };
}

/** The array as a strip, with the live window shaded and the probe marked. */
function searchScene(frame: Frame, target: number | undefined): PlotScene {
  const data = frame.data;
  const n = Math.max(1, data.length);
  const layers: Layer[] = [];
  const watch = frame.watch;
  const at = (name: string): number | null => {
    const v = watch[name];
    return typeof v === 'number' ? v : null;
  };
  const lo = at('lo');
  const hi = at('hi');
  const mid = at('mid');
  const i = at('i');
  const found = at('found');

  /* The window still in play, drawn behind everything. This is the whole story
   * of a search: binary search shrinks it by half each frame, jump search in
   * strides, linear search by one. */
  if (lo !== null && hi !== null && hi >= lo) {
    layers.push({
      type: 'rect',
      x0: lo - 0.5,
      y0: 0,
      x1: hi + 0.5,
      y1: 1,
      fill: withAlpha(SETTLED, 0.16),
    });
  }

  const probe = found !== null && found >= 0 ? found : (mid ?? i);
  for (let k = 0; k < n; k++) {
    const isProbe = probe !== null && probe === k;
    layers.push({
      type: 'rect',
      x0: k + 0.08,
      y0: 0.18,
      x1: k + 0.92,
      y1: 0.82,
      fill: isProbe
        ? found !== null && found >= 0
          ? ROUTE
          : PROBE
        : data[k] === target
          ? withAlpha(FRONTIER, 0.5)
          : withAlpha(PLAIN, 0.45),
    });
  }

  // The values themselves, when there is room for them.
  if (n <= 48) {
    for (let k = 0; k < n; k++) {
      layers.push({
        type: 'text',
        x: k + 0.5,
        y: 0.5,
        text: String(data[k]),
        colour: '#e2e8f0',
        align: 'center',
        baseline: 'middle',
        size: n <= 24 ? 11 : 9,
      });
    }
  }

  return {
    viewport: { xMin: -0.5, xMax: n + 0.5, yMin: -0.35, yMax: 1.35 },
    layers,
    showGrid: false,
    showMinorGrid: false,
    showAxes: false,
    xLabel: 'index',
    // The strip has no vertical quantity at all, so a y axis reading −0.2 to
    // 1.2 is not merely unhelpful, it invites a reading that does not exist.
    ticksY: [],
    caption: target === undefined ? undefined : `Looking for ${target}`,
  };
}

/** The road network, with settled nodes and the route found so far lit up. */
function pathScene(frame: Frame, graph: ReturnType<typeof makeGraph>): PlotScene {
  const layers: Layer[] = [];
  const visited = numbers(frame.watch.visited);
  const dist = numbers(frame.watch.dist);
  const parent = numbers(frame.watch.parent);

  // Every street, faint, so the map is legible before anything is explored.
  const xs: number[] = [];
  const ys: number[] = [];
  for (const e of graph.edges) {
    xs.push(graph.px[e.u], graph.px[e.v]);
    ys.push(graph.py[e.u], graph.py[e.v]);
  }
  const plain = new Float64Array(graph.edges.length * 4);
  graph.edges.forEach((e, k) => {
    plain[k * 4] = graph.px[e.u];
    plain[k * 4 + 1] = graph.py[e.u];
    plain[k * 4 + 2] = graph.px[e.v];
    plain[k * 4 + 3] = graph.py[e.v];
  });
  layers.push({ type: 'segments', data: plain, colour: withAlpha(PLAIN, 0.5), width: 1 });

  /* Every street the search has committed to — the parent tree. This is the
   * part that makes depth-first look different from breadth-first at a glance:
   * one grows a long thin thread, the other a disc. */
  const chosen: number[] = [];
  for (let v = 0; v < parent.length; v++) {
    const u = parent[v];
    if (u === undefined || u < 0) continue;
    chosen.push(graph.px[u], graph.py[u], graph.px[v], graph.py[v]);
  }
  if (chosen.length) {
    layers.push({ type: 'segments', data: new Float64Array(chosen), colour: withAlpha(FRONTIER, 0.85), width: 1.8 });
  }

  // The route to the goal, once there is one.
  const route: number[] = [];
  {
    const seen = new Set<number>();
    let node = graph.goal;
    while (node !== graph.start && parent[node] !== undefined && parent[node] >= 0 && !seen.has(node)) {
      seen.add(node);
      const up = parent[node];
      route.push(graph.px[up], graph.py[up], graph.px[node], graph.py[node]);
      node = up;
    }
    if (node === graph.start && route.length) {
      layers.push({ type: 'segments', data: new Float64Array(route), colour: ROUTE, width: 3 });
    }
  }

  const settledX: number[] = [];
  const settledY: number[] = [];
  const reachedX: number[] = [];
  const reachedY: number[] = [];
  const idleX: number[] = [];
  const idleY: number[] = [];
  for (let i = 0; i < graph.n; i++) {
    if (visited[i]) {
      settledX.push(graph.px[i]);
      settledY.push(graph.py[i]);
    } else if (dist[i] !== undefined && dist[i] < INF) {
      reachedX.push(graph.px[i]);
      reachedY.push(graph.py[i]);
    } else {
      idleX.push(graph.px[i]);
      idleY.push(graph.py[i]);
    }
  }
  layers.push({ type: 'points', xs: idleX, ys: idleY, colour: withAlpha(PLAIN, 0.8), radius: 3.5 });
  layers.push({ type: 'points', xs: reachedX, ys: reachedY, colour: FRONTIER, radius: 4.5 });
  layers.push({ type: 'points', xs: settledX, ys: settledY, colour: SETTLED, radius: 5 });

  layers.push({
    type: 'points',
    xs: [graph.px[graph.start], graph.px[graph.goal]],
    ys: [graph.py[graph.start], graph.py[graph.goal]],
    colour: ROUTE,
    radius: 8,
    shape: 'square',
  });
  layers.push({ type: 'text', x: graph.px[graph.start], y: graph.py[graph.start] - 0.045, text: 'start', colour: ROUTE, align: 'center', size: 11 });
  layers.push({ type: 'text', x: graph.px[graph.goal], y: graph.py[graph.goal] + 0.045, text: 'goal', colour: ROUTE, align: 'center', size: 11 });

  return {
    viewport: { xMin: -0.06, xMax: 1.06, yMin: -0.08, yMax: 1.08 },
    layers,
    showGrid: false,
    showMinorGrid: false,
    showAxes: false,
    // A map, not a chart: the coordinates are where the junctions happen to
    // have been placed and mean nothing to anybody.
    ticksX: [],
    ticksY: [],
  };
}

/** Measured operation counts against the quoted curve, both on log-log axes. */
function complexityScene(
  points: { n: number; cost: number }[],
  curve: ((n: number) => number) | null,
): PlotScene {
  const layers: Layer[] = [];
  if (!points.length) {
    return { viewport: { xMin: 0, xMax: 1, yMin: 0, yMax: 1 }, layers, showGrid: true, showMinorGrid: false, showAxes: true };
  }
  const xs = points.map((p) => Math.log2(p.n));
  const ys = points.map((p) => Math.log2(Math.max(1, p.cost)));

  if (curve) {
    /* The theoretical shape, with its constant fitted to the measurement. A
     * quoted Θ says nothing about the constant, so drawing `n log n` raw would
     * put the two lines in different parts of the chart and prove nothing about
     * either. What is being compared is the slope. */
    const scale = fitScale(curve, points);
    const tx: number[] = [];
    const ty: number[] = [];
    const lo = points[0].n / 1.4;
    const hi = points[points.length - 1].n * 1.4;
    for (let k = 0; k <= 40; k++) {
      const n = lo * Math.pow(hi / lo, k / 40);
      tx.push(Math.log2(n));
      ty.push(Math.log2(Math.max(1, scale * curve(n))));
    }
    layers.push({ type: 'polyline', xs: tx, ys: ty, colour: THEORY, width: 1.6, style: 'dashed' });
  }

  layers.push({ type: 'polyline', xs, ys, colour: MEASURED, width: 2 });
  layers.push({ type: 'points', xs, ys, colour: MEASURED, radius: 4 });

  const padX = 0.6;
  const padY = Math.max(0.8, (Math.max(...ys) - Math.min(...ys)) * 0.15);
  return {
    viewport: {
      xMin: Math.min(...xs) - padX,
      xMax: Math.max(...xs) + padX,
      yMin: Math.min(...ys) - padY,
      yMax: Math.max(...ys) + padY,
    },
    layers,
    showGrid: true,
    showMinorGrid: false,
    showAxes: true,
    xLabel: 'log₂ n',
    yLabel: 'log₂ operations',
    formatX: (v) => `${Math.pow(2, Math.round(v))}`,
    legend: [
      { label: 'measured', colour: MEASURED },
      ...(curve ? [{ label: 'quoted, scaled', colour: THEORY, dashed: true }] : []),
    ],
  };
}

// -------------------------------------------------------------------- panel

export function AlgorithmsPanel({ tab }: { tab: TabState }) {
  const cfg = tab.algorithms;
  const setAlgorithms = useStore((s) => s.setAlgorithms);
  const commit = useStore((s) => s.commit);
  const algorithm = currentAlgorithm(tab);
  const family = FAMILY_BY_ID.get(cfg.family) ?? FAMILIES[0];
  const run = useRun(tab);

  const edited = cfg.source.trim().length > 0;
  const shown = useMemo(() => {
    if (!algorithm) return { code: sourceOf(tab), origin: [] as number[] };
    if (cfg.language === 'python') {
      const code = sourceOf(tab);
      return { code, origin: code.split('\n').map((_, i) => i + 1) };
    }
    return listing(algorithm, cfg.language);
  }, [algorithm, cfg.language, cfg.source, tab]);

  const index = frameIndex(tab, run.frames.length);
  const frame = run.frames[index];

  return (
    <>
      <Collapsible title="Problem">
        <Field label="What are we doing?" hint={family.goal}>
          <Select
            value={cfg.family}
            onChange={(value) => {
              commit();
              const next = value as Family;
              // The algorithm has to move with the family, or the panel is
              // showing a sort and the picture is showing a map.
              setAlgorithms({ family: next, algorithmId: algorithmsIn(next)[0].id, source: '' });
            }}
            options={FAMILIES.map((f) => ({ value: f.id, label: f.name }))}
          />
        </Field>
        <p className="text-2xs leading-relaxed text-ink-faint">{family.blurb}</p>
      </Collapsible>

      <Collapsible title="Algorithm">
        {/* One line each. Nine descriptions stacked up pushed the code box —
            the thing this mode is actually about — below the fold, so only the
            chosen algorithm explains itself. */}
        <div className="grid gap-1">
          {algorithmsIn(cfg.family).map((a) => {
            const active = a.id === cfg.algorithmId;
            return (
              <button
                key={a.id}
                type="button"
                data-algorithm={a.id}
                title={a.blurb}
                onClick={() => {
                  commit();
                  setAlgorithms({ algorithmId: a.id, source: '' });
                }}
                className={`rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                  active
                    ? 'border-accent-deep bg-accent/15 font-medium text-ink'
                    : 'border-edge bg-surface-1 text-ink-dim hover:bg-surface-3 hover:text-ink'
                }`}
              >
                {a.name}
              </button>
            );
          })}
        </div>
        {algorithm && <p className="mt-2 text-2xs leading-relaxed text-ink-faint">{algorithm.blurb}</p>}
      </Collapsible>

      <Collapsible title="Code">
        <Field label="Language">
          <Select
            value={cfg.language}
            onChange={(language) => setAlgorithms({ language: language as Language })}
            options={LANGUAGES.map((l) => ({
              value: l.id,
              label: l.runnable ? `${l.label} — runs` : `${l.label} — reference`,
            }))}
          />
        </Field>

        {cfg.language === 'python' ? (
          <>
            <CodeEditor
              value={shown.code}
              activeLine={frame?.line ?? 0}
              onChange={(source) => setAlgorithms({ source })}
              onCommit={commit}
            />
            <Row>
              <Button
                className="flex-1"
                disabled={!edited}
                onClick={() => {
                  commit();
                  setAlgorithms({ source: '' });
                }}
              >
                {edited ? 'Revert to the original' : 'Unedited'}
              </Button>
            </Row>
          </>
        ) : (
          <>
            <CodeView code={shown.code} origin={shown.origin} activeLine={frame?.line ?? 0} />
            <p className="text-2xs leading-relaxed text-ink-faint">
              A reference translation, highlighted in step with the Python. Only the Python runs — this page
              forbids <span className="font-mono">eval</span> outright, which is also why nothing here is a
              script host.
            </p>
          </>
        )}

        {run.trace.error && (
          <Callout kind="error">
            Line {run.trace.error.line}: {run.trace.error.message}
          </Callout>
        )}
        {run.trace.truncated && !run.trace.error && (
          <Callout kind="warn">
            The animation stops after {run.frames.length.toLocaleString()} steps. The run finished and the
            counts below are complete; only the timeline is cut short.
          </Callout>
        )}
      </Collapsible>

      <Collapsible title="Input">
        <Field label={`${cfg.family === 'path' ? 'Junctions' : 'Elements'} — ${cfg.size}`}>
          <Slider
            value={cfg.size}
            min={4}
            max={cfg.family === 'path' ? 120 : 120}
            step={1}
            onChange={(size) => setAlgorithms({ size })}
          />
        </Field>
        <NumberField
          value={cfg.size}
          min={2}
          max={400}
          step={1}
          onChange={(size) => {
            commit();
            setAlgorithms({ size });
          }}
        />
        {cfg.family === 'sort' && (
          <Field label="Arrangement" hint={ARRAY_SHAPES.find((s) => s.id === cfg.shape)?.hint}>
            <Select
              value={cfg.shape}
              onChange={(shape) => {
                commit();
                setAlgorithms({ shape: shape as typeof cfg.shape });
              }}
              options={ARRAY_SHAPES.map((s) => ({ value: s.id, label: s.label }))}
            />
          </Field>
        )}
        <Row>
          <Button
            className="flex-1"
            onClick={() => {
              commit();
              setAlgorithms({ seed: Math.floor(Math.random() * 100000) });
            }}
          >
            New input
          </Button>
        </Row>
        <Toggle
          label="Measure the cost at several sizes"
          hint="Runs the same code at 8, 16, 32… and fits a curve. Off if it feels slow."
          checked={cfg.measure}
          onChange={(measure) => setAlgorithms({ measure })}
        />
        <Toggle
          label="Compare with the others"
          hint="Runs every algorithm in this family on this exact input."
          checked={cfg.compareAll}
          onChange={(compareAll) => setAlgorithms({ compareAll })}
        />
      </Collapsible>
    </>
  );
}

/* An editor, not a text area with a border.
 *
 * Two things make it one: the line numbers, and the fact that the line being
 * executed right now is marked in the gutter. A textarea cannot highlight its
 * own line, so the numbers are a separate column rendered from the same text
 * and scrolled with it — which is the whole trick, and is why the line height
 * is pinned in both.
 */
function CodeEditor({
  value,
  activeLine,
  onChange,
  onCommit,
}: {
  value: string;
  activeLine: number;
  onChange: (v: string) => void;
  onCommit: () => void;
}) {
  const lines = value.split('\n');
  return (
    <div className="overflow-hidden rounded-md border border-edge bg-surface-0">
      <div className="flex max-h-80 overflow-auto">
        <div className="select-none border-r border-edge bg-surface-1 px-1.5 py-2 text-right font-mono text-2xs leading-[1.45rem] text-ink-faint">
          {lines.map((_, i) => (
            <div key={i} className={i + 1 === activeLine ? 'text-accent' : ''}>
              {i + 1 === activeLine ? '▸' : i + 1}
            </div>
          ))}
        </div>
        <textarea
          data-testid="algorithm-source"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onCommit}
          rows={Math.min(24, Math.max(8, lines.length))}
          className="flex-1 resize-none bg-transparent px-2 py-2 font-mono text-2xs leading-[1.45rem] text-ink outline-none"
        />
      </div>
    </div>
  );
}

/** The same thing for a language that cannot be run: read-only, still aligned. */
function CodeView({ code, origin, activeLine }: { code: string; origin: number[]; activeLine: number }) {
  const lines = code.split('\n');
  return (
    <div className="max-h-80 overflow-auto rounded-md border border-edge bg-surface-0">
      <pre className="px-2 py-2 font-mono text-2xs leading-[1.45rem] text-ink">
        {lines.map((line, i) => {
          const live = origin[i] === activeLine && activeLine > 0;
          return (
            <div key={i} className={live ? '-mx-2 bg-accent/20 px-2 text-ink' : ''}>
              {line || ' '}
            </div>
          );
        })}
      </pre>
    </div>
  );
}

// ------------------------------------------------------------------ surface

export function AlgorithmsSurface({ tab }: { tab: TabState }) {
  const cfg = tab.algorithms;
  const plotRef = usePlot2DRef();
  const run = useRun(tab);
  const algorithm = currentAlgorithm(tab);
  const index = frameIndex(tab, run.frames.length);
  const frame = run.frames[index];

  const graph = useMemo(
    () => (cfg.family === 'path' ? makeGraph(cfg.size, cfg.seed) : null),
    [cfg.family, cfg.size, cfg.seed],
  );

  const scene = useMemo<PlotScene>(() => {
    if (!frame) {
      return { viewport: { xMin: 0, xMax: 1, yMin: 0, yMax: 1 }, layers: [], showGrid: false, showMinorGrid: false, showAxes: false };
    }
    if (cfg.family === 'path' && graph) return pathScene(frame, graph);
    if (cfg.family === 'search') return searchScene(frame, run.dataset.target);
    return sortScene(frame, index === run.frames.length - 1);
  }, [frame, cfg.family, graph, run.dataset.target, index, run.frames.length]);

  return (
    <SandboxLayout
      storageKey="algorithms"
      canvas={
        <div className="h-full w-full">
          <Plot2D ref={plotRef} scene={scene} />
        </div>
      }
      instruments={
        <>
          <StepReadout tab={tab} run={run} index={index} />
          <ComplexityCard tab={tab} algorithm={algorithm} />
          {cfg.compareAll && <ComparisonCard tab={tab} />}
        </>
      }
    />
  );
}

function StepReadout({ tab, run, index }: { tab: TabState; run: RunState; index: number }) {
  const cfg = tab.algorithms;
  const frame = run.frames[index];
  const counts = frame?.counts ?? run.trace.counts;
  const graph = useMemo(
    () => (cfg.family === 'path' ? makeGraph(cfg.size, cfg.seed) : null),
    [cfg.family, cfg.size, cfg.seed],
  );

  const route = useMemo(() => {
    if (!graph || !frame) return null;
    const parent = numbers(frame.watch.parent);
    const seen = new Set<number>();
    let node = graph.goal;
    let cost = 0;
    let hops = 0;
    while (node !== graph.start) {
      const up = parent[node];
      if (up === undefined || up < 0 || seen.has(node) || hops > graph.n) return null;
      seen.add(node);
      cost += graph.w[up][node];
      hops += 1;
      node = up;
    }
    return { cost, hops };
  }, [graph, frame]);

  const settled = frame ? numbers(frame.watch.visited).reduce((acc, v) => acc + (v ? 1 : 0), 0) : 0;
  const found = frame && typeof frame.watch.found === 'number' ? frame.watch.found : null;

  return (
    <div className="border-b border-edge p-3">
      <StatList>
        <Stat
          label="Step"
          value={`${index.toLocaleString()} / ${Math.max(0, run.frames.length - 1).toLocaleString()}`}
        />
        <Stat label="Comparisons" value={counts.compares.toLocaleString()} emphasis />
        {cfg.family === 'sort' && <Stat label="Swaps" value={counts.swaps.toLocaleString()} />}
        {cfg.family === 'sort' && <Stat label="Writes" value={counts.writes.toLocaleString()} />}
        {cfg.family === 'search' && <Stat label="Probes" value={counts.reads.toLocaleString()} />}
        {cfg.family === 'search' && (
          <Stat label="Result" value={found === null || found < 0 ? 'still looking' : `index ${found}`} />
        )}
        {cfg.family === 'path' && <Stat label="Junctions settled" value={`${settled} of ${cfg.size}`} />}
        {cfg.family === 'path' && (
          <Stat label="Route cost" value={route ? fmt(route.cost, 5) : 'no route yet'} emphasis />
        )}
        {cfg.family === 'path' && <Stat label="Streets used" value={route ? String(route.hops) : '—'} />}
      </StatList>
      {frame && (
        <p className="mt-2 text-2xs text-ink-faint">
          Line {frame.line} · {describeFrame(frame.kind)}
        </p>
      )}
    </div>
  );
}

function describeFrame(kind: Frame['kind']): string {
  switch (kind) {
    case 'start':
      return 'about to begin';
    case 'compare':
      return 'comparing';
    case 'read':
      return 'reading an element';
    case 'write':
      return 'writing an element';
    case 'swap':
      return 'exchanging two elements';
    case 'update':
      return 'moving a marker';
    case 'end':
      return 'finished';
  }
}

function ComplexityCard({ tab, algorithm }: { tab: TabState; algorithm: Algorithm | null }) {
  const cfg = tab.algorithms;
  const source = sourceOf(tab);
  const plotRef = usePlot2DRef();

  const measured = useMemo(() => {
    if (!cfg.measure) return null;
    const sizes = cfg.family === 'path' ? PATH_SIZES : SIZES;
    const { points, error } = measure(source, sizes, (n) => datasetFor(cfg.family, n, cfg.shape, cfg.seed).globals);
    const samples = points.map((p) => ({
      n: p.n,
      cost: cfg.family === 'search' ? p.counts.statements : p.operations,
    }));
    return { samples, error, fitted: fit(samples) };
  }, [source, cfg.measure, cfg.family, cfg.shape, cfg.seed]);

  const edited = cfg.source.trim().length > 0;
  const scene = useMemo(
    () => complexityScene(measured?.samples ?? [], edited ? null : (algorithm?.complexity.curve ?? null)),
    [measured, algorithm, edited],
  );

  return (
    <div className="border-b border-edge p-3">
      <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-ink-faint">
        What it costs
      </h3>

      {algorithm && !edited && (
        <StatList>
          <Stat label="Best case" value={algorithm.complexity.best} />
          <Stat label="Average" value={algorithm.complexity.average} emphasis />
          <Stat label="Worst case" value={algorithm.complexity.worst} />
          <Stat label="Extra space" value={algorithm.complexity.space} />
          {algorithm.complexity.stable !== undefined && (
            <Stat label="Stable" value={algorithm.complexity.stable ? 'yes' : 'no'} />
          )}
        </StatList>
      )}

      {algorithm && !edited && (
        <p className="mt-2 text-2xs leading-relaxed text-ink-faint">{algorithm.complexity.derivation}</p>
      )}

      {edited && (
        <Callout kind="info">
          This is your code, so there is no analysis to quote — only the measurement below. An empirical fit
          over six sizes separates n² from n log n comfortably and cannot separate n log n from n log² n at
          all, and it says which of those it is in.
        </Callout>
      )}

      {cfg.measure ? (
        <>
          <div className="mt-3 h-52 overflow-hidden rounded-md border border-edge">
            <Plot2D ref={plotRef} scene={scene} />
          </div>
          <p className="mt-2 text-2xs leading-relaxed text-ink">{describeFit(measured?.fitted ?? null)}</p>
          {measured?.error && (
            <Callout kind="warn">
              Stopped at {measured.samples.length} size{measured.samples.length === 1 ? '' : 's'}: line{' '}
              {measured.error.line}, {measured.error.message}
            </Callout>
          )}
        </>
      ) : (
        <p className="mt-2 text-2xs text-ink-faint">Measurement is off.</p>
      )}

      {algorithm && (
        <p className="mt-3 text-2xs leading-relaxed text-ink-dim">{algorithm.complexity.notes}</p>
      )}
    </div>
  );
}

/** Every algorithm in the family, on this exact input. */
function ComparisonCard({ tab }: { tab: TabState }) {
  const cfg = tab.algorithms;

  const rows = useMemo(() => {
    const dataset = () => datasetFor(cfg.family, cfg.size, cfg.shape, cfg.seed).globals;
    return algorithmsIn(cfg.family).map((a) => {
      const { points, error } = measure(a.python, [cfg.size], dataset);
      const counts = points[0]?.counts;
      return {
        id: a.id,
        name: a.name,
        compares: counts?.compares ?? null,
        writes: counts?.writes ?? null,
        steps: counts?.statements ?? null,
        error: error?.message ?? null,
      };
    });
  }, [cfg.family, cfg.size, cfg.shape, cfg.seed]);

  const best = Math.min(...rows.map((r) => r.steps ?? Infinity));

  return (
    <div className="p-3">
      <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-ink-faint">
        The others, on this same input
      </h3>
      <table className="w-full text-2xs">
        <thead className="text-ink-faint">
          <tr>
            <th className="py-1 text-left font-medium">Algorithm</th>
            <th className="py-1 text-right font-medium">Compares</th>
            <th className="py-1 text-right font-medium">Writes</th>
            <th className="py-1 text-right font-medium">Steps</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {rows.map((r) => (
            <tr
              key={r.id}
              data-compare-row={r.id}
              className={`border-t border-edge ${r.id === cfg.algorithmId ? 'text-accent' : 'text-ink-dim'}`}
            >
              <td className="py-1 pr-2 font-sans">{r.name}</td>
              <td className="py-1 text-right">{r.compares?.toLocaleString() ?? '—'}</td>
              <td className="py-1 text-right">{r.writes?.toLocaleString() ?? '—'}</td>
              <td className={`py-1 text-right ${r.steps === best ? 'text-ink' : ''}`}>
                {r.steps?.toLocaleString() ?? '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-2xs leading-relaxed text-ink-faint">
        One input at one size, which is a measurement and not a proof — an algorithm that wins here can lose
        badly on a different arrangement. Change the input and watch the order change.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------- csv

export function algorithmsCsv(tab: TabState): string | null {
  const cfg = tab.algorithms;
  const source = sourceOf(tab);
  if (!source.trim()) return null;
  const sizes = cfg.family === 'path' ? PATH_SIZES : SIZES;
  const { points } = measure(source, sizes, (n) => datasetFor(cfg.family, n, cfg.shape, cfg.seed).globals);
  if (!points.length) return null;
  return toCsv(
    ['n', 'comparisons', 'reads', 'writes', 'swaps', 'statements'],
    points.map((p) => [p.n, p.counts.compares, p.counts.reads, p.counts.writes, p.counts.swaps, p.counts.statements]),
  );
}
