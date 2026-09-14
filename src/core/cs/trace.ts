/* Turning a run into something you can scrub through.
 *
 * The interpreter reports what a program does; this turns that stream of
 * reports into frames — a timeline the mode can step, play and rewind. Two
 * decisions shape the whole thing:
 *
 * A frame is recorded when something *observable* happens, not on every
 * statement. `j = j + 1` changes nothing anybody is watching, and a timeline
 * where nine frames in ten show no change is a timeline nobody can use. What
 * counts as observable is: a comparison, a read, a write or an exchange on a
 * list under observation, or any change to a watched name. That last clause is
 * what makes binary search work at all — its interesting moments are `lo` and
 * `hi` moving, which touch no array.
 *
 * Watched values are copied only when they change, and every frame that did not
 * change one shares the previous frame's array. A thousand frames of a
 * forty-element sort is then a few dozen real copies rather than a thousand,
 * which is the difference between scrubbing smoothly and not.
 *
 * The run always finishes even when the recording stops. A program that blows
 * the frame budget still returns a correct answer and correct operation counts;
 * only its timeline is cut short, and the frame list says so.
 */

import { execute, parse, PyliteError, type Stmt, type Value } from './pylite';

export interface Counts {
  compares: number;
  reads: number;
  writes: number;
  swaps: number;
  statements: number;
}

export type FrameKind = 'start' | 'compare' | 'read' | 'write' | 'swap' | 'update' | 'end';

export interface Frame {
  kind: FrameKind;
  /** 1-based line in the source that produced this frame. */
  line: number;
  /** Indices of the observed list this frame is touching. */
  focus: number[];
  /** The observed list at this moment. Shared with the previous frame when unchanged. */
  data: number[];
  /** Watched names at this moment. Each value is shared when unchanged. */
  watch: Record<string, Value>;
  /** Running totals up to and including this frame. */
  counts: Counts;
}

export interface TraceOptions {
  /** Names bound before the program runs. */
  globals: Record<string, Value>;
  /** The global whose list is drawn, if there is one. */
  observe?: string;
  /** Globals whose value is shown beside the picture. */
  watch?: string[];
  maxFrames?: number;
  maxSteps?: number;
}

export interface Trace {
  frames: Frame[];
  counts: Counts;
  /** Globals at the end of the run — where a result is collected from. */
  globals: Record<string, Value>;
  returned: Value;
  /** True when the frame budget ran out before the program finished. */
  truncated: boolean;
  /** Set when the program failed; the frames up to that point are still usable. */
  error: { message: string; line: number } | null;
}

const EMPTY_COUNTS: Counts = { compares: 0, reads: 0, writes: 0, swaps: 0, statements: 0 };

/** Cheap equality for the shapes a watched name can hold. */
function same(a: Value, b: Value): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  return false;
}

const snapshot = (v: Value): Value => (Array.isArray(v) ? v.map(snapshot) : v);

/**
 * Runs a program and records a timeline of it.
 *
 * Never throws: a program that fails to parse or fails half way through comes
 * back with `error` set and whatever frames it managed, because showing
 * somebody the six steps before their mistake is more use than showing them
 * nothing.
 */
export function trace(source: string, options: TraceOptions): Trace {
  const maxFrames = options.maxFrames ?? 6000;
  const watchNames = options.watch ?? [];
  const frames: Frame[] = [];
  const counts: Counts = { ...EMPTY_COUNTS };

  let program: Stmt[];
  try {
    program = parse(source);
  } catch (err) {
    return {
      frames,
      counts,
      globals: {},
      returned: null,
      truncated: false,
      error: toError(err),
    };
  }

  const globals: Record<string, Value> = {};
  for (const [k, v] of Object.entries(options.globals)) globals[k] = snapshot(v);

  const observed = options.observe ? globals[options.observe] : undefined;
  const observedList = Array.isArray(observed) ? observed : null;

  /* The last frame's copies, kept so an unchanged value can be shared rather
   * than copied again. `lastData` is the picture; `lastWatch` the readouts. */
  let lastData: number[] = observedList ? observedList.map(toNumber) : [];
  let lastWatch: Record<string, Value> = {};
  for (const name of watchNames) lastWatch[name] = snapshot(globals[name] ?? null);
  let truncated = false;

  const push = (kind: FrameKind, line: number, focus: number[]): void => {
    if (frames.length >= maxFrames) {
      truncated = true;
      return;
    }
    frames.push({ kind, line, focus, data: lastData, watch: lastWatch, counts: { ...counts } });
  };

  /** Refreshes the cached copies, and says whether anything actually moved. */
  const refresh = (): boolean => {
    let changed = false;
    if (observedList) {
      for (let i = 0; i < observedList.length; i++) {
        if (lastData[i] !== toNumber(observedList[i])) {
          lastData = observedList.map(toNumber);
          changed = true;
          break;
        }
      }
      if (!changed && lastData.length !== observedList.length) {
        lastData = observedList.map(toNumber);
        changed = true;
      }
    }
    let watchChanged = false;
    for (const name of watchNames) {
      const current = globals[name] ?? null;
      if (!same(lastWatch[name] ?? null, current)) {
        watchChanged = true;
        break;
      }
    }
    if (watchChanged) {
      const next: Record<string, Value> = {};
      for (const name of watchNames) next[name] = snapshot(globals[name] ?? null);
      lastWatch = next;
      changed = true;
    }
    return changed;
  };

  push('start', program[0]?.line ?? 1, []);

  let error: Trace['error'] = null;
  let returned: Value = null;
  try {
    const result = execute(program, {
      globals,
      maxSteps: options.maxSteps ?? 4_000_000,
      hooks: {
        onStatement: (line) => {
          counts.statements += 1;
          /* A statement earns a frame only when it moved something somebody is
           * looking at. This is the clause that gives binary search a timeline
           * — `lo = mid + 1` touches no array at all. */
          if (refresh()) push('update', line, []);
        },
        onCompare: (line) => {
          counts.compares += 1;
          push('compare', line, []);
        },
        onRead: (list, index, line) => {
          if (list !== observedList) return;
          counts.reads += 1;
          push('read', line, [index]);
        },
        onWrite: (list, index, _value, line) => {
          if (list !== observedList) return;
          counts.writes += 1;
          refresh();
          push('write', line, [index]);
        },
        onSwap: (list, i, j, line) => {
          if (list !== observedList) return;
          counts.swaps += 1;
          refresh();
          push('swap', line, [i, j]);
        },
      },
    });
    returned = result.value;
  } catch (err) {
    error = toError(err);
  }

  refresh();
  push('end', frames[frames.length - 1]?.line ?? 1, []);

  return { frames, counts, globals, returned, truncated, error };
}

function toNumber(v: Value): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return NaN;
}

function toError(err: unknown): { message: string; line: number } {
  if (err instanceof PyliteError) return { message: err.message, line: err.line };
  return { message: err instanceof Error ? err.message : String(err), line: 0 };
}

// ------------------------------------------------------------------ counting

export interface Measurement {
  n: number;
  counts: Counts;
  /** The single number plotted: comparisons plus writes, the work that matters. */
  operations: number;
}

/**
 * Runs a program at increasing sizes and counts what it does.
 *
 * No frames are recorded here — a complexity measurement at n = 512 would
 * produce hundreds of thousands of them and none would be looked at — so this
 * is roughly an order of magnitude faster than tracing the same run, and it is
 * the reason the fit can go out to sizes the animation never would.
 */
export function measure(
  source: string,
  sizes: number[],
  build: (n: number) => Record<string, Value>,
  maxSteps = 4_000_000,
): { points: Measurement[]; error: { message: string; line: number } | null } {
  const points: Measurement[] = [];
  let program: Stmt[];
  try {
    program = parse(source);
  } catch (err) {
    return { points, error: toError(err) };
  }

  for (const n of sizes) {
    const counts: Counts = { ...EMPTY_COUNTS };
    try {
      execute(program, {
        globals: build(n),
        maxSteps,
        hooks: {
          onStatement: () => (counts.statements += 1),
          onCompare: () => (counts.compares += 1),
          onRead: () => (counts.reads += 1),
          onWrite: () => (counts.writes += 1),
          onSwap: () => (counts.swaps += 1),
        },
      });
    } catch (err) {
      /* Whatever was measured before the failure still stands, and a program
       * that only falls over at n = 512 is worth saying so about rather than
       * throwing away the four sizes that worked. */
      return { points, error: toError(err) };
    }
    points.push({ n, counts, operations: counts.compares + counts.writes });
  }
  return { points, error: null };
}
