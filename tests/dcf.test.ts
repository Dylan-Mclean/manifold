import { describe, expect, it } from 'vitest';
import {
  analyseBond,
  analyseCashFlows,
  annualPercent,
  bondPrice,
  irr,
  npv,
  periodRate,
  priceYieldCurve,
  signChanges,
  solveYield,
  type BondWorld,
  type CashFlowWorld,
} from '../src/core/finance/dcf';
import { monthlyRate } from '../src/core/finance/loan';

/* Everything here is checked against closed forms worked out independently —
 * annuity factors, the quadratic a three-flow project reduces to, the textbook
 * duration of a par bond — never against what the code produced last time. */

let n = 0;
const flows = (...amounts: number[]): CashFlowWorld['flows'] =>
  amounts.map((amount) => ({ id: `f${n++}`, amount, label: '' }));

const world = (amounts: number[], over: Partial<CashFlowWorld> = {}): CashFlowWorld => ({
  flows: flows(...amounts),
  annualRate: 8,
  periodsPerYear: 1,
  conversion: 'effective',
  ...over,
});

const bond = (over: Partial<BondWorld> = {}): BondWorld => ({
  face: 100,
  couponRate: 5,
  frequency: 2,
  years: 10,
  yieldPercent: 5,
  ...over,
});

/** Present value of 1 a period for n periods: (1 − (1 + r)^−n) / r. */
const annuity = (r: number, periods: number) => (1 - Math.pow(1 + r, -periods)) / r;

describe('rates', () => {
  it('converts an annual rate to a per-period one both ways', () => {
    expect(periodRate(8, 1, 'effective')).toBeCloseTo(0.08, 15);
    expect(periodRate(8, 4, 'nominal')).toBeCloseTo(0.02, 15);
    expect(periodRate(8, 4, 'effective')).toBeCloseTo(Math.pow(1.08, 0.25) - 1, 15);
    // Monthly agrees with the loan module exactly, so 4% means the same thing in both.
    expect(periodRate(4, 12, 'nominal')).toBe(monthlyRate(4, 'nominal'));
    expect(periodRate(4, 12, 'effective')).toBe(monthlyRate(4, 'effective'));
  });

  it('round-trips through annualPercent', () => {
    for (const conv of ['nominal', 'effective'] as const) {
      for (const m of [1, 2, 4, 12]) {
        expect(annualPercent(periodRate(7.3, m, conv), m, conv)).toBeCloseTo(7.3, 10);
      }
    }
  });
});

describe('npv', () => {
  it('matches the annuity formula', () => {
    const value = npv([-10_000, 3_000, 3_000, 3_000, 3_000, 3_000], 0.08);
    expect(value).toBeCloseTo(-10_000 + 3_000 * annuity(0.08, 5), 8);
    expect(value).toBeCloseTo(1_978.13, 2);
  });

  it('is the plain sum at a zero rate and undefined at −100%', () => {
    expect(npv([-5, 2, 4], 0)).toBe(1);
    expect(npv([-5, 2, 4], -1)).toBeNaN();
  });

  it('counts sign changes ignoring zeros', () => {
    expect(signChanges([-1, 0, 2, 3])).toBe(1);
    expect(signChanges([-1, 2, -3, 0, 4])).toBe(3);
    expect(signChanges([1, 2, 3])).toBe(0);
  });
});

describe('irr', () => {
  it('solves the two-period case, which has a closed form', () => {
    // −100 now, 121 in two periods: (1 + r)² = 1.21, so exactly 10%.
    const roots = irr([-100, 0, 121]);
    expect(roots).toHaveLength(1);
    expect(roots[0]).toBeCloseTo(0.1, 12);
  });

  it('makes the NPV zero for a conventional project', () => {
    const amounts = [-10_000, 3_000, 3_000, 3_000, 3_000, 3_000];
    const [r] = irr(amounts);
    expect(Math.abs(npv(amounts, r))).toBeLessThan(1e-6);
    expect(r).toBeCloseTo(0.152382, 5);
  });

  it('finds both roots of the oil-pump problem', () => {
    /* −1600 + 10000x − 10000x² = 0 with x = 1/(1 + r) gives x = 0.8 or 0.2,
     * so r = 25% or 400%. */
    const roots = irr([-1_600, 10_000, -10_000]);
    expect(roots).toHaveLength(2);
    expect(roots[0]).toBeCloseTo(0.25, 10);
    expect(roots[1]).toBeCloseTo(4, 10);
  });

  it('finds a negative IRR when the project loses money', () => {
    // −100 now, 81 in two periods: (1 + r)² = 0.81, r = −10%.
    const [r] = irr([-100, 0, 81]);
    expect(r).toBeCloseTo(-0.1, 10);
  });

  it('reports none when every flow has the same sign', () => {
    expect(irr([100, 200, 300])).toEqual([]);
    expect(irr([-100])).toEqual([]);
  });

  it('reports none when the NPV never reaches zero', () => {
    // −100, +250, −200: x(−200x + 250) − 100 has a negative discriminant.
    expect(irr([-100, 250, -200])).toEqual([]);
  });
});

describe('cash flow analysis', () => {
  it('totals the present values to the NPV', () => {
    const a = analyseCashFlows(world([-10_000, 3_000, 3_000, 3_000, 3_000, 3_000]));
    const sum = a.rows.reduce((s, r) => s + r.presentValue, 0);
    expect(a.npv).toBeCloseTo(sum, 9);
    expect(a.rows[0].discountFactor).toBe(1);
    expect(a.rows[2].discountFactor).toBeCloseTo(1 / 1.08 ** 2, 14);
    expect(a.irrsAnnual[0]).toBeCloseTo(15.2382, 3);
  });

  it('gets the payback periods right', () => {
    const a = analyseCashFlows(world([-10_000, 3_000, 3_000, 3_000, 3_000, 3_000]));
    // 10,000 / 3,000 = 3⅓ periods undiscounted.
    expect(a.payback).toBeCloseTo(10 / 3, 12);
    // Discounted: three years recover 7,731.29, leaving 2,268.71 of the
    // fourth year's 2,205.09 … not enough, so into year five.
    const pv = (t: number) => 3_000 / 1.08 ** t;
    const after4 = -10_000 + pv(1) + pv(2) + pv(3) + pv(4);
    expect(after4).toBeLessThan(0);
    expect(a.discountedPayback).toBeCloseTo(4 + -after4 / pv(5), 10);
  });

  it('computes the profitability index as PV in over PV out', () => {
    const a = analyseCashFlows(world([-10_000, 3_000, 3_000, 3_000, 3_000, 3_000]));
    expect(a.profitabilityIndex).toBeCloseTo((3_000 * annuity(0.08, 5)) / 10_000, 12);
  });

  it('annualises a quarterly IRR under the chosen convention', () => {
    const amounts = [-100, 0, 121];
    const eff = analyseCashFlows(world(amounts, { periodsPerYear: 4, conversion: 'effective' }));
    const nom = analyseCashFlows(world(amounts, { periodsPerYear: 4, conversion: 'nominal' }));
    expect(eff.irrs[0]).toBeCloseTo(0.1, 12);
    expect(eff.irrsAnnual[0]).toBeCloseTo((1.1 ** 4 - 1) * 100, 9);
    expect(nom.irrsAnnual[0]).toBeCloseTo(40, 9);
  });

  it('says so when there is more than one IRR', () => {
    const a = analyseCashFlows(world([-1_600, 10_000, -10_000], { annualRate: 10 }));
    expect(a.irrs).toHaveLength(2);
    expect(a.signChanges).toBe(2);
    expect(a.message).toMatch(/2 IRRs/);
  });
});

describe('bonds', () => {
  it('prices a bond at par when the yield equals the coupon', () => {
    for (const frequency of [1, 2, 4, 12]) {
      expect(bondPrice(bond({ frequency }), 5)).toBeCloseTo(100, 10);
    }
  });

  it('matches the annuity formula above and below par', () => {
    // Semi-annual, 20 coupons of 2.5, yield 2% a half-year.
    const premium = 2.5 * annuity(0.02, 20) + 100 / 1.02 ** 20;
    expect(bondPrice(bond(), 4)).toBeCloseTo(premium, 10);
    expect(premium).toBeCloseTo(108.1757, 4);
    const discount = 2.5 * annuity(0.03, 20) + 100 / 1.03 ** 20;
    expect(bondPrice(bond(), 6)).toBeCloseTo(discount, 10);
  });

  it('needs no special case at a zero yield', () => {
    expect(bondPrice(bond(), 0)).toBeCloseTo(150, 10);
  });

  it('gives a zero-coupon bond a duration equal to its maturity', () => {
    const a = analyseBond(bond({ couponRate: 0, frequency: 1, years: 10, yieldPercent: 5 }));
    expect(a.price).toBeCloseTo(100 / 1.05 ** 10, 10);
    expect(a.macaulay).toBeCloseTo(10, 12);
    expect(a.modified).toBeCloseTo(10 / 1.05, 12);
    // Convexity of a zero: n(n + 1) / (1 + y)².
    expect(a.convexity).toBeCloseTo(110 / 1.05 ** 2, 10);
  });

  it('matches the closed-form duration of a par bond', () => {
    /* At par, D_mac = (1 + j)/j · (1 − (1 + j)^−n) / f with j = y/f. For a
     * ten-year 5% half-yearly bond that is 7.9894 years. */
    const j = 0.025;
    const expected = ((1 + j) / j) * (1 - (1 + j) ** -20) / 2;
    const a = analyseBond(bond());
    expect(a.macaulay).toBeCloseTo(expected, 10);
    expect(a.macaulay).toBeCloseTo(7.9894, 4);
    expect(a.currentYield).toBeCloseTo(5, 10);
  });

  it('agrees with a finite difference for duration and convexity', () => {
    const b = bond({ yieldPercent: 4.3, couponRate: 6, years: 17, frequency: 4 });
    const a = analyseBond(b);
    const h = 1e-4; // in percent, so 1e-6 as a fraction
    const up = bondPrice(b, b.yieldPercent + h);
    const down = bondPrice(b, b.yieldPercent - h);
    const dy = h / 100;
    expect(-(up - down) / (2 * dy) / a.price).toBeCloseTo(a.modified, 5);
    expect((up - 2 * a.price + down) / (dy * dy) / a.price).toBeCloseTo(a.convexity, 1);
  });

  it('draws a tangent that touches the curve at the current yield and lies below it', () => {
    const b = bond({ yieldPercent: 4 });
    const curve = priceYieldCurve(b, 0, 8, 80);
    const at = curve.xs.findIndex((x) => Math.abs(x - 4) < 1e-9);
    expect(curve.tangent[at]).toBeCloseTo(curve.price[at], 10);
    for (let i = 0; i < curve.xs.length; i++) {
      // Convexity: the true price is never below the duration line…
      expect(curve.price[i]).toBeGreaterThanOrEqual(curve.tangent[i] - 1e-9);
      // …and the convexity-corrected estimate is closer than duration alone.
      expect(Math.abs(curve.price[i] - curve.convex[i])).toBeLessThanOrEqual(
        Math.abs(curve.price[i] - curve.tangent[i]) + 1e-9,
      );
    }
  });

  it('solves the yield back from the price', () => {
    const b = bond();
    const y = solveYield(b, bondPrice(b, 3.7));
    expect(y).not.toBeNull();
    expect(y!).toBeCloseTo(3.7, 8);
    // A price that would need a yield below −40% is treated as no answer.
    expect(solveYield(b, 1e6)).toBeNull();
  });

  it('reports the DV01 as a positive price change per basis point', () => {
    const a = analyseBond(bond());
    expect(a.dv01).toBeGreaterThan(0);
    // Duration says ΔP ≈ D_mod · P · 0.0001.
    expect(a.dv01).toBeCloseTo(a.modified * a.price * 1e-4, 4);
  });
});
