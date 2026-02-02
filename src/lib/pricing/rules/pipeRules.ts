//src/lib/pricing/rules/pipeRules.ts
type LooseRecord = Record<string, unknown>;

type RuleRow = {
  id?: number | string | null;
  ruleType?: string | null;
  condition?: string | null;
  adjustValue?: number | null;
};

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const toNum = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export default function pipeRules(spec: unknown, rules: RuleRow[]) {
  let total = 0;
  const hits: unknown[] = [];

  const specRecord = asRecord(spec) || {};
  const t = String(specRecord.thickness ?? ""); // 壁厚
  const size = String(specRecord.size ?? ""); // 50*50
  const w = String(specRecord.width ?? ""); // 用于矩管
  const h = String(specRecord.height ?? ""); // 用于矩管
  const mat = String(specRecord.material ?? "").toUpperCase();

  const ruleList = Array.isArray(rules) ? rules : [];

  for (const r of ruleList) {
    const cond = String(r?.condition ?? "").trim();
    const ruleType = String(r?.ruleType ?? "").trim();
    const adjustValue = toNum(r?.adjustValue);

    /* -----------------------
     * 壁厚加价（ruleType = "thickness"）
     * ----------------------- */
    if (ruleType === "thickness") {
      if (t === cond) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "thickness",
          label: `壁厚 ${cond}`,
          adjustValue,
        });
      }
    }

    /* -----------------------
     * 尺寸加价（ruleType = "size"）
     * 支持：
     *   - 50*50
     *   - 40*80
     *   - "50*50 或 40*80" 等你未来扩展
     * ----------------------- */
    if (ruleType === "size") {
      if (size === cond) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "size",
          label: `尺寸 ${cond}`,
          adjustValue,
        });
      }
    }

    /* -----------------------
     * 宽高加价（矩形管）
     * ruleType = "width" / "height"
     * ----------------------- */
    if (ruleType === "width") {
      if (w === cond) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "width",
          label: `宽度 ${cond}`,
          adjustValue,
        });
      }
    }

    if (ruleType === "height") {
      if (h === cond) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "height",
          label: `高度 ${cond}`,
          adjustValue,
        });
      }
    }

    /* -----------------------
     * 材质加价（未来管类可能会有材质要求）
     * ----------------------- */
    if (ruleType === "material") {
      if (mat === cond.toUpperCase()) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "material",
          label: `材质 ${cond}`,
          adjustValue,
        });
      }
    }

    /* -----------------------
     * 自定义（支持表达式）
     * 例：
     *   t>=1.5
     *   width>=50
     *   h>80
     *   size=="50*50"
     * ----------------------- */
    if (ruleType === "custom") {
      const rule = cond.replace(/\s+/g, "");

      if (matchExpression({ t, size, w, h, mat }, rule)) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "custom",
          label: `自定义 ${cond}`,
          adjustValue,
        });
      }
    }
  }

  return { total, hits };
}

/**
 * 自定义表达式解析
 *
 * 支持变量：
 *   t - 壁厚
 *   size - 尺寸（字符串）
 *   w - 宽度
 *   h - 高度
 *   mat - 材质
 */
function matchExpression(spec: unknown, rule: string) {
  const specRecord = asRecord(spec) || {};
  const t = toNum(specRecord.t);
  const w = toNum(specRecord.w);
  const h = toNum(specRecord.h);
  const size = String(specRecord.size ?? "");
  const mat = String(specRecord.mat ?? "");

  // 替换表达式变量
  const expr = rule
    .replace(/thickness/gi, "t")
    .replace(/width/gi, "w")
    .replace(/height/gi, "h")
    .replace(/size/gi, `"${size}"`)
    .replace(/material/gi, `"${mat}"`);

  try {
    const fn = new Function("t", "w", "h", "size", "mat", `return (${expr});`);
    return fn(t, w, h, size, mat);
  } catch {
    console.error("❌ 管类自定义规则解析失败：", rule);
    return false;
  }
}
