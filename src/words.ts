import { money, pct, times } from "./format";
import type { Deal, DriverKey, Result } from "./model";

const MAIN: Partial<Record<DriverKey, string>> = {
  sales: "Sales growth does the most.",
  margin: "Better margins do the most.",
  addOns: "Buying rivals for less does the most.",
  multiple: "Selling at a higher multiple does the most.",
  debt: "Paying down debt does the most.",
};
export const DRIVER: Record<DriverKey, string> = {
  sales: "Sales growth",
  margin: "Better margins",
  addOns: "Add-ons bought for less",
  multiple: "Change in the multiple",
  debt: "Paying down debt",
  fees: "Deal costs",
  pool: "Management share",
  lenders: "Loss carried by lenders",
};

export function headline(r: Result): [string, string] {
  if (r.equity <= 0) return ["The loans are larger than the price.", "Lower the debt or raise the price."];
  if (r.proceeds <= 0) return ["This deal loses everything.", "The debt is worth more than the company at the exit."];
  if (r.multiple < 1) return [`This deal loses ${pct(1 - r.multiple, 0)} of the money.`, ""];
  const top = (Object.keys(MAIN) as DriverKey[]).reduce((a, b) => (r.drivers[b] > r.drivers[a] ? b : a));
  return [`This deal returns ${r.multiple.toFixed(1)} times the money.`, MAIN[top] ?? ""];
}

export function memo(d: Deal, r: Result, target: number, most: number | null, edge: number | null) {
  const [a, b] = headline(r);
  const drivers = (Object.keys(DRIVER) as DriverKey[]).filter((k) => Math.abs(r.drivers[k]) > 0.05).map((k) => `- ${DRIVER[k]}: ${money(r.drivers[k])}`);
  return [
    d.name,
    `${a} ${b}`.trim(),
    "",
    `Price: ${money(r.price)} (${times(d.entry)} EBITDA of ${money(r.ebitda0)})`,
    `Equity: ${money(r.equity)}. Senior loan: ${money(r.senior0)}. Junior loan: ${money(r.junior0)}.`,
    `Return after ${d.years} years: ${times(r.multiple, 2)} and ${pct(r.irr)} a year`,
    "",
    "Where the gain comes from",
    ...drivers,
    "",
    most === null
      ? `No price above the debt earns ${target}% a year.`
      : `Most we can pay for ${target}% a year: ${times(most)} EBITDA, or ${money(most * r.ebitda0)}`,
    edge === null
      ? `The loans survive a 60% fall in sales in year ${d.dropYear}.`
      : `Breaking point in year ${d.dropYear}: a ${edge.toFixed(0)}% fall in sales`,
  ].join("\n");
}
