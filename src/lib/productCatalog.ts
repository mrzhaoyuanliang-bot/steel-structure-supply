// src/lib/productCatalog.ts
// 完整产品词典（用于发布产品 / 规格矩阵 / 规则引擎等）

export type ProductCatalogItem = {
  code: string; // 唯一标识（rule/matrix 识别用）
  label: string; // 前端展示用
  category: string; // 产品分类
  alias: string[]; // 搜索 / 自动识别
  enableMatrix: boolean; // 是否启用规格矩阵

  /**
   * ✅ 解析策略（决定规格字符串如何拆分）
   * WT               : 宽*厚（带钢/卷板）=> specification=宽*厚，thickness=厚
   * AB_C             : A*B*C（方/矩管） => specification=A*B，thickness=C
   * ABC_T            : A*B*C*T（你新增需求）=> specification=A*B*C，thickness=T
   * MAX_MIN          : A*B（圆管）     => specification=max(A,B)，thickness=min(A,B)
   * STEEL_HASH_RANGE : 5#21-22（型钢） => specification=整体，(21+22)/2 记为 thickness（你目前表结构里用 thickness 字段承载支重）
   *
   * ✅ 新增（给 C/Z 型钢发布/解析用）：
   * MODEL_THICKNESS  : “型号 + 厚度” 两段式（你左侧录入：前框=型号如 80*40*20，后框=厚度如 2.5）
   *                  => spec=型号（整体保留），thickness=厚度
   */
  parseStrategy?: "WT" | "AB_C" | "ABC_T" | "MAX_MIN" | "STEEL_HASH_RANGE" | "MODEL_THICKNESS";

  /**
   * ✅ 方案 A：锚点厚度（用于“首页快照”选择/排序）
   */
  anchorThickness?: number;

  // 以下字段按需出现（矩阵专用）
  thicknessList?: number[];

  /**
   * ✅ 注意：对 C/Z 型钢，这里的 widthList 代表“展开宽 stripWidth”（mm）
   */
  widthList?: number[];

  /**
   * ✅ 新增：型号下拉（给“规则录入：型号”用）
   */
  modelList?: string[];

  materialList?: string[];
  zincList?: number[];
  colorList?: string[];

  /**
   * ✅ C/Z 型钢固定规格
   */
  specList?: Array<{
    size: string;
    thickness: number;
    stripWidth?: number | null;
    weight?: number | null;
  }>;

  // ✅ 可选：SEO/项目扩展字段（不影响现有产品/矩阵逻辑）
  href?: string; // e.g. "/projects/project_strip_pickling"
  kind?: "PROJECT" | "PRODUCT" | "SERVICE";
  isProject?: boolean;
};

export type ProductBrowseCategory = "全部" | "带钢" | "管材" | "型钢" | "其他";

// ======================================================
// ✅ 前台英文展示映射（集中维护，各组件复用）
// ======================================================
export const CATEGORY_ENGLISH_LABELS: Record<string, string> = {
  "全部": "All Products",
  "带钢": "Strip Steel",
  "管材": "Steel Pipe",
  "型钢": "Section Steel",
  "板卷": "Sheet & Coil",
  "其他": "Other Products",
};
export function getCategoryEnglishLabel(zh: string): string {
  return CATEGORY_ENGLISH_LABELS[zh] || zh;
}

// ======================================================
// ✅ 产品名称英文展示映射（只改前台展示，不改数据库）
// ======================================================
const PRODUCT_NAME_ENGLISH: Record<string, string> = {
  // 带钢系列
  "热轧带钢": "Hot Rolled Strip",
  "热带": "Hot Rolled Strip",
  "镀锌带钢": "Galvanized Strip",
  "白带": "Galvanized Strip",
  "锌带": "Galvanized Strip",
  "带钢": "Strip Steel",
  // 板卷系列
  "镀锌卷板": "Galvanized Coil",
  "镀锌卷": "Galvanized Coil",
  "彩涂卷": "Color Coated Coil",
  "彩涂卷钢": "Color Coated Coil",
  // 管材系列
  "方矩管": "Square & Rectangular Pipe",
  "方管": "Square Pipe",
  "镀锌方矩管": "Galvanized Square & Rectangular Pipe",
  "镀锌方管": "Galvanized Square Pipe",
  "镀锌带方矩管": "Galvanized Strip Square & Rectangular Pipe",
  "锌铝镁方矩管": "Zinc-Aluminum-Magnesium Square Pipe",
  "焊管（黑管）": "Welded Pipe (Black)",
  "焊管": "Welded Pipe",
  "镀锌管": "Galvanized Pipe",
  "镀锌带圆管": "Galvanized Strip Round Pipe",
  "锌铝镁圆管": "Zinc-Aluminum-Magnesium Round Pipe",
  "螺旋焊管": "Spiral Welded Pipe",
  // 型钢系列
  "槽钢": "Channel Steel",
  "镀锌槽钢": "Galvanized Channel Steel",
  "角钢": "Angle Steel",
  "镀锌角钢": "Galvanized Angle Steel",
  "H 型钢": "H-Beam",
  "H型钢": "H-Beam",
  "工字钢": "I-Beam",
  "镀锌工字钢": "Galvanized I-Beam",
  "C 型钢": "C-Purlin",
  "C型钢": "C-Purlin",
  "Z 型钢": "Z-Purlin",
  "Z型钢": "Z-Purlin",
  "扁钢": "Flat Bar",
  "热轧扁钢": "Hot Rolled Flat Bar",
  "镀锌扁钢": "Galvanized Flat Bar",
  "圆钢": "Round Steel Bar",
  "镀锌圆钢": "Galvanized Round Steel Bar",
  // 加工项目
  "大棚加工": "Greenhouse Fabrication",
  "带钢纵剪开平": "Strip Slitting & Leveling",
  "带钢酸洗": "Strip Pickling",
  "光伏车棚定制": "PV Carport Customization",
};

export function getProductEnglishName(zhName: string): string {
  const trimmed = String(zhName || "").trim();
  if (!trimmed) return "";
  // Direct match first
  if (PRODUCT_NAME_ENGLISH[trimmed]) return PRODUCT_NAME_ENGLISH[trimmed];
  // Try matching partial (some DB names may have extra chars)
  for (const [zh, en] of Object.entries(PRODUCT_NAME_ENGLISH)) {
    if (trimmed.includes(zh) || zh.includes(trimmed)) return en;
  }
  // Fallback: return original
  return trimmed;
}

// ======================================================
// ✅ C/Z 型钢公共映射（避免 c_steel / z_steel 重复&不同步）
// ======================================================
const CZ_SIZE_TO_STRIP_WIDTH: Record<string, number> = {
  "80*40*20": 175,
  "100*50*20": 215,
  "120*50*20": 235,
  "140*50*20": 255,
  "160*60*20": 295,
  "180*70*20": 335,
  "200*70*20": 355,
  "220*70*20": 375,
  "250*75*20": 415,
  "280*80*20": 455,
};

const CZ_THICKNESSES = [1.5, 1.8, 2.0, 2.5, 2.75, 3.0];

const CZ_MODELS = Object.keys(CZ_SIZE_TO_STRIP_WIDTH);
const CZ_WIDTHS = CZ_MODELS.map((m) => CZ_SIZE_TO_STRIP_WIDTH[m]);

function buildCZSpecList(
  sizeToStripWidth: Record<string, number>,
  thicknesses: number[]
): Array<{ size: string; thickness: number; stripWidth?: number | null; weight?: number | null }> {
  const sizes = Object.keys(sizeToStripWidth);
  const out: Array<{
    size: string;
    thickness: number;
    stripWidth?: number | null;
    weight?: number | null;
  }> = [];
  for (const size of sizes) {
    for (const thickness of thicknesses) {
      out.push({ size, thickness, stripWidth: sizeToStripWidth[size] ?? null, weight: null });
    }
  }
  return out;
}

// ======================================================
// 产品词典
// ======================================================

export const PRODUCT_CATALOG: ProductCatalogItem[] = [
  // ======================================================
  // 1）带钢系列（可矩阵）
  // ======================================================
  {
    code: "strip_hot",
    label: "热轧带钢",
    category: "带钢",
    alias: ["热轧带钢", "热带", "黑带"],
    enableMatrix: true,
    parseStrategy: "WT",
    anchorThickness: 2.5,
    thicknessList: [1.3, 1.5, 1.7, 1.8, 1.9, 2.0, 2.2, 2.3, 2.5, 2.75, 3.0, 3.5],
    widthList: [
      183, 194, 196, 204, 215, 225, 235, 245, 255, 265, 272, 285, 295, 305, 315, 325, 335, 355, 375,
      406, 413,
    ],
    materialList: ["Q195", "Q235"],
  },
  {
    code: "strip_galvanized",
    label: "镀锌带钢",
    category: "带钢",
    alias: ["镀锌带钢", "白带", "锌带"],
    enableMatrix: true,
    parseStrategy: "WT",
    anchorThickness: 2.5,
    thicknessList: [
      1.3, 1.4, 1.5, 1.6, 1.7, 1.75, 1.8, 1.9, 1.95, 2.2, 2.4, 2.45, 2.5, 2.7, 2.75, 3.0,
    ],
    widthList: [
      125, 145, 175, 183, 195, 204, 215, 225, 235, 245, 255, 265, 275, 285, 295, 305, 315, 335, 355,
      375, 385, 406, 413, 415, 465, 475,
    ],
    materialList: ["Q195"],
    zincList: [40, 60, 80, 100, 120, 140, 180, 275],
  },

  // ======================================================
  // 2）板卷系列（可矩阵）
  // ======================================================
  {
    code: "coil_galvanized",
    label: "镀锌卷板",
    category: "板卷",
    alias: ["镀锌卷", "白卷", "锌卷"],
    enableMatrix: true,
    parseStrategy: "WT",
    anchorThickness: 0.5,
    thicknessList: [
      0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0, 1.2,
    ],
    widthList: [1000, 1250],
    materialList: ["DX51D", "Q235", "SGCC"],
    zincList: [40, 60, 80, 100, 120, 140, 180, 275],
  },
  {
    code: "coil_color",
    label: "彩涂卷",
    category: "板卷",
    alias: ["彩涂卷", "彩卷"],
    enableMatrix: true,
    parseStrategy: "WT",
    anchorThickness: 0.4,
    thicknessList: [
      0.27, 0.3, 0.32, 0.33, 0.34, 0.35, 0.36, 0.37, 0.38, 0.39, 0.4, 0.41, 0.42, 0.435, 0.45, 0.47,
      0.5, 0.52, 0.55, 0.57, 0.6, 0.65, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2,
    ],
    widthList: [1000, 1200, 1220, 1250],
    materialList: ["DX51D", "SGCC"],
    colorList: ["大墙灰", "海蓝", "绯红", "植物绿", "瓷白", "其他"],
  },

  // ======================================================
  // 3）型钢系列（可矩阵）
  // ======================================================
  {
    code: "c_steel",
    label: "C 型钢",
    category: "型钢",
    alias: ["c型钢", "c钢", "c檩条"],
    enableMatrix: true,
    parseStrategy: "MODEL_THICKNESS",
    anchorThickness: 2.5,
    materialList: ["Q195"],
    thicknessList: CZ_THICKNESSES,
    modelList: CZ_MODELS,
    widthList: CZ_WIDTHS, // ✅ 这里代表 stripWidth
    specList: buildCZSpecList(CZ_SIZE_TO_STRIP_WIDTH, CZ_THICKNESSES),
  },
  {
    code: "z_steel",
    label: "Z 型钢",
    category: "型钢",
    alias: ["z型钢", "z钢", "z檩条"],
    enableMatrix: true,
    parseStrategy: "MODEL_THICKNESS",
    anchorThickness: 2.5,
    materialList: ["Q195"],
    thicknessList: CZ_THICKNESSES,
    modelList: CZ_MODELS,
    widthList: CZ_WIDTHS, // ✅ 这里代表 stripWidth
    specList: buildCZSpecList(CZ_SIZE_TO_STRIP_WIDTH, CZ_THICKNESSES),
  },

  // ======================================================
  // 4）项目（不做矩阵，但发布产品要有）
  // ======================================================
  {
    code: "project_greenhouse_processing",
    label: "大棚加工",
    category: "项目",
    alias: ["大棚加工", "温室大棚加工", "大棚钢结构", "温室大棚"],
    enableMatrix: false,

    // ✅ SEO 项目页（你新做的 /projects/[code]）
    href: "/projects/project_greenhouse_processing",

    // ✅ 项目标记（可选）
    kind: "PROJECT",
    isProject: true,
  },
  {
    code: "project_strip_slitting_leveling",
    label: "带钢纵剪开平",
    category: "项目",
    alias: ["带钢纵剪", "带钢开平", "纵剪开平", "纵剪分条", "开平加工"],
    enableMatrix: false,

    href: "/projects/project_strip_slitting_leveling",
    kind: "PROJECT",
    isProject: true,
  },
  {
    code: "project_strip_pickling",
    label: "带钢酸洗",
    category: "项目",
    alias: ["带钢酸洗", "酸洗带钢加工", "酸洗加工", "酸洗卷"],
    enableMatrix: false,

    href: "/projects/project_strip_pickling",
    kind: "PROJECT",
    isProject: true,
  },
  {
    code: "project_pv_carport",
    label: "光伏车棚定制",
    category: "项目",
    alias: ["光伏车棚", "光伏车棚定制", "车棚定制", "光伏车棚钢结构"],
    enableMatrix: false,

    href: "/projects/project_pv_carport",
    kind: "PROJECT",
    isProject: true,
  },

  // ======================================================
  // 5）管材 & 型钢类（无矩阵，但发布产品需要显示）
  // ======================================================
  {
    code: "galvanized_square_rect_pipe",
    label: "镀锌方矩管",
    category: "管材",
    alias: [
      "镀锌方矩管",
      "镀锌方管",
      "镀锌矩形管",
      "镀锌矩形方管",
      "白方管",
      "白矩管",
      "镀锌扁方管",
    ],
    enableMatrix: false,
    parseStrategy: "AB_C",
  },
  {
    code: "strip_galvanized_square_rect_pipe",
    label: "镀锌带方矩管",
    category: "管材",
    alias: ["镀锌带方矩管", "镀锌带方管", "镀锌带矩形管", "镀锌带矩管"],
    enableMatrix: false,
    parseStrategy: "AB_C",
  },
  {
    code: "square_rect_pipe",
    label: "方矩管",
    category: "管材",
    alias: ["方矩管", "方管", "方通", "矩形管", "矩形方管", "扁方管", "矩管"],
    enableMatrix: false,
    parseStrategy: "AB_C",
  },
  {
    code: "zam_square_rect_pipe",
    label: "锌铝镁方矩管",
    category: "管材",
    alias: ["锌铝镁方矩管", "锌铝镁方管", "锌铝镁矩形管", "锌铝镁矩管"],
    enableMatrix: false,
    parseStrategy: "AB_C",
  },
  {
    code: "pipe_black",
    label: "焊管（黑管）",
    category: "管材",
    alias: ["焊管", "黑管"],
    enableMatrix: false,
    parseStrategy: "MAX_MIN",
  },
  {
    code: "pipe_gi",
    label: "镀锌管",
    category: "管材",
    alias: ["镀锌管", "白管"],
    enableMatrix: false,
    parseStrategy: "MAX_MIN",
  },
  {
    code: "strip_galvanized_round_pipe",
    label: "镀锌带圆管",
    category: "管材",
    alias: ["镀锌带圆管", "镀锌带管", "镀锌带钢圆管"],
    enableMatrix: false,
    parseStrategy: "MAX_MIN",
  },
  {
    code: "zam_round_pipe",
    label: "锌铝镁圆管",
    category: "管材",
    alias: ["锌铝镁圆管", "锌铝镁钢管", "锌铝镁焊管"],
    enableMatrix: false,
    parseStrategy: "MAX_MIN",
  },
  {
    code: "u_steel",
    label: "槽钢",
    category: "型钢",
    alias: ["槽钢"],
    enableMatrix: false,
    parseStrategy: "STEEL_HASH_RANGE",
  },
  {
    code: "u_steel_gi",
    label: "镀锌槽钢",
    category: "型钢",
    alias: ["镀锌槽钢"],
    enableMatrix: false,
    parseStrategy: "STEEL_HASH_RANGE",
  },
  {
    code: "angle_steel",
    label: "角钢",
    category: "型钢",
    alias: ["角钢"],
    enableMatrix: false,
    parseStrategy: "STEEL_HASH_RANGE",
  },
  {
    code: "angle_steel_gi",
    label: "镀锌角钢",
    category: "型钢",
    alias: ["镀锌角钢"],
    enableMatrix: false,
    parseStrategy: "STEEL_HASH_RANGE",
  },
  {
    code: "h_steel",
    label: "H 型钢",
    category: "型钢",
    alias: ["H型钢"],
    enableMatrix: false,
    parseStrategy: "STEEL_HASH_RANGE",
  },
  {
    code: "i_beam",
    label: "工字钢",
    category: "型钢",
    alias: ["工字钢", "I型钢", "I字钢"],
    enableMatrix: false,
    parseStrategy: "STEEL_HASH_RANGE",
  },
  {
    code: "i_beam_gi",
    label: "镀锌工字钢",
    category: "型钢",
    alias: ["镀锌工字钢", "镀锌I型钢", "镀锌I字钢", "白工字钢"],
    enableMatrix: false,
    parseStrategy: "STEEL_HASH_RANGE",
  },
  {
    code: "flat_bar",
    label: "扁钢",
    category: "型钢",
    alias: ["扁钢"],
    enableMatrix: false,
    parseStrategy: "WT",
  },
  {
    code: "flat_hot_steel",
    label: "热轧扁钢",
    category: "型钢",
    alias: ["热轧扁钢", "黑扁钢"],
    enableMatrix: false,
    parseStrategy: "WT",
  },
  {
    code: "flat_gi_steel",
    label: "镀锌扁钢",
    category: "型钢",
    alias: ["镀锌扁钢", "白扁钢"],
    enableMatrix: false,
    parseStrategy: "WT",
  },
  {
    code: "round_steel",
    label: "圆钢",
    category: "型钢",
    alias: ["圆钢", "热轧圆钢"],
    enableMatrix: false,
  },
  {
    code: "round_gi_steel",
    label: "镀锌圆钢",
    category: "型钢",
    alias: ["镀锌圆钢", "白圆钢"],
    enableMatrix: false,
  },
  {
    code: "spiral_weld_pipe",
    label: "螺旋焊管",
    category: "管材",
    alias: ["螺旋管", "螺旋焊管"],
    enableMatrix: false,
  },
];

/* ============================================================
 * 🔥 基础价格 + 规则维护使用的 6 大产品（左侧 & 右侧）
 * ============================================================ */
const SIX_MAIN_PRODUCTS = [
  "strip_hot",
  "strip_galvanized",
  "coil_galvanized",
  "coil_color",
  "c_steel",
  "z_steel",
];

/* ======================================================
 * 左侧基础价格维护下拉菜单
 * ====================================================== */
export const BASE_PRICE_PRODUCTS = PRODUCT_CATALOG.filter((p) =>
  SIX_MAIN_PRODUCTS.includes(p.code)
);

export function isBasePriceProduct(code?: string | null): boolean {
  const normalized = String(code || "").trim();
  return !!normalized && SIX_MAIN_PRODUCTS.includes(normalized);
}

export function shouldShowPriceTableWeight(code?: string | null): boolean {
  if (isBasePriceProduct(code)) return false;
  const category = getProductCategory(code);
  return category === "管材" || category === "型钢";
}

/* ======================================================
 * 右侧规则维护下拉菜单
 * ====================================================== */
export const MATRIX_RULE_PRODUCTS = BASE_PRICE_PRODUCTS;

const PRODUCT_SELECT_GROUP_ORDER = ["基础价格类", "管类", "型钢类", "其他"] as const;
type ProductSelectGroup = (typeof PRODUCT_SELECT_GROUP_ORDER)[number];
const PRODUCT_BROWSE_CATEGORY_ORDER = ["全部", "带钢", "管材", "型钢", "其他"] as const;

function getProductSelectGroupLabel(item: ProductCatalogItem): ProductSelectGroup {
  if (SIX_MAIN_PRODUCTS.includes(item.code)) return "基础价格类";
  if (item.category === "管材") return "管类";
  if (item.category === "型钢") return "型钢类";
  return "其他";
}

export function getProductSelectGroups(items: ProductCatalogItem[] = PRODUCT_CATALOG) {
  const grouped = new Map<ProductSelectGroup, ProductCatalogItem[]>();

  PRODUCT_SELECT_GROUP_ORDER.forEach((group) => grouped.set(group, []));

  for (const item of items) {
    const group = getProductSelectGroupLabel(item);
    grouped.get(group)!.push(item);
  }

  return PRODUCT_SELECT_GROUP_ORDER.map((group) => ({
    group,
    list: grouped.get(group) || [],
  })).filter((entry) => entry.list.length > 0);
}

export function getProductBrowseCategory(
  item: Pick<ProductCatalogItem, "category" | "code">
): Exclude<ProductBrowseCategory, "全部"> {
  const category = String(item.category || "").trim();
  const code = String(item.code || "")
    .trim()
    .toLowerCase();

  if (category === "管材" || code.includes("pipe")) {
    return "管材";
  }
  if (
    category === "带钢" ||
    category === "板卷" ||
    code.includes("strip") ||
    code.includes("coil")
  ) {
    return "带钢";
  }
  if (
    category === "型钢" ||
    code.endsWith("_steel") ||
    code === "h_steel" ||
    code === "i_beam" ||
    code === "i_beam_gi"
  ) {
    return "型钢";
  }
  return "其他";
}

export function getProductBrowseCategories(items: ProductCatalogItem[] = PRODUCT_CATALOG) {
  const grouped = new Map<ProductBrowseCategory, ProductCatalogItem[]>();

  PRODUCT_BROWSE_CATEGORY_ORDER.forEach((group) => grouped.set(group, []));
  grouped.set("全部", items);

  for (const item of items) {
    const group = getProductBrowseCategory(item);
    grouped.get(group)!.push(item);
  }

  return PRODUCT_BROWSE_CATEGORY_ORDER.map((group) => ({
    group,
    list: grouped.get(group) || [],
  })).filter((entry) => entry.group === "全部" || entry.list.length > 0);
}

/* ======================================================
 * ✅ 工具函数/索引
 * ====================================================== */

export const PRODUCT_CATALOG_MAP: Record<string, ProductCatalogItem> = Object.fromEntries(
  PRODUCT_CATALOG.map((p) => [p.code, p])
);

// 兼容历史编码：统一转成当前词典 code，避免详情页/看板/重量接口失配
const LEGACY_PRODUCT_CODE_MAP: Record<string, string> = {
  strip_gi: "strip_galvanized",
  coil_gi: "coil_galvanized",
  coil_ppgi: "coil_color",
  angle_gi_steel: "angle_steel_gi",
  channel_steel: "u_steel",
  channel_gi_steel: "u_steel_gi",
  pipe_square: "square_rect_pipe",
  pipe_gi_square: "galvanized_square_rect_pipe",
  pipe_gi_rect: "galvanized_square_rect_pipe",
  pipe_weld: "pipe_black",

  // 老站/旧数据常见 id
  square_pipe: "square_rect_pipe",
  rect_pipe: "square_rect_pipe",
  galvanized_square_pipe: "galvanized_square_rect_pipe",
  galvanized_rect_pipe: "galvanized_square_rect_pipe",
  fangguan: "square_rect_pipe",
  duxinfangguan: "galvanized_square_rect_pipe",
  juxingguan: "square_rect_pipe",
  juxingfangguan: "square_rect_pipe",
  duxinjuxingguan: "galvanized_square_rect_pipe",
  duxinjuxingfangguan: "galvanized_square_rect_pipe",
  duxinfangjuguan: "galvanized_square_rect_pipe",
  duxinguan: "pipe_gi",
  duxindaiguan: "strip_galvanized_round_pipe",
  duxindaifangguan: "strip_galvanized_square_rect_pipe",
  xinlumeiyuanguan: "zam_round_pipe",
  xinlumeifangguan: "zam_square_rect_pipe",
  jiaogang: "angle_steel",
  duxinjiaogang: "angle_steel_gi",
  caogang: "u_steel",
  duxincaogang: "u_steel_gi",
  duxincao: "u_steel_gi",
  i_steel: "i_beam",
  gongzigang: "i_beam",
  i_gi_steel: "i_beam_gi",
  duxingongzigang: "i_beam_gi",
  flat_steel: "flat_bar",
  round_bar: "round_steel",
  round_steel_bar: "round_steel",
  round_gi_bar: "round_gi_steel",
  rezhadaigang: "strip_hot",
  duxindaigang: "strip_galvanized",
};

export function getCatalogItem(code?: string | null): ProductCatalogItem | null {
  const c = String(code || "").trim();
  if (!c) return null;
  return PRODUCT_CATALOG_MAP[c] || null;
}

export function getProductLabel(code?: string | null): string {
  const it = getCatalogItem(code);
  return it?.label || String(code || "");
}

export function getProductCategory(code?: string | null): string {
  const it = getCatalogItem(code);
  return it?.category || "";
}

export function getParseStrategy(code?: string | null) {
  return getCatalogItem(code)?.parseStrategy;
}

export function isMatrixEnabled(code?: string | null): boolean {
  return Boolean(getCatalogItem(code)?.enableMatrix);
}

export function resolveProductCode(input?: string | null): string | null {
  const s = String(input || "").trim();
  if (!s) return null;

  // 直接命中 code
  if (PRODUCT_CATALOG_MAP[s]) return s;
  const legacyMapped = LEGACY_PRODUCT_CODE_MAP[s] || LEGACY_PRODUCT_CODE_MAP[s.toLowerCase()];
  if (legacyMapped && PRODUCT_CATALOG_MAP[legacyMapped]) return legacyMapped;

  const hit = PRODUCT_CATALOG.find((p) => {
    if (p.label === s) return true;
    if (p.alias.includes(s)) return true;
    if (p.label && s.includes(p.label)) return true;
    if (p.alias.some((a) => a && s.includes(a))) return true;
    return false;
  });

  return hit?.code || null;
}

export function resolveProductLabel(input?: string | null): string {
  const code = resolveProductCode(input);
  return code ? getProductLabel(code) : String(input || "");
}

export function groupCatalogByCategory(items: ProductCatalogItem[] = PRODUCT_CATALOG) {
  const m = new Map<string, ProductCatalogItem[]>();
  for (const it of items) {
    const k = it.category || "其他";
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(it);
  }
  return Array.from(m.entries()).map(([category, list]) => ({ category, list }));
}
