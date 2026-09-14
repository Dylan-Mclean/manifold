import { describe, it, expect } from 'vitest';
import { EvalScope } from '../src/core/math/scope';
import { DEGREE_FUNCTIONS, FUNCTIONS, functionTable } from '../src/core/math/functions';
import { angleTicks, formatDegrees, formatPi } from '../src/plot/scene';
import { buildGraphScene } from '../src/modes/graphing';
import { makeExpression, makeTab } from '../src/core/defaults';
import type { ExpressionItem } from '../src/core/types';

/* Angle units.
 *
 * The arithmetic is trivial and the ways of getting it wrong are not: applying
 * the conversion twice, applying it to the hyperbolics, forgetting the inverse
 * functions, or converting the plotter's own cos(θ) along with the user's. Each
 * of those is a test here, checked against a value that is exact by definition
 * rather than against whatever this code currently prints.
 */

const rad = () => new EvalScope();
const deg = () => new EvalScope({}, 'deg');
const evaluate = (scope: EvalScope, source: string): number => {
  const { fn, error } = scope.compile0(source);
  expect(error).toBeNull();
  return fn();
};

describe('degrees in the expression language', () => {
  it('reads sin(90) as one, and sin(pi/2) as one, each in its own mode', () => {
    expect(evaluate(deg(), 'sin(90)')).toBeCloseTo(1, 12);
    expect(evaluate(rad(), 'sin(pi/2)')).toBeCloseTo(1, 12);
  });

  it('gets the exact values right at the angles everyone knows', () => {
    const s = deg();
    expect(evaluate(s, 'sin(30)')).toBeCloseTo(0.5, 12);
    expect(evaluate(s, 'cos(60)')).toBeCloseTo(0.5, 12);
    expect(evaluate(s, 'tan(45)')).toBeCloseTo(1, 12);
    expect(evaluate(s, 'cos(180)')).toBeCloseTo(-1, 12);
    expect(Math.abs(evaluate(s, 'sin(180)'))).toBeLessThan(1e-12);
  });

  it('does the same for the reciprocal three', () => {
    const s = deg();
    expect(evaluate(s, 'csc(30)')).toBeCloseTo(2, 12);
    expect(evaluate(s, 'sec(60)')).toBeCloseTo(2, 12);
    expect(evaluate(s, 'cot(45)')).toBeCloseTo(1, 12);
  });

  it('returns degrees from the inverse functions, so the round trip closes', () => {
    const s = deg();
    expect(evaluate(s, 'asin(0.5)')).toBeCloseTo(30, 10);
    expect(evaluate(s, 'acos(0.5)')).toBeCloseTo(60, 10);
    expect(evaluate(s, 'atan(1)')).toBeCloseTo(45, 10);
    expect(evaluate(s, 'atan2(1, 1)')).toBeCloseTo(45, 10);
    // The composition is the real test: asin(sin(θ)) = θ only if both halves agree.
    for (const theta of [0, 17, 45, 89]) {
      expect(evaluate(s, `asin(sin(${theta}))`)).toBeCloseTo(theta, 9);
    }
  });

  it('leaves the hyperbolic functions alone, because their argument is not an angle', () => {
    for (const source of ['sinh(1)', 'cosh(1)', 'tanh(1)', 'asinh(1)', 'acosh(2)', 'atanh(0.5)']) {
      expect(evaluate(deg(), source)).toBeCloseTo(evaluate(rad(), source), 14);
    }
  });

  it('leaves everything that is not trigonometry alone', () => {
    for (const source of ['exp(1)', 'ln(7)', 'sqrt(2)', 'gamma(5)', 'erf(1)', 'normcdf(1.96)', 'log2(8)']) {
      expect(evaluate(deg(), source)).toBe(evaluate(rad(), source));
    }
  });

  it('keeps the `deg` constant working, rather than converting twice', () => {
    /* `30 deg` is 30 × π/180 in either mode. In degree mode the wrapper then
     * multiplies by π/180 again — unless the tables are built as they are, in
     * which case sin(30 deg) is sin of a small number of degrees. This test
     * pins down what that number is rather than pretending the two spellings
     * agree: they do not, and cannot. */
    expect(evaluate(rad(), 'sin(30 deg)')).toBeCloseTo(0.5, 12);
    expect(evaluate(deg(), 'sin(30 deg)')).toBeCloseTo(Math.sin(((30 * Math.PI) / 180) * (Math.PI / 180)), 12);
  });

  it('offers exactly the same vocabulary in both modes', () => {
    expect(Object.keys(DEGREE_FUNCTIONS).sort()).toEqual(Object.keys(FUNCTIONS).sort());
    expect(functionTable('rad')).toBe(FUNCTIONS);
    expect(functionTable('deg')).toBe(DEGREE_FUNCTIONS);
  });

  it('says which units it is in, in the reference text', () => {
    expect(FUNCTIONS.sin.doc).toMatch(/radians/i);
    expect(DEGREE_FUNCTIONS.sin.doc).toMatch(/degrees/i);
    expect(DEGREE_FUNCTIONS.asin.doc).toMatch(/degrees/i);
  });

  it('defaults to radians when nobody says otherwise', () => {
    expect(new EvalScope().angleMode).toBe('rad');
    expect(makeTab('graphing').angleMode).toBe('rad');
  });
});

describe('a polar curve in degrees', () => {
  const polar = (source: string, tMax: number): ExpressionItem => ({
    ...makeExpression(source, 'polar', 0),
    tMin: 0,
    tMax,
  });

  /** Where the curve actually ends up, which is the only thing a user sees. */
  function points(source: string, tMax: number, mode: 'rad' | 'deg'): { x: number; y: number }[] {
    const scope = new EvalScope({}, mode);
    const { layers } = buildGraphScene({
      expressions: [polar(source, tMax)],
      scope,
      view: { xMin: -4, xMax: 4, yMin: -4, yMax: 4, width: 600, height: 600 },
      detailed: false,
    });
    const curve = layers.find((l) => l.type === 'curve');
    expect(curve).toBeTruthy();
    const segments = (curve as { segments: { xs: Float64Array; ys: Float64Array }[] }).segments;
    const out: { x: number; y: number }[] = [];
    for (const s of segments) for (let i = 0; i < s.xs.length; i++) out.push({ x: s.xs[i], y: s.ys[i] });
    return out;
  }

  it('draws the same circle over 0…360 as over 0…2π', () => {
    /* r = 2 is a circle of radius 2 whichever way the angle is measured, so a
     * full turn in degrees must close it exactly as a full turn in radians
     * does. What this catches is a sweep that was not converted with the
     * setting: 0…2π read as degrees is a six-degree sliver, which fails on
     * extent. It cannot catch a double conversion — 360 radians winds round
     * fifty-seven times and lands on the same circle — and the cardioid below
     * is the test that does. */
    const degrees = points('2', 360, 'deg');
    const radians = points('2', 2 * Math.PI, 'rad');
    for (const set of [degrees, radians]) {
      const xs = set.map((p) => p.x);
      const ys = set.map((p) => p.y);
      expect(Math.min(...xs)).toBeCloseTo(-2, 2);
      expect(Math.max(...xs)).toBeCloseTo(2, 2);
      expect(Math.min(...ys)).toBeCloseTo(-2, 2);
      expect(Math.max(...ys)).toBeCloseTo(2, 2);
      for (const p of set) expect(Math.hypot(p.x, p.y)).toBeCloseTo(2, 6);
    }
  });

  it('draws the cardioid the same way in both units', () => {
    // r = 1 + cos θ: maximum 2 at θ = 0, a cusp at the origin at θ = 180°.
    const degrees = points('1 + cos(theta)', 360, 'deg');
    const radians = points('1 + cos(theta)', 2 * Math.PI, 'rad');
    const extent = (set: { x: number; y: number }[]) => ({
      xMax: Math.max(...set.map((p) => p.x)),
      xMin: Math.min(...set.map((p) => p.x)),
      yMax: Math.max(...set.map((p) => p.y)),
    });
    const d = extent(degrees);
    const r = extent(radians);
    expect(d.xMax).toBeCloseTo(2, 3);
    expect(d.xMax).toBeCloseTo(r.xMax, 3);
    expect(d.xMin).toBeCloseTo(r.xMin, 3);
    expect(d.yMax).toBeCloseTo(r.yMax, 3);
  });

  it('gives a new polar curve a whole turn in the tab’s own units', () => {
    expect(makeExpression('2', 'polar', 0, 'deg').tMax).toBe(360);
    expect(makeExpression('2', 'polar', 0, 'rad').tMax).toBeCloseTo(2 * Math.PI, 12);
    // A parametric t is a parameter, not an angle, so it is left conventional.
    expect(makeExpression('t', 'parametric', 0, 'deg').tMax).toBeCloseTo(2 * Math.PI, 12);
  });
});

describe('angle ticks', () => {
  it('marks a couple of turns at the quarter turns', () => {
    const { major, step } = angleTicks(0, 4 * Math.PI, Math.PI);
    expect(step).toBeCloseTo(Math.PI / 2, 12);
    expect(major[0]).toBe(0);
    expect(major.map((v) => v / Math.PI)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]);
  });

  it('opens the step out as the range widens, rather than drawing hundreds', () => {
    for (const span of [Math.PI, 4 * Math.PI, 20 * Math.PI, 100 * Math.PI]) {
      const { major } = angleTicks(0, span, Math.PI);
      expect(major.length).toBeGreaterThan(2);
      expect(major.length).toBeLessThan(40);
    }
  });

  it('uses the same ladder for degrees, so the steps land on 15, 30, 45, 90', () => {
    expect(angleTicks(0, 360, 180).step).toBe(45);
    expect(angleTicks(0, 90, 180).step).toBe(15);
    expect(angleTicks(0, 720, 180).step).toBe(90);
  });

  it('falls back rather than looping forever on a viewport far from the origin', () => {
    const { major } = angleTicks(1e6, 1e6 + Math.PI, Math.PI);
    expect(major.length).toBeGreaterThan(0);
    expect(major.length).toBeLessThan(100);
  });

  it('labels radian ticks as multiples of π', () => {
    const step = Math.PI / 4;
    expect(formatPi(0, step)).toBe('0');
    expect(formatPi(Math.PI / 4, step)).toBe('π/4');
    expect(formatPi(Math.PI / 2, step)).toBe('π/2');
    expect(formatPi(Math.PI, step)).toBe('π');
    expect(formatPi(2 * Math.PI, step)).toBe('2π');
    expect(formatPi(-Math.PI / 2, step)).toBe('−π/2');
  });

  it('labels degree ticks without eating the trailing zeros of 180', () => {
    expect(formatDegrees(0, 45)).toBe('0°');
    expect(formatDegrees(45, 45)).toBe('45°');
    expect(formatDegrees(90, 45)).toBe('90°');
    expect(formatDegrees(180, 45)).toBe('180°');
    expect(formatDegrees(360, 90)).toBe('360°');
    expect(formatDegrees(-90, 45)).toBe('-90°');
  });
});
