export const PRODUCT_TYPES = {
  /* ===== 带钢类 ===== */
  strip_hot: "热轧带钢",
  strip_gi: "镀锌带钢",
  coil_gi: "镀锌卷",
  coil_ppgi: "彩涂卷",

  /* ===== 加工类 ===== */
  c_steel: "C型钢",
  z_steel: "Z型钢",
  u_steel: "U型钢",

  /* ===== 型钢类 ===== */
  h_steel: "H型钢",
  i_steel: "工字钢",
  i_beam_gi: "镀锌工字钢",
  angle_steel: "角钢",
  angle_gi_steel: "镀锌角钢",
  channel_steel: "槽钢",
  channel_gi_steel: "镀锌槽钢",

  /* ===== 扁钢类 ===== */
  flat_steel: "扁钢",
  flat_hot_steel: "热轧扁钢",
  flat_gi_steel: "镀锌扁钢",

  /* ===== 圆钢类 ===== */
  round_steel: "圆钢",
  round_gi_steel: "镀锌圆钢",

  /* ===== 管类 ===== */
  pipe_square: "方管",
  pipe_gi_square: "镀锌方管",
  pipe_weld: "直缝焊管",
  pipe_gi: "镀锌钢管",
} as const;

export type ProductType = keyof typeof PRODUCT_TYPES;
