// src/lib/productStandards.ts
export const PRODUCT_TYPE_STANDARD: Record<string, string | null> = {
  // 带钢 / 卷板
  strip_hot: "GB/T 3524-2015",
  strip_galvanized: "GB/T 2518-2019",
  coil_galvanized: "GB/T 2518-2019",
  coil_color: "GB/T 2518-2019",

  // 管材
  pipe_gi: "GB/T 3091-2015",
  strip_galvanized_round_pipe: "GB/T 3091-2015",
  zam_round_pipe: "GB/T 3091-2015",
  square_rect_pipe: "GB/T 6728-2017",
  galvanized_square_rect_pipe: "GB/T 6728-2017",
  strip_galvanized_square_rect_pipe: "GB/T 6728-2017",
  zam_square_rect_pipe: "GB/T 6728-2017",

  // 型钢（⚠️ 先用材料标准占位）
  angle_steel: "GB/T 700-2006",
  u_steel: "GB/T 700-2006",
  c_steel: "GB/T 700-2006",
  z_steel: "GB/T 700-2006",

  // 项目 / 服务类（不写）
  project_pv_carport: null,
  project_strip_pickling: null,
  project_strip_slitting_leveling: null,
  project_greenhouse_processing: null,
};
