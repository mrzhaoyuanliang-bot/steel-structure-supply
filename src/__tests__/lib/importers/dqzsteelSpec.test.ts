import {
  normalizeDqzsteelImportSpec,
  normalizeFlatBarSpec,
  normalizeRoundSteelSpec,
  normalizeSquareRectPipeSpec,
} from "@/lib/importers/dqzsteelSpec";
import { resolveDqzsteelProductCodeWithSpec } from "@/lib/importers/dqzsteelProductMap";

describe("dqzsteelSpec", () => {
  it("镀锌扁钢保持两段式规格", () => {
    expect(
      normalizeDqzsteelImportSpec({
        productType: "flat_gi_steel",
        productName: "镀锌扁钢",
        spec: "25*3.5",
      })
    ).toBe("25*3.5");

    expect(
      normalizeDqzsteelImportSpec({
        productType: "flat_gi_steel",
        productName: "镀锌扁钢",
        spec: "40*3.0",
      })
    ).toBe("40*3.0");
  });

  it("扁钢不会沿用方矩管三段式模板", () => {
    expect(normalizeFlatBarSpec("40*40*3.5")).toBe("40*3.5");
    expect(normalizeDqzsteelImportSpec({ productType: "flat_gi_steel", spec: "60*60*5.5" })).toBe(
      "60*5.5"
    );
  });

  it("镀锌方矩管保持三段式规格", () => {
    expect(normalizeSquareRectPipeSpec("40*40*3.5")).toBe("40*40*3.5");
  });

  it("镀锌圆钢保留原规格", () => {
    expect(normalizeRoundSteelSpec("7.8#")).toBe("7.8#");
    expect(
      normalizeDqzsteelImportSpec({
        productType: "round_gi_steel",
        productName: "镀锌圆钢",
        spec: "7.8#",
      })
    ).toBe("7.8#");
  });

  it("品类映射不会把扁钢和圆钢带到方矩管规则", () => {
    expect(resolveDqzsteelProductCodeWithSpec("镀锌扁钢", "25*3.5")).toBe("flat_gi_steel");
    expect(resolveDqzsteelProductCodeWithSpec("镀锌方矩管", "40*40*3.5")).toBe(
      "galvanized_square_rect_pipe"
    );
    expect(resolveDqzsteelProductCodeWithSpec("镀锌圆钢", "7.8#")).toBe("round_gi_steel");
  });
});
