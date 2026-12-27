import { describe, expect, it } from "vitest";
import { signed, num, csvCell } from "@/lib/format";

describe("formato", () => {
  it("coma decimal en es y punto en en", () => {
    expect(num(1234.5, 1, "es")).toBe("1234,5");
    expect(num(1234.5, 1, "en")).toBe("1234.5");
  });
  it("signed no muestra −0 ni +0", () => {
    expect(signed(-0.04, 1, "es")).toBe("0,0");
    expect(signed(0.3, 1, "es")).toBe("+0,3");
    expect(signed(-3, 0, "es")).toBe("−3");
    expect(signed(null)).toBe("—");
  });
  it("csvCell neutraliza fórmulas", () => {
    expect(csvCell("=HYPERLINK(1)").startsWith("'")).toBe(true);
  });
});
