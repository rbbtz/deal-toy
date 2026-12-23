import { strToU8, zipSync } from "fflate";
import { type Deal, FIXED_COST_DRAG, INTEREST_CAP, run } from "./model";

/** Cell styles, following the banking habit of blue for typed numbers and black for formulas. */
const S = { text: 0, title: 1, head: 2, inMoney: 3, inPct: 4, inX: 5, inWhole: 6, money: 7, pct: 8, x: 9, total: 10, note: 11 } as const;
type Style = (typeof S)[keyof typeof S];
interface Cell {
  s: Style;
  v?: number | string;
  f?: string;
}
type Row = (Cell | null)[];

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const col = (i: number) => String.fromCharCode(65 + i);
const text = (v: string, s: Style = S.text): Cell => ({ s, v });

function sheet(rows: Row[], widths: number[], cached: boolean, freeze?: string) {
  const body = rows
    .map((r, i) => {
      const cells = r
        .map((c, j) => {
          if (!c) return "";
          const at = `r="${col(j)}${i + 1}" s="${c.s}"`;
          if (c.f) return `<c ${at}><f>${esc(c.f)}</f>${cached && typeof c.v === "number" && Number.isFinite(c.v) ? `<v>${c.v}</v>` : ""}</c>`;
          return typeof c.v === "number" ? `<c ${at}><v>${c.v}</v></c>` : `<c ${at} t="inlineStr"><is><t>${esc(c.v ?? "")}</t></is></c>`;
        })
        .join("");
      return `<row r="${i + 1}">${cells}</row>`;
    })
    .join("");
  const pane = freeze ? `<pane xSplit="1" ySplit="3" topLeftCell="${freeze}" activePane="bottomRight" state="frozen"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView showGridLines="0" workbookViewId="0">${pane}</sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${body}</sheetData></worksheet>`;
}

const NUM = [
  [164, "#,##0.0;(#,##0.0);\\-"],
  [165, "0.0%"],
  [166, '0.00"x"'],
] as const;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3">${NUM.map(([id, f]) => `<numFmt numFmtId="${id}" formatCode="${esc(f)}"/>`).join("")}</numFmts><fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF0000FF"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF666666"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE4E6"/></patternFill></fill></fills><borders count="2"><border/><border><top style="thin"><color auto="1"/></top></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="12">${[
  [0, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 2, 2, 0],
  [164, 3, 0, 0],
  [165, 3, 0, 0],
  [166, 3, 0, 0],
  [1, 3, 0, 0],
  [164, 0, 0, 0],
  [165, 0, 0, 0],
  [166, 0, 0, 0],
  [164, 2, 0, 1],
  [0, 4, 0, 0],
]
  .map(
    ([n, f, fill, b]) =>
      `<xf numFmtId="${n}" fontId="${f}" fillId="${fill}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>`,
  )
  .join("")}</cellXfs></styleSheet>`;

/** Builds a workbook whose returns are formulas, so changing a blue number in Excel updates everything. */
export function workbook(d: Deal, cached = true): Uint8Array<ArrayBuffer> {
  const r = run(d);
  const at: Record<string, string> = {};
  const inputs: Row[] = [[text(d.name, S.title)], [text("Dollars in millions. Blue cells are inputs. Everything else is a formula.", S.note)], []];
  const group = (title: string, list: [keyof Deal, string, Style][]) => {
    inputs.push([text(title, S.head), text("", S.head)]);
    for (const [key, label, s] of list) {
      const raw = d[key] as number;
      inputs.push([text(label), { s, v: s === S.inPct ? raw / 100 : raw }]);
      at[key] = `Inputs!$B$${inputs.length}`;
    }
    inputs.push([]);
  };
  group("Company", [
    ["revenue", "Sales last year", S.inMoney],
    ["margin", "EBITDA margin", S.inPct],
    ["growth", "Sales growth a year", S.inPct],
    ["marginGain", "Margin gained by the exit", S.inPct],
    ["capex", "Capital spending, share of sales", S.inPct],
    ["da", "Depreciation and amortization, share of sales", S.inPct],
    ["nwc", "Working capital, share of new sales", S.inPct],
    ["tax", "Tax rate", S.inPct],
  ]);
  group("Price and debt", [
    ["entry", "Purchase multiple", S.inX],
    ["exit", "Exit multiple", S.inX],
    ["years", "Years held", S.inWhole],
    ["fees", "Deal costs, share of price", S.inPct],
    ["cash", "Cash left in the company", S.inMoney],
    ["senior", "Senior loan, times EBITDA", S.inX],
    ["junior", "Junior loan, times EBITDA", S.inX],
    ["seniorRate", "Senior interest rate", S.inPct],
    ["juniorRate", "Junior interest rate", S.inPct],
    ["amort", "Senior loan repaid each year", S.inPct],
    ["sweep", "Spare cash sent to the senior loan", S.inPct],
    ["revolver", "Credit line", S.inMoney],
    ["cushion", "Room under the loan limit", S.inPct],
    ["pool", "Management share of the gain", S.inPct],
  ]);
  group("Add-ons and the bad year", [
    ["addOn", "EBITDA bought each year", S.inMoney],
    ["addOnYears", "Years of buying", S.inWhole],
    ["addOnMultiple", "Price of add-ons, times EBITDA", S.inX],
    ["drop", "Fall in sales in the bad year", S.inPct],
    ["dropYear", "Which year", S.inWhole],
  ]);
  inputs.push([text("Fixed rules", S.head), text("", S.head)]);
  inputs.push([text("Margin lost for each point of sales lost"), { s: S.inPct, v: FIXED_COST_DRAG }]);
  at.drag = `Inputs!$B$${inputs.length}`;
  inputs.push([text("Interest deduction limit, share of EBITDA"), { s: S.inPct, v: INTEREST_CAP }]);
  at.cap = `Inputs!$B$${inputs.length}`;
  const input = (k: keyof Deal | "drag" | "cap") => at[k] as string;

  const n = d.years;
  const model: Row[] = [
    [text("Yearly model", S.title)],
    [text(`Built for a ${n} year hold. To change the length, set it on the page and download again.`, S.note)],
    [text("Year", S.head), ...Array.from({ length: n + 1 }, (_, t): Cell => ({ s: S.head, v: t }))],
  ];
  const at2: Record<string, number> = {};
  type Make = (c: string, p: string) => string;
  const NAMES = [
    "bad",
    "growth",
    "buys",
    "core",
    "added",
    "revenue",
    "margin",
    "ebitda",
    "addOnCost",
    "interest",
    "tax",
    "capex",
    "nwc",
    "freeCash",
    "mandatory",
    "spare",
    "sweep",
    "senior",
    "junior",
    "revolver",
    "cash",
    "raised",
    "netDebt",
    "leverage",
    "limit",
    "coverage",
  ];
  // Leave a blank row before each block, and fix every row number first so formulas can point down the page.
  const GAP = new Set(["core", "interest", "mandatory", "senior", "leverage"]);
  let next = 4;
  for (const k of NAMES) {
    if (GAP.has(k)) next++;
    at2[k] = next++;
  }
  const R = (k: string, c: string) => `${c}$${at2[k]}`;
  const line = (k: string, label: string, s: Style, first: Cell | null, make: Make, values: number[]) => {
    while (model.length < (at2[k] as number) - 1) model.push([]);
    model.push([text(label), first, ...values.map((v, i): Cell => ({ s, v, f: make(col(i + 2), col(i + 1)) }))]);
  };
  const Y = r.years;
  const flag = (f: (t: number) => number) => Y.map((y) => f(y.year));
  const open = (c: string, p: string) => `(${R("senior", p)}+${R("addOnCost", c)})`;
  line(
    "bad",
    "Bad year (1 means yes)",
    S.inWhole,
    null,
    (c) => `IF(AND(${input("drop")}>0,${c}$3=${input("dropYear")}),1,0)`,
    flag((t) => (d.drop > 0 && t === d.dropYear ? 1 : 0)),
  );
  line(
    "growth",
    "Sales growth",
    S.pct,
    null,
    (c) => `IF(${R("bad", c)}=1,-${input("drop")},${input("growth")})`,
    Y.map((y) => y.growth),
  );
  line(
    "buys",
    "EBITDA bought",
    S.money,
    null,
    (c) => `IF(${c}$3<=${input("addOnYears")},${input("addOn")},0)`,
    flag((t) => (t <= d.addOnYears ? d.addOn : 0)),
  );
  line(
    "core",
    "Sales, original company",
    S.money,
    { s: S.money, f: input("revenue"), v: d.revenue },
    (c, p) => `${R("core", p)}*(1+${R("growth", c)})`,
    Y.map((y) => y.coreRevenue),
  );
  line(
    "added",
    "Sales, add-ons",
    S.money,
    { s: S.money, v: 0 },
    (c, p) => `(${R("added", p)}+${R("buys", c)}/${input("margin")})*(1+${R("growth", c)})`,
    Y.map((y) => y.addedRevenue),
  );
  line(
    "revenue",
    "Sales",
    S.total,
    { s: S.total, f: `${R("core", "B")}+${R("added", "B")}`, v: d.revenue },
    (c) => `${R("core", c)}+${R("added", c)}`,
    Y.map((y) => y.revenue),
  );
  line(
    "margin",
    "EBITDA margin",
    S.pct,
    { s: S.pct, f: input("margin"), v: d.margin / 100 },
    (c) => `${input("margin")}+${input("marginGain")}*${c}$3/${input("years")}-${R("bad", c)}*${input("drop")}*${input("drag")}`,
    Y.map((y) => y.margin),
  );
  line(
    "ebitda",
    "EBITDA",
    S.total,
    { s: S.total, f: `${R("revenue", "B")}*${R("margin", "B")}`, v: r.ebitda0 },
    (c) => `${R("revenue", c)}*${R("margin", c)}`,
    Y.map((y) => y.ebitda),
  );
  line(
    "addOnCost",
    "Paid for add-ons, from new senior debt",
    S.money,
    null,
    (c) => `${R("buys", c)}*${input("addOnMultiple")}`,
    Y.map((y) => y.addOnCost),
  );
  line(
    "interest",
    "Interest",
    S.money,
    null,
    (c, p) => `(${open(c, p)}+${R("revolver", p)})*${input("seniorRate")}+${R("junior", p)}*${input("juniorRate")}`,
    Y.map((y) => y.interest),
  );
  line(
    "tax",
    "Tax",
    S.money,
    null,
    (c) => `${input("tax")}*MAX(0,${R("ebitda", c)}-${input("da")}*${R("revenue", c)}-MIN(${R("interest", c)},${input("cap")}*MAX(0,${R("ebitda", c)})))`,
    Y.map((y) => y.tax),
  );
  line(
    "capex",
    "Capital spending",
    S.money,
    null,
    (c) => `${input("capex")}*${R("revenue", c)}`,
    Y.map((y) => y.capex),
  );
  line(
    "nwc",
    "Added working capital",
    S.money,
    null,
    (c, p) => `${input("nwc")}*(${R("revenue", c)}-${R("revenue", p)}-${R("buys", c)}/${input("margin")})`,
    Y.map((y) => y.nwc),
  );
  line(
    "freeCash",
    "Free cash flow after interest",
    S.total,
    null,
    (c) => `${R("ebitda", c)}-${R("interest", c)}-${R("tax", c)}-${R("capex", c)}-${R("nwc", c)}`,
    Y.map((y) => y.freeCash),
  );
  line(
    "mandatory",
    "Required senior repayment",
    S.money,
    null,
    (c, p) => `MIN(${open(c, p)},${input("amort")}*${R("raised", c)})`,
    Y.map((y) => y.mandatory),
  );
  line(
    "spare",
    "Cash left after that",
    S.money,
    null,
    (c, p) => `${R("cash", p)}+${R("freeCash", c)}-${R("mandatory", c)}-${input("cash")}`,
    Y.map((y, i) => (Y[i - 1]?.cash ?? d.cash) + y.freeCash - y.mandatory - d.cash),
  );
  line(
    "sweep",
    "Extra senior repayment",
    S.money,
    null,
    (c, p) => `MIN(${open(c, p)}-${R("mandatory", c)},${input("sweep")}*MAX(0,${R("spare", c)}-${R("revolver", p)}))`,
    Y.map((y) => y.sweep),
  );
  line(
    "senior",
    "Senior loan",
    S.money,
    { s: S.money, f: `${input("senior")}*${R("ebitda", "B")}`, v: r.senior0 },
    (c, p) => `${open(c, p)}-${R("mandatory", c)}-${R("sweep", c)}`,
    Y.map((y) => y.senior),
  );
  line(
    "junior",
    "Junior loan",
    S.money,
    { s: S.money, f: `${input("junior")}*${R("ebitda", "B")}`, v: r.junior0 },
    (_, p) => R("junior", p),
    Y.map((y) => y.junior),
  );
  line(
    "revolver",
    "Credit line used",
    S.money,
    { s: S.money, v: 0 },
    (c, p) => `MAX(0,${R("revolver", p)}-${R("spare", c)})`,
    Y.map((y) => y.revolver),
  );
  line(
    "cash",
    "Cash",
    S.money,
    { s: S.money, f: input("cash"), v: d.cash },
    (c, p) => `${input("cash")}+MAX(0,${R("spare", c)}-${R("revolver", p)})-${R("sweep", c)}`,
    Y.map((y) => y.cash),
  );
  let sum = r.senior0;
  line(
    "raised",
    "Senior debt raised so far",
    S.money,
    { s: S.money, f: R("senior", "B"), v: r.senior0 },
    (c, p) => `${R("raised", p)}+${R("addOnCost", c)}`,
    Y.map((y) => {
      sum += y.addOnCost;
      return sum;
    }),
  );
  line(
    "netDebt",
    "Debt minus cash",
    S.total,
    { s: S.total, f: `${R("senior", "B")}+${R("junior", "B")}+${R("revolver", "B")}-${R("cash", "B")}`, v: r.senior0 + r.junior0 - d.cash },
    (c) => `${R("senior", c)}+${R("junior", c)}+${R("revolver", c)}-${R("cash", c)}`,
    Y.map((y) => y.netDebt),
  );
  line(
    "leverage",
    "Debt, times EBITDA",
    S.x,
    { s: S.x, f: `${R("netDebt", "B")}/${R("ebitda", "B")}`, v: (r.senior0 + r.junior0 - d.cash) / r.ebitda0 },
    (c) => `IF(${R("ebitda", c)}>0,${R("netDebt", c)}/${R("ebitda", c)},999)`,
    Y.map((y) => y.leverage),
  );
  line(
    "limit",
    "Loan limit",
    S.x,
    null,
    () => `${R("leverage", "$B")}*(1+${input("cushion")})`,
    Y.map(() => r.limit),
  );
  line(
    "coverage",
    "EBITDA, times interest",
    S.x,
    null,
    (c) => `IF(${R("interest", c)}>0,${R("ebitda", c)}/${R("interest", c)},999)`,
    Y.map((y) => y.coverage),
  );

  const E = col(n + 1);
  const M = (k: string, c: string) => `Model!$${c}$${at2[k]}`;
  const spend = `SUM(Model!$C$${at2.addOnCost}:$${E}$${at2.addOnCost})`;
  const out: Row[] = [[text("Returns", S.title)], [text(`${n} years after closing`, S.note)], []];
  const ref: Record<string, string> = {};
  const put = (k: string, label: string, f: string, v: number, s: Style = S.money) => {
    out.push([text(label), { s, f, v }]);
    ref[k] = `$B$${out.length}`;
  };
  out.push([text("At closing", S.head), text("", S.head)]);
  put("price", "Price", `${input("entry")}*${M("ebitda", "B")}`, r.price);
  put("fees", "Deal costs", `${input("fees")}*${ref.price}`, r.fees);
  put("equity", "Equity invested", `${ref.price}+${ref.fees}+${input("cash")}-${M("senior", "B")}-${M("junior", "B")}`, r.equity, S.total);
  out.push([], [text("At exit", S.head), text("", S.head)]);
  put("ev", "Sale price", `${input("exit")}*MAX(0,${M("ebitda", E)})`, r.exitValue);
  put("exitEquity", "Left after debt", `MAX(0,${ref.ev}-${M("netDebt", E)})`, r.exitEquity);
  put("pool", "Management share", `${input("pool")}*MAX(0,${ref.exitEquity}-${ref.equity})`, r.pool);
  put("proceeds", "Back to the fund", `${ref.exitEquity}-${ref.pool}`, r.proceeds, S.total);
  put("multiple", "Multiple of money", `${ref.proceeds}/${ref.equity}`, r.multiple, S.x);
  put("irr", "Yearly return (IRR)", `IF(${ref.multiple}>0,${ref.multiple}^(1/${input("years")})-1,-1)`, r.irr, S.pct);
  out.push([], [text("Where the gain came from", S.head), text("", S.head)]);
  const start = out.length + 1;
  put("sales", "Sales growth", `(${M("core", E)}-${input("revenue")})*${input("margin")}*${input("entry")}`, r.drivers.sales);
  put("margin", "Better margin", `${M("revenue", E)}*(${M("margin", E)}-${input("margin")})*${input("entry")}`, r.drivers.margin);
  put("addOns", "Add-ons bought for less", `${M("added", E)}*${input("margin")}*${input("entry")}-${spend}`, r.drivers.addOns);
  put("mult", "Change in the multiple", `${ref.ev}-${input("entry")}*${M("ebitda", E)}`, r.drivers.multiple);
  put("debt", "Paying down debt", `${M("netDebt", "B")}-${M("netDebt", E)}+${spend}`, r.drivers.debt);
  put("feeCost", "Deal costs", `-${ref.fees}`, r.drivers.fees);
  put("poolCost", "Management share", `-${ref.pool}`, r.drivers.pool);
  put("lenders", "Loss carried by lenders", `${ref.exitEquity}-(${ref.ev}-${M("netDebt", E)})`, r.drivers.lenders);
  put("gain", "Total gain", `SUM(B${start}:B${out.length})`, r.proceeds - r.equity, S.total);
  put("check", "Check: should be zero", `ROUND(${ref.gain}-(${ref.proceeds}-${ref.equity}),6)`, 0);

  const names = ["Returns", "Model", "Inputs"];
  const files: Record<string, string> = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((x, i) => `<sheet name="${x}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": STYLES,
    "xl/worksheets/sheet1.xml": sheet(out, [34, 14], cached),
    "xl/worksheets/sheet2.xml": sheet(model, [40, ...Array.from({ length: n + 1 }, () => 11)], cached, "B4"),
    "xl/worksheets/sheet3.xml": sheet(inputs, [46, 14], cached),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))) as Uint8Array<ArrayBuffer>;
}
