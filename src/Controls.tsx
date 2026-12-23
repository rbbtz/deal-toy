import { useId } from "react";
import type { Deal } from "./model";

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  shown: string;
  onChange: (v: number) => void;
  dark?: boolean;
}
export function Slider({ label, value, min, max, step = 1, shown, onChange, dark }: SliderProps) {
  const id = useId();
  const style = { "--at": `${((value - min) / (max - min)) * 100}%`, ...(dark ? { "--fill": "#8fd3e8", "--track": "#ffffff40" } : {}) } as React.CSSProperties;
  return (
    <div>
      <label htmlFor={id} className="flex justify-between gap-3 font-semibold leading-snug">
        {label}
        <span className="shrink-0 tabular-nums">{shown}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        style={style}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

type NumKey = { [K in keyof Deal]: Deal[K] extends number ? K : never }[keyof Deal];
export function NumberField({ label, unit, value, onChange }: { label: string; unit: string; value: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="grid grid-cols-[1fr_7.2rem] items-center gap-3">
      <label htmlFor={id} className="leading-snug">
        {label}
      </label>
      <div className="flex items-center border-[1.5px] border-soft bg-white">
        <input
          id={id}
          type="number"
          step="any"
          key={value}
          defaultValue={value}
          className="w-full min-w-0 px-2 py-1 text-right tabular-nums"
          onBlur={(e) => e.target.value !== "" && Number(e.target.value) !== value && onChange(Number(e.target.value))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <span className="pr-2 text-soft">{unit}</span>
      </div>
    </div>
  );
}

const MORE: [string, [NumKey, string, string][]][] = [
  [
    "The company",
    [
      ["revenue", "Sales last year", "$m"],
      ["margin", "EBITDA margin", "%"],
      ["capex", "Capital spending, of sales", "%"],
      ["da", "Depreciation, of sales", "%"],
      ["nwc", "Working capital, of new sales", "%"],
      ["tax", "Tax rate", "%"],
    ],
  ],
  [
    "The loans",
    [
      ["seniorRate", "Senior interest", "%"],
      ["juniorRate", "Junior interest", "%"],
      ["amort", "Senior repaid each year", "%"],
      ["sweep", "Spare cash sent to debt", "%"],
      ["revolver", "Credit line", "$m"],
      ["cushion", "Room under the loan limit", "%"],
    ],
  ],
  [
    "Closing and exit",
    [
      ["fees", "Deal costs, of price", "%"],
      ["cash", "Cash left in the company", "$m"],
      ["pool", "Management share of the gain", "%"],
    ],
  ],
  [
    "Add-ons",
    [
      ["addOn", "EBITDA bought each year", "$m"],
      ["addOnYears", "For how many years", "yrs"],
      ["addOnMultiple", "Price paid", "x"],
    ],
  ],
];

export function Terms({ deal, set }: { deal: Deal; set: (d: Partial<Deal>) => void }) {
  const x = (v: number) => `${v.toFixed(1)}x`;
  const nameId = useId();
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={nameId} className="font-semibold">
          Company
        </label>
        <input
          id={nameId}
          value={deal.name}
          maxLength={40}
          onChange={(e) => set({ name: e.target.value })}
          className="mt-1 w-full border-[1.5px] border-soft bg-white px-3 py-1.5"
        />
      </div>
      <Slider label="Purchase price, times EBITDA" min={3} max={22} step={0.25} value={deal.entry} shown={x(deal.entry)} onChange={(entry) => set({ entry })} />
      <Slider label="Exit price, times EBITDA" min={3} max={22} step={0.25} value={deal.exit} shown={x(deal.exit)} onChange={(exit) => set({ exit })} />
      <Slider label="Years held" min={3} max={7} value={deal.years} shown={String(deal.years)} onChange={(years) => set({ years })} />
      <Slider label="Sales growth a year" min={-10} max={25} step={0.5} value={deal.growth} shown={`${deal.growth}%`} onChange={(growth) => set({ growth })} />
      <Slider
        label="Margin gained by the exit"
        min={-10}
        max={15}
        step={0.5}
        value={deal.marginGain}
        shown={`${deal.marginGain} points`}
        onChange={(marginGain) => set({ marginGain })}
      />
      <Slider label="Senior loan, times EBITDA" min={0} max={8} step={0.25} value={deal.senior} shown={x(deal.senior)} onChange={(senior) => set({ senior })} />
      <Slider label="Junior loan, times EBITDA" min={0} max={4} step={0.25} value={deal.junior} shown={x(deal.junior)} onChange={(junior) => set({ junior })} />
      <details className="border-rule border-t pt-3">
        <summary className="cursor-pointer font-semibold">All 18 other assumptions</summary>
        {MORE.map(([title, list]) => (
          <fieldset key={title} className="mt-4 space-y-2">
            <legend className="mb-1 font-semibold">{title}</legend>
            {list.map(([key, label, unit]) => (
              <NumberField key={key} label={label} unit={unit} value={deal[key]} onChange={(v) => set({ [key]: v })} />
            ))}
          </fieldset>
        ))}
      </details>
    </div>
  );
}
