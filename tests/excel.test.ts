import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { workbook } from "../src/excel";
import { BASE } from "../src/model";

describe("Excel file", () => {
  const files = unzipSync(workbook(BASE));
  const xml = (n: number) => strFromU8(files[`xl/worksheets/sheet${n}.xml`] as Uint8Array);
  it("has three sheets and keeps the returns as formulas", () => {
    expect(Object.keys(files).filter((f) => f.includes("worksheets"))).toHaveLength(3);
    expect(xml(1).match(/<f>/g)?.length).toBeGreaterThan(15);
    expect(xml(2).match(/<f>/g)?.length).toBeGreaterThan(110);
    expect(xml(3)).not.toContain("<f>");
  });
  it("escapes names and never starts a cell with a formula from the name box", () => {
    const x = strFromU8(unzipSync(workbook({ ...BASE, name: '=1+1 <b>&"' }))["xl/worksheets/sheet3.xml"] as Uint8Array);
    expect(x).toContain("=1+1 &lt;b&gt;&amp;&quot;");
    expect(x).not.toContain("<f>=1+1");
  });
});
