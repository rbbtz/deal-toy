import { z } from "zod";

/** Money is in millions of dollars. Percentages are stored as whole numbers, the way people type them. */
const num = (min: number, max: number, fallback: number) =>
  z
    .number()
    .transform((v) => Math.min(max, Math.max(min, v)))
    .catch(fallback);

/** A shared link can come from anyone, so every field is checked and held to a sensible range. */
export const DealSchema = z.object({
  name: z.string().trim().min(1).max(40).catch("Untitled company"),
  revenue: num(1, 20000, 120),
  margin: num(1, 80, 18),
  growth: num(-20, 40, 5),
  marginGain: num(-15, 25, 2),
  entry: num(2, 30, 10),
  exit: num(2, 30, 10),
  years: num(3, 7, 5).transform(Math.round),
  senior: num(0, 8, 4),
  junior: num(0, 4, 1),
  seniorRate: num(0, 20, 9),
  juniorRate: num(0, 20, 12.5),
  amort: num(0, 20, 1),
  sweep: num(0, 100, 100),
  tax: num(0, 50, 26),
  capex: num(0, 40, 2.5),
  da: num(0, 40, 3),
  nwc: num(-40, 60, 10),
  fees: num(0, 10, 3),
  cash: num(0, 500, 5),
  revolver: num(0, 2000, 15),
  cushion: num(0, 100, 35),
  pool: num(0, 30, 10),
  addOn: num(0, 1000, 0),
  addOnYears: num(0, 7, 0).transform(Math.round),
  addOnMultiple: num(1, 30, 6),
  drop: num(0, 60, 0),
  dropYear: num(1, 7, 2).transform(Math.round),
});
export type Deal = z.infer<typeof DealSchema>;

/** In a bad year, each 10% of lost sales also takes 3 points of margin, because rent and salaries do not shrink with sales. */
export const FIXED_COST_DRAG = 0.3;
/** Federal limit on deductible business interest, as a share of EBITDA (section 163(j)). */
export const INTEREST_CAP = 0.3;

export interface Year {
  year: number;
  addRevenue: number;
  growth: number;
  coreRevenue: number;
  addedRevenue: number;
  revenue: number;
  margin: number;
  ebitda: number;
  addOnCost: number;
  interest: number;
  tax: number;
  capex: number;
  nwc: number;
  freeCash: number;
  mandatory: number;
  sweep: number;
  senior: number;
  junior: number;
  revolver: number;
  cash: number;
  netDebt: number;
  leverage: number;
  coverage: number;
  breach: boolean;
  dry: boolean;
}

export type DriverKey = "sales" | "margin" | "addOns" | "multiple" | "debt" | "fees" | "pool" | "lenders";
export interface Result {
  ebitda0: number;
  price: number;
  fees: number;
  senior0: number;
  junior0: number;
  equity: number;
  limit: number;
  years: Year[];
  exitValue: number;
  exitEquity: number;
  pool: number;
  proceeds: number;
  multiple: number;
  irr: number;
  drivers: Record<DriverKey, number>;
  trouble: { year: number; kind: "limit" | "cash" } | null;
}

export function run(d: Deal): Result {
  const m0 = d.margin / 100;
  const ebitda0 = d.revenue * m0;
  const price = d.entry * ebitda0;
  const fees = (d.fees / 100) * price;
  const senior0 = d.senior * ebitda0;
  const junior0 = d.junior * ebitda0;
  const equity = price + fees + d.cash - senior0 - junior0;
  const limit = ((senior0 + junior0 - d.cash) / ebitda0) * (1 + d.cushion / 100);

  let core = d.revenue;
  let added = 0;
  let senior = senior0;
  let raised = senior0;
  let revolver = 0;
  let cash = d.cash;
  const years: Year[] = [];

  for (let t = 1; t <= d.years; t++) {
    const bad = d.drop > 0 && t === d.dropYear;
    const growth = bad ? -d.drop / 100 : d.growth / 100;
    const buys = t <= d.addOnYears ? d.addOn : 0;
    const addRevenue = buys / m0;
    const before = core + added;
    core *= 1 + growth;
    added = (added + addRevenue) * (1 + growth);
    const revenue = core + added;
    const margin = m0 + ((d.marginGain / 100) * t) / d.years - (bad ? (d.drop / 100) * FIXED_COST_DRAG : 0);
    const ebitda = revenue * margin;

    // Add-ons close on the first day of the year and are paid for with new senior debt.
    const addOnCost = buys * d.addOnMultiple;
    const open = senior + addOnCost;
    raised += addOnCost;
    const interest = ((open + revolver) * d.seniorRate + junior0 * d.juniorRate) / 100;
    const deductible = Math.min(interest, INTEREST_CAP * Math.max(0, ebitda));
    const tax = (d.tax / 100) * Math.max(0, ebitda - (d.da / 100) * revenue - deductible);
    const capex = (d.capex / 100) * revenue;
    const nwc = (d.nwc / 100) * (revenue - before - addRevenue);
    const freeCash = ebitda - interest - tax - capex - nwc;

    const mandatory = Math.min(open, (d.amort / 100) * raised);
    const spare = cash + freeCash - mandatory - d.cash;
    const left = Math.max(0, spare - revolver);
    revolver = Math.max(0, revolver - spare);
    const sweep = Math.min(open - mandatory, (d.sweep / 100) * left);
    senior = open - mandatory - sweep;
    cash = d.cash + left - sweep;

    const netDebt = senior + junior0 + revolver - cash;
    const leverage = ebitda > 0 ? netDebt / ebitda : netDebt > 0 ? Number.POSITIVE_INFINITY : 0;
    years.push({
      year: t,
      addRevenue,
      growth,
      coreRevenue: core,
      addedRevenue: added,
      revenue,
      margin,
      ebitda,
      addOnCost,
      interest,
      tax,
      capex,
      nwc,
      freeCash,
      mandatory,
      sweep,
      senior,
      junior: junior0,
      revolver,
      cash,
      netDebt,
      leverage,
      coverage: interest > 0 ? ebitda / interest : Number.POSITIVE_INFINITY,
      breach: leverage > limit + 1e-9,
      dry: revolver > d.revolver + 1e-9,
    });
  }

  const end = years[years.length - 1] as Year;
  const exitValue = d.exit * Math.max(0, end.ebitda);
  const raw = exitValue - end.netDebt;
  const exitEquity = Math.max(0, raw);
  const pool = (d.pool / 100) * Math.max(0, exitEquity - equity);
  const proceeds = exitEquity - pool;
  const spent = years.reduce((n, y) => n + y.addOnCost, 0);
  const drivers = {
    sales: (end.coreRevenue - d.revenue) * m0 * d.entry,
    margin: end.revenue * (end.margin - m0) * d.entry,
    addOns: end.addedRevenue * m0 * d.entry - spent,
    multiple: exitValue - d.entry * end.ebitda,
    debt: senior0 + junior0 - d.cash - end.netDebt + spent,
    fees: -fees,
    pool: -pool,
    lenders: exitEquity - raw,
  };
  const multiple = equity > 0 ? proceeds / equity : 0;
  const first = years.find((y) => y.breach || y.dry);
  return {
    ebitda0,
    price,
    fees,
    senior0,
    junior0,
    equity,
    limit,
    years,
    exitValue,
    exitEquity,
    pool,
    proceeds,
    multiple,
    irr: multiple > 0 ? multiple ** (1 / d.years) - 1 : -1,
    drivers,
    trouble: first ? { year: first.year, kind: first.breach ? "limit" : "cash" } : null,
  };
}

/** Halve the gap until the answer is exact to well below a rounding step. */
function search(low: number, high: number, ok: (x: number) => boolean) {
  let a = low;
  let b = high;
  for (let i = 0; i < 50; i++) {
    const mid = (a + b) / 2;
    if (ok(mid)) a = mid;
    else b = mid;
  }
  return a;
}

/** The highest price, as a multiple of EBITDA, that still earns the target. Debt and exit multiple stay where they are. */
export function mostToPay(d: Deal, target: number): number | null {
  const earns = (entry: number) => {
    const r = run({ ...d, entry });
    return r.equity <= 0 || r.irr >= target / 100;
  };
  const floor = Math.max(1, d.senior + d.junior);
  if (!earns(floor + 0.05)) return null;
  return search(floor + 0.05, 60, earns);
}

/** The smallest fall in sales in one bad year that breaks a loan limit or runs out of cash. Null means it survives a 60% fall. */
export function breakingPoint(d: Deal, dropYear = d.dropYear): number | null {
  const holds = (drop: number) => run({ ...d, drop, dropYear }).trouble === null;
  if (!holds(0)) return 0;
  if (holds(60)) return null;
  return search(0, 60, holds);
}

/** Investors get their money back plus 8% a year first. The firm then catches up to a fifth of the profit, and the rest splits 80 and 20. */
export function split(invested: number, proceeds: number, years: number) {
  const hurdle = invested * 1.08 ** years;
  const first = Math.min(proceeds, hurdle);
  const catchUp = Math.min(Math.max(0, proceeds - hurdle), Math.max(0, hurdle - invested) * 0.25);
  const rest = Math.max(0, proceeds - hurdle - catchUp);
  return { investors: first + rest * 0.8, firm: catchUp + rest * 0.2 };
}

export const BASE: Deal = DealSchema.parse({ name: "Fairlead Home Services", addOn: 4, addOnYears: 3 });
export const DEALS: { title: string; note: string; deal: Deal }[] = [
  { title: "Buy and build", note: "A heating and cooling company that buys smaller rivals", deal: BASE },
  {
    title: "Grow fast",
    note: "A software company bought at a high price",
    deal: DealSchema.parse({
      name: "Ledgerline Software",
      revenue: 90,
      margin: 30,
      growth: 13,
      marginGain: 5,
      entry: 15,
      exit: 14,
      senior: 5,
      junior: 0,
      capex: 1.5,
      da: 3,
      nwc: 0,
      revolver: 20,
      cash: 10,
    }),
  },
  {
    title: "Pay down debt",
    note: "A steady packaging maker that grows slowly",
    deal: DealSchema.parse({
      name: "Tillbury Packaging",
      revenue: 310,
      margin: 13,
      growth: 2.5,
      marginGain: 1,
      entry: 7.5,
      exit: 7.5,
      senior: 3.5,
      junior: 1,
      amort: 5,
      capex: 3,
      da: 3.5,
      nwc: 12,
      revolver: 25,
      cash: 8,
    }),
  },
];
