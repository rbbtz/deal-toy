import { useId } from "react";
import { money, pct, short, times } from "./format";
import type { Deal, DriverKey, Result, Year } from "./model";
import { DRIVER } from "./words";

interface RowProps {
  label: string;
  value: string;
  left: number;
  width: number;
  tone: string;
  strong?: boolean;
}
const Row = ({ label, value, left, width, tone, strong }: RowProps) => (
  <div className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-1.5 sm:grid-cols-[12.5rem_1fr_7rem] ${strong ? "font-bold" : ""}`}>
    <dt>{label}</dt>
    <dd className="order-2 text-right tabular-nums sm:order-3">{value}</dd>
    <div aria-hidden="true" className="relative order-3 col-span-2 h-6 bg-page sm:order-2 sm:col-span-1">
      <i className="absolute inset-y-0" style={{ left: `${left}%`, width: `${Math.max(0.4, width)}%`, background: tone }} />
    </div>
  </div>
);

/** Each bar starts where the last one stopped, so the eye can add them up. */
export function Bridge({ r }: { r: Result }) {
  const keys = (Object.keys(DRIVER) as DriverKey[]).filter((k) => Math.abs(r.drivers[k]) > 0.05);
  let at = r.equity;
  const steps = keys.map((k) => {
    const from = at;
    at += r.drivers[k];
    return { k, v: r.drivers[k], a: Math.min(from, at), b: Math.max(from, at) };
  });
  const top = Math.max(r.equity, r.proceeds, ...steps.map((s) => s.b), 1);
  const low = Math.min(0, ...steps.map((s) => s.a));
  const spot = (v: number) => ((v - low) / (top - low)) * 100;
  return (
    <dl className="mt-4">
      <Row label="Equity put in" value={short(r.equity)} left={spot(0)} width={spot(r.equity) - spot(0)} tone="var(--color-desk)" strong />
      {steps.map((s) => (
        <Row
          key={s.k}
          label={DRIVER[s.k]}
          value={`${s.v > 0 ? "+" : ""}${short(s.v)}`}
          left={spot(s.a)}
          width={spot(s.b) - spot(s.a)}
          tone={s.v < 0 ? "var(--color-note)" : "#111111"}
        />
      ))}
      <Row label="Back to the fund" value={short(r.proceeds)} left={spot(0)} width={spot(r.proceeds) - spot(0)} tone="var(--color-desk)" strong />
    </dl>
  );
}

export function LoanChart({ plan, bad, limit, dropped }: { plan: Year[]; bad: Year[]; limit: number; dropped: boolean }) {
  const id = useId();
  const w = 640;
  const h = 300;
  const cap = Math.max(limit * 1.55, ...plan.map((y) => (Number.isFinite(y.leverage) ? y.leverage : 0)));
  const px = (t: number) => 46 + ((t - 1) / Math.max(1, plan.length - 1)) * (w - 150);
  const py = (v: number) => h - 38 - (Math.min(cap, Math.max(0, v)) / cap) * (h - 62);
  const path = (ys: Year[]) => ys.map((y, i) => `${i ? "L" : "M"}${px(y.year).toFixed(1)},${py(y.leverage).toFixed(1)}`).join("");
  const step = cap > 9 ? 3 : cap > 5 ? 2 : 1;
  const last = plan[plan.length - 1] as Year;
  const worst = bad.reduce((a, b) => (b.leverage > a.leverage ? b : a));
  const lastBad = bad[bad.length - 1] as Year;
  const apart = dropped && Math.abs(py(lastBad.leverage) - py(last.leverage)) > 18;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-labelledby={id} className="mt-3 w-full">
      <title
        id={id}
      >{`Debt as a multiple of EBITDA each year against a loan limit of ${times(limit)}. In the bad case it peaks at ${times(worst.leverage)} in year ${worst.year}.`}</title>
      <rect x={46} y={py(cap)} width={w - 150} height={py(limit) - py(cap)} fill="#d9211a" opacity={0.17} />
      <line x1={46} x2={w - 104} y1={py(limit)} y2={py(limit)} stroke="#d9211a" strokeWidth={2} />
      <text x={w - 96} y={py(limit) + 5} fontSize={14} fontWeight={650} fill="#d9211a">{`Limit ${times(limit)}`}</text>
      {Array.from({ length: Math.floor(cap / step) + 1 }, (_, i) => i * step).map((v) => (
        <text key={v} x={36} y={py(v) + 5} fontSize={14} textAnchor="end" fill="#4d4d4d">{`${v}x`}</text>
      ))}
      {plan.map((y) => (
        <text key={y.year} x={px(y.year)} y={h - 10} fontSize={14} textAnchor="middle" fill="#4d4d4d">{`Year ${y.year}`}</text>
      ))}
      <path d={path(plan)} fill="none" stroke="#2447ff" strokeWidth={3} />
      {dropped && <path d={path(bad)} fill="none" stroke="#111111" strokeWidth={3.5} />}
      {(dropped ? bad : plan).map((y) => (
        <circle
          key={y.year}
          cx={px(y.year)}
          cy={py(y.leverage)}
          r={5.5}
          fill={y.leverage > limit ? "#d9211a" : dropped ? "#111111" : "#2447ff"}
          stroke="white"
          strokeWidth={2}
        />
      ))}
      <text x={w - 96} y={py(last.leverage) + 5} fontSize={14} fontWeight={650} fill="#2447ff">
        {dropped && !apart ? "" : "The plan"}
      </text>
      {dropped && (
        <text x={w - 96} y={py(lastBad.leverage) + 5} fontSize={14} fontWeight={650} fill="#111111">
          {apart ? "Bad year" : "Both"}
        </text>
      )}
    </svg>
  );
}

export function Grid({
  rows,
  cols,
  cell,
  deal,
  target,
  onPick,
}: {
  rows: number[];
  cols: number[];
  cell: (entry: number, exit: number) => number;
  deal: Deal;
  target: number;
  onPick: (entry: number, exit: number) => void;
}) {
  return (
    <div className="relative mt-4 overflow-x-auto">
      <table className="w-full min-w-[34rem] border-separate border-spacing-[3px] text-center tabular-nums">
        <caption className="sr-only">Yearly return for each purchase and exit price</caption>
        <thead>
          <tr>
            <th scope="col" className="w-24 text-left font-semibold leading-tight">
              Buy at
            </th>
            {cols.map((c) => (
              <th key={c} scope="col" className="font-semibold">{`Sell ${times(c)}`}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e}>
              <th scope="row" className="text-left font-semibold">
                {times(e)}
              </th>
              {cols.map((c) => {
                const v = cell(e, c);
                const good = v >= target / 100;
                const now = e === deal.entry && c === deal.exit;
                const tone = good ? "bg-equity text-ink" : v < 0 ? "bg-note text-white" : "bg-page text-ink";
                return (
                  <td key={c} className="p-0">
                    <button
                      type="button"
                      aria-pressed={now}
                      onClick={() => onPick(e, c)}
                      className={`w-full py-2 ${tone} ${now ? "font-bold outline-3 outline-desk" : ""} hover:outline-2 hover:outline-desk`}
                    >
                      {Number.isFinite(v) ? pct(v, 0) : "n/a"}
                      <span className="sr-only">{` buying at ${times(e)} and selling at ${times(c)}`}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const LINES: [string, (y: Year) => string, boolean?][] = [
  ["Sales", (y) => y.revenue.toFixed(1)],
  ["EBITDA", (y) => y.ebitda.toFixed(1), true],
  ["Interest", (y) => (-y.interest).toFixed(1)],
  ["Tax", (y) => (-y.tax).toFixed(1)],
  ["Capital spending", (y) => (-y.capex).toFixed(1)],
  ["Working capital", (y) => (-y.nwc).toFixed(1)],
  ["Free cash flow", (y) => y.freeCash.toFixed(1), true],
  ["Paid for add-ons", (y) => (-y.addOnCost).toFixed(1)],
  ["Debt minus cash", (y) => y.netDebt.toFixed(1), true],
  ["Debt, times EBITDA", (y) => times(y.leverage, 2)],
  ["EBITDA, times interest", (y) => times(y.coverage, 2)],
];
export function YearTable({ years }: { years: Year[] }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need to scroll this wide table.
    <section tabIndex={0} aria-label="Yearly model" className="relative mt-3 overflow-x-auto">
      <table className="w-full min-w-[36rem] text-right tabular-nums">
        <caption className="sr-only">Yearly model in millions of dollars</caption>
        <thead>
          <tr className="border-ink border-b-2">
            <th scope="col" className="py-1.5 text-left font-semibold">
              $ millions
            </th>
            {years.map((y) => (
              <th key={y.year} scope="col" className="py-1.5 pl-3 font-semibold">{`Year ${y.year}`}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {LINES.map(([label, f, strong]) => (
            <tr key={label} className={`border-rule border-b ${strong ? "font-bold" : ""}`}>
              <th scope="row" className="py-1.5 text-left font-[inherit]">
                {label}
              </th>
              {years.map((y) => (
                <td key={y.year} className="py-1.5 pl-3">
                  {f(y)
                    .replace(/^-0\.0$/, "0.0")
                    .replace("-", "\u2212")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function SplitBar({ parts }: { parts: { name: string; value: number; tone: string; note: string }[] }) {
  const sum = parts.reduce((n, p) => n + p.value, 0) || 1;
  return (
    <>
      <div aria-hidden="true" className="mt-4 flex h-9 gap-[2px]">
        {parts.map((p) => p.value > 0 && <i key={p.name} style={{ width: `${(p.value / sum) * 100}%`, background: p.tone }} />)}
      </div>
      <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-3">
        {parts.map((p) => (
          <div key={p.name}>
            <dt className="flex items-center gap-2 font-semibold">
              <i aria-hidden="true" className="size-3 shrink-0" style={{ background: p.tone }} />
              {p.name}
            </dt>
            <dd className="font-display font-extrabold text-2xl tracking-tight">{money(p.value)}</dd>
            <dd className="text-soft leading-snug">{p.note}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
