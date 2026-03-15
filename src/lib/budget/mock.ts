// src/lib/budget/mock.ts

const MOCK_PRICE_PER_TON: Record<string, number> = {
  "strip_hot|295*2.5": 3380,
  "strip_hot|355*3": 3420,
  "strip_galvanized|295*2.0": 4040,
  "coil_galvanized|1000*0.5": 4380,
  "coil_color|1000*0.5": 4680,
  "square_rect_pipe|40*40|2.0": 3780,
  "square_rect_pipe|100*50|3.0": 3840,
  "galvanized_square_rect_pipe|40*40|2.0": 4090,
  "pipe_black|48|3.0": 3760,
  "pipe_gi|48|3.0": 4220,
  "c_steel|100*50*20|2.5": 3960,
  "z_steel|160*60*20|2.5": 4010,
  "angle_steel|50*50*5": 3920,
  "u_steel|10#": 3880,
  "h_steel|200*200*8*12": 3970,
  "flat_bar|40*4": 3850,
};

const MOCK_SECTION_WEIGHT: Record<string, number> = {
  "angle|40*40*4": 2.422,
  "angle|50*50*5": 3.77,
  "angle|63*63*6": 5.721,
  "channel|8#": 8.045,
  "channel|10#": 10.007,
  "channel|12.6#": 12.318,
  "i|10#": 11.261,
  "i|12.6#": 14.223,
  "i|16#": 20.513,
  "h|200*200*8*12": 49.9,
  "h|250*250*9*14": 72.4,
  "h|300*300*10*15": 94.5,
};

function normalize(input: string) {
  return String(input || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}

export function getMockPricePerTon(productType: string, spec: string, thickness?: string) {
  const keyWithThickness = `${productType}|${normalize(spec)}${thickness ? `|${normalize(thickness)}` : ""}`;
  if (MOCK_PRICE_PER_TON[keyWithThickness]) return MOCK_PRICE_PER_TON[keyWithThickness];

  const key = `${productType}|${normalize(spec)}`;
  return MOCK_PRICE_PER_TON[key] ?? null;
}

export function getMockSectionWeight(kind: "angle" | "channel" | "h" | "i", model: string) {
  return MOCK_SECTION_WEIGHT[`${kind}|${normalize(model)}`] ?? null;
}
