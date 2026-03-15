// src/lib/productTypeMap.ts

export const PRODUCT_TYPE_MAP: Record<string, { cn: string; table: string }> = {
  fangguan: {
    cn: "方管",
    table: "square_tube_prices",
  },
  duxinfangguan: {
    cn: "镀锌方管",
    table: "galvanized_square_tube_prices",
  },
  jiaogang: {
    cn: "角钢",
    table: "angle_steel_prices",
  },
  duxinjiaogang: {
    cn: "镀锌角钢",
    table: "galvanized_angle_steel_prices",
  },
  caogang: {
    cn: "槽钢",
    table: "channel_steel_prices",
  },
  duxincao: {
    cn: "镀锌槽钢",
    table: "galvanized_channel_steel_prices",
  },
  duxingongzigang: {
    cn: "镀锌工字钢",
    table: "galvanized_i_beam_prices",
  },
  daigang: {
    cn: "带钢",
    table: "strip_steel_prices",
  },
  duxindaigang: {
    cn: "镀锌带钢",
    table: "galvanized_strip_steel_prices",
  },
  duxinguan: {
    cn: "镀锌管",
    table: "galvanized_tube_prices",
  },
};
