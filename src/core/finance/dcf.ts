/* Discounted cash flows and bond pricing.
 *
 * One idea runs through the whole file: money at period t is worth
 * 1 / (1 + r)^t of the same money now. Net present value is that weight summed
 * over a list of cash flows; the internal rate of return is the rate that makes
 * the sum zero; a bond is a cash-flow list with a particular shape, and its
 * price is the same sum read at the market yield.
 *
 * Nothing here is clever, and that is the point. The IRR has no closed form at
 * all beyond a couple of periods, so it is found numerically — and found as a
 * *set* of roots rather than a single number, because a project whose flows
 * change sign more than once can genuinely have two IRRs, or none, and a solver
 * that returns the first one it happens to land on is confidently misleading.
 *
 * Conventions, all settings rather than hidden choices:
 *
 *   Period length. Flows sit at the end of equal periods; `periodsPerYear`
 *     says how long a period is. Flow 0 is now and is not discounted.
 *   How an annual rate becomes a per-period one. Nominal divides by the number
 *     of periods (how most textbooks quote a discount rate); effective takes the
 *     root, so a 10% effective annual rate is 10% a year however it is sliced.
 *   Bonds use the market convention: the quoted yield is compounded at the
 *     coupon frequency (a semi-annual bond yielding 5% earns 2.5% a half-year),
 *     priced on a coupon date so there is no accrued interest to split off.
 */

import { monthlyRate, type RateConversion } from './loan';

export type { RateConversion };

/** One cash flow. Its position in the list is its period: index 0 is now. */
export interface CashFlow {
  id: string;
  /** Positive is money in, negative is money out. */
  amount: number;
  label: string;
}

export interface CashFlowWorld {
  flows: CashFlow[];
  /** Quoted annual discount rate, as a percentage: 8 means 8%. */
  annualRate: number;
  /** How many periods make a year: 1 annual, 4 quarterly, 12 monthly. */
  periodsPerYear: number;
  conversion: RateConversion;
}

/**
 * A quoted annual percentage as a per-period fraction.
 *
 * The monthly case is the loan module's conversion exactly; this generalises
 * the divisor. Kept consistent with it on purpose so that a 4% loan and a 4%
 * discount rate, both monthly and both nominal, mean the same thing.
 */
export function periodRate(annualPercent: number, periodsPerYear: number, conversion: RateConversion): number {
  const m = Math.max(1, Math.round(periodsPerYear));
  if (m === 12) return monthlyRate(annualPercent, conversion);
  const annual = annualPercent / 100;
  if (!Number.isFinite(annual)) return 0;
  if (conversion === 'effective') return annual <= -1 ? 0 : Math.pow(1 + annual, 1 / m) - 1;
  return annual / m;
}

/** The inverse: a per-period fraction back to a quoted annual percentage. */
export function annualPercent(perPeriod: number, periodsPerYear: number, conversion: RateConversion): number {
  const m = Math.max(1, Math.round(periodsPerYear));
  if (conversion === 'effective') return (Math.pow(1 + perPeriod, m) - 1) * 100;
  return perPeriod * m * 100;
}

/** Σ c_t / (1 + r)^t, with r per period. Undefined (NaN) at r ≤ −1. */
export function npv(amounts: readonly number[], r: number): number {
  if (!(r > -1)) return NaN;
  const v = 1 / (1 + r);
  let factor = 1;
  let sum = 0;
  for (let t = 0; t < amounts.length; t++) {
    sum += amounts[t] * factor;
    factor *= v;
  }
  return sum;
}

/** How many times the flows change sign, ignoring zeros. Descartes' rule
 * bounds the number of IRRs by this, which is why it is worth reporting. */
export function signChanges(amounts: readonly number[]): number {
  let changes = 0;
  let last = 0;
  for (const a of amounts) {
    if (a === 0 || !Number.isFinite(a)) continue;
    const s = Math.sign(a);
    if (last !== 0 && s !== last) changes++;
    last = s;
  }
  return changes;
}

/** Lowest and highest per-period rate the IRR search covers. −99% to +1000%
 * a period is wider than any rate that means anything; a root outside it is
 * not a return anyone would quote. */
export const IRR_MIN = -0.99;
export const IRR_MAX = 10;

/**
 * Every internal rate of return in the search range, per period, ascending.
 *
 * Scanned rather than Newton'd. Newton's method from a guess finds one root —
 * whichever one the guess is nearest — and diverges outright on flows whose NPV
 * curve is flat near the guess. Scanning a fine grid in log(1 + r) for sign
 * changes finds every crossing, and bisection then pins each one down to the
 * last bit. A double root, where the curve touches zero without crossing, is
 * missed; that is a measure-zero case and the profile chart shows it anyway.
 */
export function irr(amounts: readonly number[]): number[] {
  if (amounts.length < 2 || signChanges(amounts) === 0) return [];
  const steps = 4000;
  const lo = Math.log(1 + IRR_MIN);
  const hi = Math.log(1 + IRR_MAX);
  const rateAt = (i: number) => Math.exp(lo + ((hi - lo) * i) / steps) - 1;

  const roots: number[] = [];
  let r0 = rateAt(0);
  let f0 = npv(amounts, r0);
  for (let i = 1; i <= steps; i++) {
    const r1 = rateAt(i);
    const f1 = npv(amounts, r1);
    if (f0 === 0) roots.push(r0);
    else if (Number.isFinite(f0) && Number.isFinite(f1) && f0 * f1 < 0) roots.push(bisect(amounts, r0, r1, f0));
    r0 = r1;
    f0 = f1;
  }
  if (f0 === 0) roots.push(r0);
  return roots;
}

function bisect(amounts: readonly number[], a: number, b: number, fa: number): number {
  for (let i = 0; i < 200; i++) {
    const mid = (a + b) / 2;
    const fm = npv(amounts, mid);
    if (fm === 0) return mid;
    if (fa * fm < 0) b = mid;
    else {
      a = mid;
      fa = fm;
    }
    if (b - a < 1e-15) break;
  }
  return (a + b) / 2;
}

export interface CashFlowRow {
  period: number;
  /** Years from now, for the axis. */
  years: number;
  amount: number;
  discountFactor: number;
  presentValue: number;
  cumulative: number;
  cumulativePresentValue: number;
}

export interface CashFlowAnalysis {
  rows: CashFlowRow[];
  /** The per-period rate in force. */
  rate: number;
  npv: number;
  /** Per-period IRRs, ascending. */
  irrs: number[];
  /** The same, as quoted annual percentages under the chosen convention. */
  irrsAnnual: number[];
  signChanges: number;
  /** PV of the inflows over PV of the outflows. Null with no outflows. */
  profitabilityIndex: number | null;
  /** Periods until the running total turns non-negative for good, interpolated. */
  payback: number | null;
  /** The same on discounted flows. */
  discountedPayback: number | null;
  message: string;
}

/**
 * Where a running total last crosses from negative to non-negative, as a
 * fractional period — assuming the flow within a period arrives evenly, which
 * is the usual textbook reading. Null if it ends negative or never dips.
 */
function paybackPeriod(cumulative: readonly number[], flows: readonly number[]): number | null {
  const n = cumulative.length;
  if (!n || cumulative[n - 1] < 0) return null;
  let lastNegative = -1;
  for (let t = 0; t < n; t++) if (cumulative[t] < 0) lastNegative = t;
  if (lastNegative < 0) return null;
  const t = lastNegative + 1;
  const within = flows[t];
  const fraction = within > 0 ? -cumulative[lastNegative] / within : 0;
  return lastNegative + Math.min(1, Math.max(0, fraction));
}

export function analyseCashFlows(world: CashFlowWorld): CashFlowAnalysis {
  const amounts = world.flows.map((f) => (Number.isFinite(f.amount) ? f.amount : 0));
  const m = Math.max(1, Math.round(world.periodsPerYear));
  const rate = periodRate(world.annualRate, m, world.conversion);

  const rows: CashFlowRow[] = [];
  let cumulative = 0;
  let cumulativePv = 0;
  let pvIn = 0;
  let pvOut = 0;
  const v = rate > -1 ? 1 / (1 + rate) : NaN;
  let factor = 1;
  for (let t = 0; t < amounts.length; t++) {
    const pv = amounts[t] * factor;
    cumulative += amounts[t];
    cumulativePv += pv;
    if (pv >= 0) pvIn += pv;
    else pvOut -= pv;
    rows.push({
      period: t,
      years: t / m,
      amount: amounts[t],
      discountFactor: factor,
      presentValue: pv,
      cumulative,
      cumulativePresentValue: cumulativePv,
    });
    factor *= v;
  }

  const irrs = irr(amounts);
  const irrsAnnual = irrs.map((r) => annualPercent(r, m, world.conversion));
  const changes = signChanges(amounts);

  return {
    rows,
    rate,
    npv: cumulativePv,
    irrs,
    irrsAnnual,
    signChanges: changes,
    profitabilityIndex: pvOut > 0 ? pvIn / pvOut : null,
    payback: paybackPeriod(rows.map((r) => r.cumulative), amounts),
    discountedPayback: paybackPeriod(rows.map((r) => r.cumulativePresentValue), rows.map((r) => r.presentValue)),
    message: describeFlows(cumulativePv, irrs.length, changes, amounts.length),
  };
}

function describeFlows(value: number, roots: number, changes: number, n: number): string {
  if (n < 2) return 'Add at least two cash flows to have something to discount.';
  if (changes === 0) return 'Every flow has the same sign, so no discount rate makes the NPV zero — there is no IRR.';
  if (roots === 0) return 'The NPV never crosses zero in the range searched, so there is no IRR to report.';
  const verdict = value >= 0 ? 'worth doing at this rate' : 'not worth doing at this rate';
  if (roots > 1) return `NPV positive means ${verdict}. The flows change sign ${changes} times and there are ${roots} IRRs — none of them is "the" return.`;
  return `The project is ${verdict}.`;
}

/** NPV sampled across a range of quoted annual rates, for the profile chart. */
export function npvProfile(
  world: CashFlowWorld,
  fromPercent: number,
  toPercent: number,
  samples = 400,
): { xs: Float64Array; ys: Float64Array } {
  const amounts = world.flows.map((f) => f.amount);
  const xs = new Float64Array(samples + 1);
  const ys = new Float64Array(samples + 1);
  for (let i = 0; i <= samples; i++) {
    const pct = fromPercent + ((toPercent - fromPercent) * i) / samples;
    xs[i] = pct;
    ys[i] = npv(amounts, periodRate(pct, world.periodsPerYear, world.conversion));
  }
  return { xs, ys };
}

// ---------------------------------------------------------------------- bonds

export interface BondWorld {
  /** Paid back at maturity. */
  face: number;
  /** Annual coupon as a percentage of face. */
  couponRate: number;
  /** Coupons a year: 1, 2, 4 or 12. */
  frequency: number;
  /** Years to maturity, rounded to a whole number of coupons. */
  years: number;
  /** Quoted yield to maturity, annual percent, compounded at the coupon frequency. */
  yieldPercent: number;
}

export interface BondAnalysis {
  coupons: number;
  coupon: number;
  price: number;
  /** Price as a percentage of face, how bonds are quoted. */
  pricePercent: number;
  macaulay: number;
  modified: number;
  convexity: number;
  /** Price change for a one basis-point rise in yield, sign flipped: the DV01. */
  dv01: number;
  currentYield: number;
}

export function couponCount(bond: BondWorld): number {
  return Math.max(1, Math.round(Math.max(0, bond.years) * Math.max(1, Math.round(bond.frequency))));
}

/** The price at a given yield. Exact sum, no annuity formula, so a 0% yield
 * needs no special case. */
export function bondPrice(bond: BondWorld, yieldPercent: number): number {
  const f = Math.max(1, Math.round(bond.frequency));
  const n = couponCount(bond);
  const j = yieldPercent / 100 / f;
  if (!(j > -1)) return NaN;
  const c = (bond.face * bond.couponRate) / 100 / f;
  const v = 1 / (1 + j);
  let factor = 1;
  let price = 0;
  for (let k = 1; k <= n; k++) {
    factor *= v;
    price += c * factor;
  }
  return price + bond.face * factor;
}

export function analyseBond(bond: BondWorld): BondAnalysis {
  const f = Math.max(1, Math.round(bond.frequency));
  const n = couponCount(bond);
  const j = bond.yieldPercent / 100 / f;
  const c = (bond.face * bond.couponRate) / 100 / f;
  const v = 1 / (1 + j);

  let factor = 1;
  let price = 0;
  let weighted = 0;
  let weighted2 = 0;
  for (let k = 1; k <= n; k++) {
    factor *= v;
    const cf = c + (k === n ? bond.face : 0);
    const pv = cf * factor;
    price += pv;
    weighted += k * pv;
    weighted2 += k * (k + 1) * pv;
  }

  const macaulayPeriods = price > 0 ? weighted / price : 0;
  const macaulay = macaulayPeriods / f;
  const modified = macaulay / (1 + j);
  const convexity = price > 0 ? weighted2 / (price * (1 + j) * (1 + j) * f * f) : 0;

  return {
    coupons: n,
    coupon: c,
    price,
    pricePercent: bond.face > 0 ? (price / bond.face) * 100 : 0,
    macaulay,
    modified,
    convexity,
    dv01: bondPrice(bond, bond.yieldPercent) - bondPrice(bond, bond.yieldPercent + 0.01),
    currentYield: price > 0 ? ((c * f) / price) * 100 : 0,
  };
}

/**
 * The yield that makes the bond worth a given price.
 *
 * Price falls strictly as yield rises for any bond with non-negative flows, so
 * bisection cannot miss. Null if the price is outside what any yield in the
 * bracket produces.
 */
export function solveYield(bond: BondWorld, price: number): number | null {
  /* −40% to +100% a year, the same range a saved file allows. Wider is
   * mathematically fine — a semi-annual yield of −73% exists — but a price
   * that needs one is a typo, and saying "no yield fits" is the honest reply. */
  let lo = -40;
  let hi = 100;
  const g = (y: number) => bondPrice(bond, y) - price;
  if (!(g(lo) >= 0 && g(hi) <= 0)) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (g(mid) > 0) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-12) break;
  }
  return (lo + hi) / 2;
}

/** Price, its duration tangent and the convexity-corrected parabola across a
 * range of yields, for the chart. */
export function priceYieldCurve(
  bond: BondWorld,
  fromPercent: number,
  toPercent: number,
  samples = 300,
): { xs: Float64Array; price: Float64Array; tangent: Float64Array; convex: Float64Array } {
  const a = analyseBond(bond);
  const xs = new Float64Array(samples + 1);
  const price = new Float64Array(samples + 1);
  const tangent = new Float64Array(samples + 1);
  const convex = new Float64Array(samples + 1);
  for (let i = 0; i <= samples; i++) {
    const y = fromPercent + ((toPercent - fromPercent) * i) / samples;
    const dy = (y - bond.yieldPercent) / 100;
    xs[i] = y;
    price[i] = bondPrice(bond, y);
    tangent[i] = a.price * (1 - a.modified * dy);
    convex[i] = a.price * (1 - a.modified * dy + 0.5 * a.convexity * dy * dy);
  }
  return { xs, price, tangent, convex };
}
