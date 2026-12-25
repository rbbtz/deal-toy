# Deal Toy

**A buyout can look great at 2.8 times the money. Which part of that is the company, which part is debt, and what kind of year would break it?**

[Open the live page](https://rbbtz.github.io/deal-toy/)

[![Test and publish](https://github.com/rbbtz/deal-toy/actions/workflows/deploy.yml/badge.svg)](https://github.com/rbbtz/deal-toy/actions/workflows/deploy.yml)

![A clear acrylic trophy holding layers of senior debt, junior debt and equity beside the headline return](public/screenshot.png)

Bankers get an acrylic trophy, called a deal toy, when a deal closes. This one is made before the bid, so it shows whether the deal deserves a trophy.

The companies are invented. This is a portfolio project and not investment advice.

---

## The problem

A buyout model usually ends in one number, the yearly return. That number hides three things a committee needs to know:

| Question                       | Why the return alone does not answer it                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Where does the gain come from? | Growth, a better margin, cheap add-ons, debt paydown and a higher exit price can all produce the same return |
| What would break it?           | The loans have limits that a single bad year can pass, long before the exit                                  |
| What is the most we can pay?   | A model gives a return for a price, and the bidder needs a price for a return                                |

## Who it is for

**Primary user:** an associate at a buyout firm who has to defend a price to the investment committee.

**Job to be done:** when I bring a deal to the committee, let me show what drives the return and what breaks it, so the discussion is about judgment and not about the spreadsheet.

## What it does

| Feature                                                                   | Why it is there                                                    |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| States the return and its main cause in a sentence                        | The answer comes before the arithmetic                             |
| Splits the gain into up to eight causes                                   | They always add up to the exact gain, and a test checks it         |
| Finds the fall in sales that breaks the loans, for every year of the deal | Shows how much room there is and when it is thinnest               |
| Works backward from a target return to a price                            | The number a bidder needs                                          |
| Compares 49 pairs of purchase and exit prices                             | Shows how much of the case rests on the exit                       |
| Splits the proceeds between investors, the firm and managers              | The headline return is not what investors receive                  |
| Downloads an Excel model with working formulas                            | Finance teams check work in Excel, so the page has to hand it over |
| Moves through the deal year by year                                       | The loans shrink and the equity grows inside the block             |

## How the design works

The page takes its heavy bars and wide numerals from the emergency banknotes that Herbert Bayer designed in 1923. The block is the capital structure. Near black is the senior loan, blue is the junior loan and pale yellow is the equity, and those colors keep their meaning down the page. The stack grows as the company gains value, and the loan layers shrink as they are paid. The clear case bends light the way real acrylic does. The page works without it: a still picture loads first, and the 3D code waits until someone moves, touches or types.

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## How it works

1. [`src/model.ts`](src/model.ts) holds the whole model, with no page code.
2. Interest is charged on the debt at the start of each year. That avoids the circular formula that makes many buyout spreadsheets fragile.
3. Spare cash pays down the senior loan. If cash runs short, the credit line is drawn, and passing its size counts as running out of cash.
4. The price and breaking point answers come from a search that halves the gap 50 times.
5. [`src/excel.ts`](src/excel.ts) writes the workbook. Typed numbers are blue and formulas are black.

### How I checked the numbers

- One test compares the model with a deal worked out by hand.
- LibreOffice recalculated the Excel files for seven deals, with no saved answers in them. All 252 values I compared matched the page.
- The debt and cash balances are rolled forward a second way and must agree to the cent.

## Decisions and tradeoffs

- **Add-ons get their own line in the gain.** Buying a rival at 6 times EBITDA inside a company valued at 10 times creates value on paper. That is different from growth, so it is not counted as growth.
- **The bad year hits margin as well as sales.** Each 10% of lost sales takes 3 points of margin that year. It is an assumption, and it is stated beside the slider.
- **A broken loan limit does not end the model.** Lenders often negotiate, so the page shows the return if they wait and says that is what it is showing.
- **Tax follows the US cap on interest deductions,** 30% of EBITDA since the 2025 tax law. Interest above the cap is not carried forward, which understates the return a little.

## Where the starting numbers come from

The rates and prices are my assumptions, set near current market reports. Data providers put total debt near [3.8 times EBITDA for smaller US buyouts and 4.6 times for larger ones](https://www.kbra.com/analytics/products/dld/insights/monthly-insights-and-outlook-at-a-glance-october-14-2026) in September 2026, and software buyouts near [15 times EBITDA](https://www.kbra.com/analytics/products/dld/insights/software-slump-leading-new-issuance-to-three-year-low-in-private-credit) in the first half of 2026. The interest rule is explained [by the IRS](https://www.irs.gov/newsroom/questions-and-answers-about-the-limitation-on-the-deduction-for-business-interest-expense).

## How I would measure it

These are proposed measures. The project has not been tested with users yet.

- **Outcome:** share of committee questions answered in the meeting instead of after it
- **Quality:** difference between this model and the firm's own model on the same deal
- **Guardrail:** bids raised after using the price finder, since a tool that makes overpaying easier does harm

## What I would do next

1. Watch three associates rebuild a real past deal and note where they leave the page for Excel.
2. Let a user load last year's figures from a spreadsheet.
3. Add a second bad year, because downturns rarely end on schedule.

## Built with

| Part                            | Tool                                                                 |
| ------------------------------- | -------------------------------------------------------------------- |
| Interface                       | React 19 and TypeScript                                              |
| Styles                          | Tailwind CSS 4                                                       |
| 3D                              | Three.js through React Three Fiber                                   |
| Checks on shared links          | Zod                                                                  |
| Build                           | Vite 8                                                               |
| Unit tests                      | Vitest                                                               |
| Browser and accessibility tests | Playwright and axe                                                   |
| Code style                      | Biome                                                                |
| Publishing                      | GitHub Actions, which releases the page only after every test passes |

## Run it

Needs Node 22 or later.

```
npm install
npm run dev
```

```
npm run lint
npm test
npm run build
npm run e2e
```

```
src/model.ts       the buyout model
src/excel.ts       the Excel file
src/App.tsx        the page
src/Charts.tsx     charts and tables
src/Controls.tsx   sliders and fields
src/Toy.tsx        the 3D block
src/words.ts       headlines and the summary
tests/             unit tests
e2e/               browser tests
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn. More of my projects are on [my GitHub profile](https://github.com/rbbtz).

MIT License.
