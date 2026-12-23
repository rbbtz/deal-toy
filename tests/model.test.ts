import { describe, expect, it } from "vitest";
import { BASE, breakingPoint, DEALS, type Deal, DealSchema, mostToPay, run, split } from "../src/model";

const plain = (over: Partial<Deal> = {}): Deal => ({
  ...DealSchema.parse({ name: "Test" }),
  growth: 0,
  marginGain: 0,
  fees: 0,
  cash: 0,
  nwc: 0,
  tax: 0,
  capex: 0,
  da: 0,
  pool: 0,
  amort: 0,
  junior: 0,
  ...over,
});
const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe("returns", () => {
  it("matches a deal worked out by hand", () => {
    // EBITDA 21.6, price 216, loan 86.4 at 10%, everything else off, one bullet at year 3.
    const d = plain({ seniorRate: 10, years: 3, sweep: 100 });
    const r = run(d);
    expect(r.equity).toBeCloseTo(129.6, 6);
    const y1 = 86.4 - (21.6 - 8.64);
    const y2 = y1 - (21.6 - y1 * 0.1);
    const y3 = y2 - (21.6 - y2 * 0.1);
    expect(r.years[2]?.senior).toBeCloseTo(y3, 6);
    expect(r.multiple).toBeCloseTo((216 - y3) / 129.6, 6);
    expect(r.irr).toBeCloseTo(((216 - y3) / 129.6) ** (1 / 3) - 1, 9);
  });
  it("explains every dollar of the gain, in good deals and bad ones", () => {
    const cases = [...DEALS.map((x) => x.deal), { ...BASE, drop: 40 }, { ...BASE, exit: 2 }, { ...BASE, growth: -10, exit: 4 }];
    for (const d of cases) {
      const r = run(d);
      expect(total(r.drivers)).toBeCloseTo(r.proceeds - r.equity, 6);
    }
  });
  it("uses and sources match at closing", () => {
    const r = run(BASE);
    expect(r.senior0 + r.junior0 + r.equity).toBeCloseTo(r.price + r.fees + BASE.cash, 9);
  });
  it("never lets the fund lose more than it put in", () => {
    const r = run({ ...BASE, exit: 2, growth: -20 });
    expect(r.proceeds).toBe(0);
    expect(r.irr).toBe(-1);
    expect(r.drivers.lenders).toBeGreaterThan(0);
  });
});

describe("cash and loans", () => {
  it("rolls debt and cash forward without losing a dollar", () => {
    for (const d of [BASE, { ...BASE, drop: 35 }, { ...BASE, sweep: 30, amort: 8 }]) {
      let net = run(d).senior0 + run(d).junior0 - d.cash;
      for (const y of run(d).years) {
        net += y.addOnCost - y.freeCash;
        expect(y.netDebt).toBeCloseTo(net, 6);
        expect(y.senior).toBeGreaterThanOrEqual(-1e-9);
        expect(y.cash).toBeGreaterThanOrEqual(d.cash - 1e-9);
      }
    }
  });
  it("caps the interest deduction at 30% of EBITDA", () => {
    const y = run(plain({ senior: 8, seniorRate: 12, tax: 25 })).years[0];
    expect(y?.interest).toBeCloseTo(8 * 21.6 * 0.12, 6);
    expect(y?.tax).toBeCloseTo(0.25 * (21.6 - 0.3 * 21.6), 6);
  });
  it("draws the credit line only when cash runs short", () => {
    expect(run(BASE).years.every((y) => y.revolver === 0)).toBe(true);
    expect(run({ ...BASE, drop: 45 }).years.some((y) => y.revolver > 0)).toBe(true);
  });
});

describe("answers", () => {
  it("finds the most you can pay for a target return", () => {
    const top = mostToPay(BASE, 20) as number;
    expect(run({ ...BASE, entry: top }).irr).toBeCloseTo(0.2, 6);
    expect(run({ ...BASE, entry: top + 0.1 }).irr).toBeLessThan(0.2);
  });
  it("finds the fall in sales that breaks the loan", () => {
    const edge = breakingPoint(BASE, 2) as number;
    expect(run({ ...BASE, drop: edge - 0.01, dropYear: 2 }).trouble).toBeNull();
    expect(run({ ...BASE, drop: edge + 0.01, dropYear: 2 }).trouble?.year).toBe(2);
  });
  it("pays investors first, then the firm catches up to a fifth", () => {
    expect(split(100, 90, 5)).toEqual({ investors: 90, firm: 0 });
    const s = split(100, 300, 5);
    expect(s.firm).toBeCloseTo(40, 6);
    expect(s.investors + s.firm).toBeCloseTo(300, 6);
  });
});

describe("shared links", () => {
  it("repairs bad values instead of trusting them", () => {
    const d = DealSchema.parse({ name: "x".repeat(90), entry: 9999, growth: "lots", years: 4.4 });
    expect(d).toMatchObject({ name: "Untitled company", entry: 30, growth: 5, years: 4 });
  });
});
