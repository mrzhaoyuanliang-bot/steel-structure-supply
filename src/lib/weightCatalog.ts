// src/lib/weightCatalog.ts

type BuildWeightHrefInput = {
  // 兼容：你现在右侧传的是 productType，但我们也支持 productCode
  productCode?: string | null;
  productType?: string | null;

  // 规格（展示型号），例如：355*2.5
  spec?: string | null;

  // 材质，例如：Q235
  mat?: string | null;

  // 长度（米），用于管类/支重；带钢不强制
  lenM?: number | string | null;

  // 未来：如果你要支持 pipe 默认长度，也可继续扩展
  defaultPipeLengthM?: number;
};

function safeStr(v: unknown) {
  return String(v ?? "").trim();
}

function encodeQ(v: string) {
  return encodeURIComponent(v);
}

/**
 * ✅ 生成重量计算内链：
 * /weights/<slug>?code=...&spec=...&mat=...&len=...
 */
export function buildWeightHref(input: BuildWeightHrefInput) {
  const code = safeStr(input.productCode || input.productType);
  if (!code) return "/weights";

  // 先用最小可用映射（后面你把所有产品 code 补全即可）
  let slug = "weight-strip";

  // 带钢/卷类
  if (code.includes("strip") || code.includes("coil")) slug = "weight-strip";

  // （可选）你后续做管类/方管/矩形管时，再逐步补：
  // if (code.includes("pipe_round")) slug = "weight-round-pipe";
  // if (code.includes("tube_square")) slug = "weight-square-tube";
  // if (code.includes("tube_rect")) slug = "weight-rect-tube";
  // if (code.includes("c_steel") || code.includes("z_steel")) slug = "weight-cz";

  const qs: string[] = [];
  qs.push(`code=${encodeQ(code)}`);

  const spec = safeStr(input.spec);
  if (spec) qs.push(`spec=${encodeQ(spec)}`);

  const mat = safeStr(input.mat);
  if (mat) qs.push(`mat=${encodeQ(mat)}`);

  const lenRaw = input.lenM ?? input.defaultPipeLengthM;
  const len = safeStr(lenRaw);
  if (len) qs.push(`len=${encodeQ(len)}`);

  return `/weights/${encodeQ(slug)}?${qs.join("&")}`;
}
