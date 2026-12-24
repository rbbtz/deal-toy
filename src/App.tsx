import { Component, lazy, type ReactNode, Suspense, useEffect, useMemo, useState } from "react";
import { Bridge, Grid, LoanChart, SplitBar, YearTable } from "./Charts";
import { Slider, Terms } from "./Controls";
import { money, pct, short, times } from "./format";
import { BASE, breakingPoint, DEALS, type Deal, DealSchema, mostToPay, run, split } from "./model";
import { headline, memo } from "./words";

const Toy = lazy(() => import("./Toy"));

function fromLink(): Deal {
  try {
    const raw = decodeURIComponent(location.hash.slice(1));
    return raw ? { ...DealSchema.parse({ ...BASE, ...JSON.parse(raw) }), drop: 0 } : BASE;
  } catch {
    return BASE;
  }
}
const linkFor = (d: Deal) => `${location.href.split("#")[0]}#${encodeURIComponent(JSON.stringify(d))}`;

/** If the 3D block cannot start, the picture behind it stays and the page keeps working. */
class Quiet extends Component<{ children: ReactNode }, { off: boolean }> {
  state = { off: false };
  static getDerivedStateFromError() {
    return { off: true };
  }
  render() {
    return this.state.off ? null : this.props.children;
  }
}

function Panel({ title, children, note }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-ink border-t-8 bg-white pt-4 pb-7">
      <h2 className="h-section">{title}</h2>
      {note && <p className="mt-1.5 max-w-[64ch] text-soft">{note}</p>}
      {children}
    </section>
  );
}

export default function App() {
  const [deal, setDeal] = useState<Deal>(fromLink);
  const [year, setYear] = useState(0);
  const [drop, setDrop] = useState(15);
  const [target, setTarget] = useState(20);
  const [said, setSaid] = useState("");
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  const set = (patch: Partial<Deal>) => setDeal((d) => ({ ...DealSchema.parse({ ...d, ...patch }), name: patch.name ?? d.name }));
  const load = (d: Deal) => {
    setDeal(d);
    setYear(0);
  };

  // The 3D code is large, so a still picture stands in until someone moves, touches or types. Other deals have no picture, so they load it at once.
  useEffect(() => {
    if (ready) return;
    const go = () => setReady(true);
    if (deal.name !== BASE.name) return go();
    const signs = ["pointermove", "pointerdown", "keydown", "scroll"] as const;
    for (const s of signs) addEventListener(s, go, { once: true, passive: true });
    return () => {
      for (const s of signs) removeEventListener(s, go);
    };
  }, [ready, deal.name]);
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(""), 3500);
    return () => clearTimeout(t);
  }, [said]);

  const dropYear = Math.min(deal.dropYear, deal.years);
  const r = useMemo(() => run({ ...deal, drop: 0 }), [deal]);
  const bad = useMemo(() => run({ ...deal, drop, dropYear }), [deal, drop, dropYear]);
  const edges = useMemo(() => Array.from({ length: deal.years }, (_, i) => breakingPoint({ ...deal, drop: 0 }, i + 1)), [deal]);
  const most = useMemo(() => (r.equity > 0 ? mostToPay({ ...deal, drop: 0 }, target) : null), [deal, target, r.equity]);
  const edge = edges[dropYear - 1] ?? null;
  const [line, reason] = headline(r);

  const at = Math.min(year, deal.years);
  const y = r.years[at - 1];
  const value = (t: number) => {
    const e = t ? (r.years[t - 1]?.ebitda ?? 0) : r.ebitda0;
    return Math.max(0, e) * (deal.entry + ((deal.exit - deal.entry) * t) / deal.years);
  };
  const senior = y ? y.senior + y.revolver : r.senior0;
  const junior = y ? y.junior : r.junior0;
  const cash = y ? y.cash : deal.cash;
  const worth = value(at);
  // At closing the equity is what was paid in, which includes the deal costs.
  const mine = at ? Math.max(0, worth + cash - senior - junior) : Math.max(0, r.equity);
  const tallest = Math.max(...Array.from({ length: deal.years + 1 }, (_, t) => value(t) + (r.years[t - 1]?.cash ?? deal.cash)));
  const name = deal.name.trim() || "Untitled company";
  const engraving = [name, `$${Math.round(r.price).toLocaleString("en-US")},000,000`, "Leveraged buyout"];

  const near = (v: number, step: number) => [-3, -2, -1, 0, 1, 2, 3].map((k) => Math.round((v + k * step) * 100) / 100).filter((q) => q >= 2 && q <= 30);
  const share = split(r.equity, r.proceeds, deal.years);

  const copy = async (t: string, ok: string) => {
    try {
      await navigator.clipboard.writeText(t);
      setSaid(ok);
    } catch {
      setSaid("Your browser blocked copying");
    }
  };
  const excel = async () => {
    const { workbook } = await import("./excel");
    const url = URL.createObjectURL(
      new Blob([workbook({ ...deal, name, drop: 0, dropYear })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "deal"
    }-model.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaid("Excel file saved");
  };

  return (
    <>
      <header className="note on-desk text-white">
        <div className="mx-auto grid max-w-[84rem] grid-cols-[minmax(0,1fr)] gap-x-10 px-4 pt-9 pb-7 sm:px-10 lg:grid-cols-[1.08fr_1fr]">
          <div className="flex flex-col">
            <p className="font-bold">Deal Toy</p>
            <h1 className="mt-6 max-w-[13ch] font-display font-black text-[clamp(2.4rem,5.5vw,4.9rem)] leading-[0.94] tracking-[-0.05em] lg:mt-10">{line}</h1>
            <p className="mt-4 max-w-[46ch] text-[1.2rem] leading-snug">
              {reason} {r.equity > 0 && r.multiple > 0 && `That is ${pct(r.irr)} a year for ${deal.years}\u00a0years.`}
            </p>
            <fieldset className="mt-7">
              <legend className="mb-2 font-semibold">Start with a sample deal</legend>
              <div className="flex flex-wrap gap-2">
                {DEALS.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    aria-pressed={deal.name === s.deal.name}
                    title={s.note}
                    onClick={() => load(s.deal)}
                    className="border-3 border-white px-4 py-2 font-semibold hover:bg-white/15 aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-ink"
                  >
                    {s.title}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-white">{DEALS.find((s) => s.deal.name === deal.name)?.note ?? "Your own deal"}</p>
            </fieldset>
          </div>

          <div>
            <div className="relative mx-auto h-[23rem] w-full max-w-[34rem] cursor-grab sm:h-[30rem]">
              <img
                src="toy.webp"
                alt=""
                width={1088}
                height={928}
                fetchPriority="high"
                className={`absolute inset-0 size-full object-cover ${deal.name === BASE.name && !loaded ? "" : "opacity-0"}`}
              />
              {ready && (
                <Quiet>
                  <Suspense fallback={null}>
                    <Toy layers={{ senior, junior, equity: mine, most: tallest }} lines={engraving} still={still} onReady={() => setLoaded(true)} />
                  </Suspense>
                </Quiet>
              )}
            </div>
          </div>

          <div className="mt-2 grid items-end gap-x-10 gap-y-5 border-white border-t-4 pt-5 lg:col-span-2 lg:grid-cols-[1.08fr_1fr]">
            <Slider
              dark
              label="Move through the deal"
              min={0}
              max={deal.years}
              value={at}
              shown={at === 0 ? "At closing" : at === deal.years ? `Year ${at}, the exit` : `Year ${at}`}
              onChange={setYear}
            />
            <dl className="grid grid-cols-3 gap-3" aria-live="polite">
              {(
                [
                  ["Equity", mine, "bg-equity"],
                  ["Junior loan", junior, "bg-junior"],
                  ["Senior loan", senior, "bg-senior"],
                ] as const
              ).map(([k, v, c]) => (
                <div key={k}>
                  <dt className="flex items-center gap-2">
                    <i aria-hidden="true" className={`size-3 shrink-0 ${c}`} />
                    {k}
                  </dt>
                  <dd className="font-black font-display text-[clamp(1.2rem,2.3vw,2rem)] leading-tight tracking-[-0.04em]">{short(v)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[84rem] grid-cols-[minmax(0,1fr)] items-start gap-9 px-4 py-6 sm:px-10 lg:grid-cols-[21.5rem_minmax(0,1fr)]">
        <aside
          className="border-note border-t-8 bg-white pt-4 pr-2 pb-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto"
          aria-label="Terms of the deal"
        >
          <h2 className="h-section mb-4">The terms</h2>
          <Terms deal={deal} set={set} />
        </aside>

        <div className="min-w-0 space-y-4">
          <Panel
            title="Where the gain comes from"
            note="Sales growth and better margins come from running the company well. The rest depends on debt and on the prices paid."
          >
            <Bridge r={r} />
          </Panel>

          <Panel
            title={
              edge === null
                ? `The loans survive a 60% fall in sales in year ${dropYear}`
                : edge === 0
                  ? "The plan itself breaks the loan limit"
                  : `A ${edge.toFixed(0)}% fall in sales in year ${dropYear} breaks the loans`
            }
            note="Sales fall once, then grow again from the lower base. Each 10% of lost sales also takes 3 points of margin that year, because rent and salaries do not shrink."
          >
            <div className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
              <Slider label="Sales fall by" min={0} max={60} value={drop} shown={`${drop}%`} onChange={setDrop} />
              <Slider label="In year" min={1} max={deal.years} value={dropYear} shown={String(dropYear)} onChange={(v) => set({ dropYear: v })} />
            </div>
            <LoanChart plan={r.years} bad={bad.years} limit={r.limit} dropped={drop > 0} />
            <p className="mt-2 max-w-[64ch] font-semibold" role="status">
              {bad.trouble
                ? bad.trouble.kind === "limit"
                  ? `The loan limit breaks in year ${bad.trouble.year}. `
                  : `The credit line runs out in year ${bad.trouble.year}. `
                : "The loans hold. "}
              {bad.proceeds > 0
                ? `If the lenders wait, the return falls from ${times(r.multiple)} to ${times(bad.multiple)}.`
                : "The equity is worth nothing at the exit."}
            </p>
            <h3 className="mt-6 font-semibold">The largest fall each year can take</h3>
            <ol className="mt-2 flex items-end gap-2">
              {edges.map((e, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the position is the year.
                <li key={i} className="flex-1 text-center">
                  <span className="font-semibold tabular-nums">{e === null ? "60%+" : `${e.toFixed(0)}%`}</span>
                  <i
                    aria-hidden="true"
                    className={`mt-1 block ${i + 1 === dropYear ? "bg-desk" : "bg-[#bdbdbd]"}`}
                    style={{ height: `${Math.max(3, ((e ?? 60) / 60) * 84)}px` }}
                  />
                  <span className="text-soft">{`Year ${i + 1}`}</span>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel
            title={most === null ? `No price earns ${target}% a year with this much debt` : `Pay up to ${times(most)} EBITDA to earn ${target}% a year`}
            note={
              most === null
                ? "Lower the target or borrow less."
                : `That is ${money(most * r.ebitda0)}, or ${money(Math.abs(most * r.ebitda0 - r.price))} ${most * r.ebitda0 >= r.price ? "more" : "less"} than the price above. The loans and the exit price stay the same.`
            }
          >
            <div className="mt-4 max-w-md">
              <Slider label="Return the fund wants" min={5} max={40} value={target} shown={`${target}% a year`} onChange={setTarget} />
            </div>
            <Grid
              rows={near(deal.entry, 0.5)}
              cols={near(deal.exit, 1)}
              cell={(entry, exit) => {
                const q = run({ ...deal, drop: 0, entry, exit });
                return q.equity > 0 ? q.irr : Number.NaN;
              }}
              deal={deal}
              target={target}
              onPick={(entry, exit) => set({ entry, exit })}
            />
            <p className="mt-2 text-soft">Yellow squares reach the target. Red ones lose money. Pick a square to use its prices.</p>
          </Panel>

          <Panel
            title="Who gets paid"
            note="The fund's investors get their money back plus 8% a year first. The firm then catches up to a fifth of the profit, and the rest splits 80 and 20."
          >
            <SplitBar
              parts={[
                {
                  name: "Fund investors",
                  value: share.investors,
                  tone: "var(--color-equity-deep)",
                  note: r.equity > 0 ? `${times(share.investors / r.equity, 2)} what they put in` : "",
                },
                { name: "The buyout firm", value: share.firm, tone: "var(--color-junior)", note: "Its share of the profit" },
                { name: "Company managers", value: r.pool, tone: "var(--color-senior)", note: `${deal.pool}% of the gain` },
              ]}
            />
          </Panel>

          <Panel title="Take it to the committee" note="The Excel file holds working formulas. Change a blue number there and the return updates.">
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-main" onClick={excel}>
                Download the Excel model
              </button>
              <button type="button" className="btn" onClick={() => copy(memo({ ...deal, name, dropYear }, r, target, most, edge), "Summary copied")}>
                Copy the summary
              </button>
              <button type="button" className="btn" onClick={() => copy(linkFor({ ...deal, name }), "Link copied")}>
                Copy a link
              </button>
              <span role="status" className="font-semibold">
                {said}
              </span>
            </div>
            <details className="mt-6">
              <summary className="cursor-pointer font-semibold">See every year</summary>
              <YearTable years={r.years} />
            </details>
          </Panel>

          <footer className="max-w-[80ch] px-1 pb-10 text-soft">
            <p>
              The companies and numbers are invented, and this is not investment advice. Interest is charged on the debt at the start of each year. Tax follows
              the US limit on interest deductions, 30% of EBITDA, and unused interest is not carried forward. Fund management fees are left out.
            </p>
            <p className="mt-2">
              By{" "}
              <a className="underline" href="https://github.com/rbbtz">
                Rob Betz
              </a>
              .{" "}
              <a className="underline" href="https://github.com/rbbtz/deal-toy">
                See the code
              </a>
              .
            </p>
          </footer>
        </div>
      </main>
    </>
  );
}
