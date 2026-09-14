/* Working out what a program costs by running it.
 *
 * Every textbook analysis in this mode is written down by hand, because a
 * proved bound is worth more than a measured one. But a bound that is merely
 * asserted beside a program is also unfalsifiable, and the program on screen is
 * one the user is invited to edit — so the same counts are measured at a ladder
 * of sizes and fitted, and the two are shown together. Agreement is a check on
 * the implementation; disagreement is the interesting case, and usually means
 * the code was changed.
 *
 * For code the user wrote there is no hand analysis to compare against, and the
 * fit is all there is. It is honest about that: an empirical fit over six
 * sizes can tell n² from n log n comfortably and cannot tell n log n from n
 * log² n at all, and the confidence it reports says which situation it is in.
 */

export interface CostModel {
  id: string;
  /** How it is written in an analysis. */
  label: string;
  /** Growth at size n, up to the constant the fit supplies. */
  f: (n: number) => number;
}

/* Ordered from flattest to steepest. Ties are broken towards the earlier —
 * simpler — model, so a straight line is never reported as n log n merely
 * because the extra curvature fitted three points of noise slightly better. */
export const COST_MODELS: CostModel[] = [
  { id: 'constant', label: 'O(1)', f: () => 1 },
  { id: 'log', label: 'O(log n)', f: (n) => Math.log2(Math.max(2, n)) },
  { id: 'sqrt', label: 'O(√n)', f: (n) => Math.sqrt(n) },
  { id: 'linear', label: 'O(n)', f: (n) => n },
  { id: 'linearithmic', label: 'O(n log n)', f: (n) => n * Math.log2(Math.max(2, n)) },
  { id: 'quadratic', label: 'O(n²)', f: (n) => n * n },
  { id: 'cubic', label: 'O(n³)', f: (n) => n * n * n },
  { id: 'exponential', label: 'O(2ⁿ)', f: (n) => Math.pow(2, Math.min(n, 60)) },
];

export interface Fit {
  /** The best-matching model from the list above. */
  model: CostModel;
  /** The constant c in cost ≈ c · f(n). */
  constant: number;
  /** Root-mean-square error in log₂ space: how many doublings the fit is out by. */
  residual: number;
  /** Slope of log(cost) against log(n) — the exponent, read directly off the data. */
  exponent: number;
  /** How well a straight line fits in log-log space, 0…1. */
  r2: number;
  /** Whether the runner-up is close enough that the pick is not meaningful. */
  confident: boolean;
  /** The next-best model, for saying what it could not be told apart from. */
  runnerUp: CostModel | null;
}

export interface Sample {
  n: number;
  cost: number;
}

/**
 * Picks the growth curve that matches a set of measurements.
 *
 * Fitted in log space, which is the only sensible choice: in linear space the
 * largest size dominates the sum of squares completely, so every candidate is
 * scored on how well it matches one point. In log space each doubling of n
 * counts the same, which is what "asymptotic" means.
 */
export function fit(samples: Sample[]): Fit | null {
  const usable = samples.filter((s) => s.n > 1 && s.cost > 0);
  if (usable.length < 3) return null;

  const scored = COST_MODELS.map((model) => {
    /* cost ≈ c · f(n) becomes log cost − log f(n) ≈ log c, so the best c is the
     * mean of those differences and the residual is their spread. One free
     * parameter for every candidate, so the comparison is fair. */
    const diffs = usable.map((s) => Math.log2(s.cost) - Math.log2(Math.max(1e-12, model.f(s.n))));
    const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
    const residual = Math.sqrt(diffs.reduce((a, d) => a + (d - mean) ** 2, 0) / diffs.length);
    return { model, constant: Math.pow(2, mean), residual };
  }).sort((a, b) => a.residual - b.residual);

  const best = scored[0];
  const runnerUp = scored[1] ?? null;

  // The log-log slope, which is the exponent itself rather than a choice from a list.
  const xs = usable.map((s) => Math.log2(s.n));
  const ys = usable.map((s) => Math.log2(s.cost));
  const { slope, r2 } = leastSquares(xs, ys);

  return {
    model: best.model,
    constant: best.constant,
    residual: best.residual,
    exponent: slope,
    r2,
    /* A tenth of a doubling is the line: closer than that over this range of
     * sizes and the two curves are simply not distinguishable by measurement,
     * whatever the sort order happens to put first. */
    confident: !runnerUp || runnerUp.residual - best.residual > 0.1,
    runnerUp: runnerUp?.model ?? null,
  };
}

function leastSquares(xs: number[], ys: number[]): { slope: number; intercept: number; r2: number } {
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - meanX) * (ys[i] - meanY);
    sxx += (xs[i] - meanX) ** 2;
    syy += (ys[i] - meanY) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  return {
    slope,
    intercept: meanY - slope * meanX,
    // A perfectly flat series has no variance to explain; calling that a
    // perfect fit is more useful than calling it 0/0.
    r2: syy === 0 ? 1 : (sxy * sxy) / (sxx * syy),
  };
}

/** How the fit should be described to somebody reading it. */
export function describeFit(f: Fit | null): string {
  if (!f) return 'Not enough sizes completed to fit a curve.';
  const exponent = `slope ${f.exponent.toFixed(2)} on log–log`;
  if (!f.confident && f.runnerUp) {
    return `Consistent with ${f.model.label}, but ${f.runnerUp.label} fits these sizes almost as well — ${exponent}.`;
  }
  return `Best fit ${f.model.label} (${exponent}, R² ${f.r2.toFixed(3)}).`;
}
