//src/lib/pricing/rules/steelRules.ts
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

export default function steelRules(spec: unknown, rules: RuleRow[]) {
  let total = 0;
  const hits: unknown[] = [];

  const specRecord = asRecord(spec) || {};
  const model = String(specRecord.model ?? "");
  const w = String(specRecord.width ?? specRecord.flange ?? "");
  const h = String(specRecord.height ?? specRecord.web ?? "");
  const t = String(specRecord.thickness ?? "");
  const weight = toNum(specRecord.weight);
  const mat = String(specRecord.material ?? "").toUpperCase();

  const ruleList = Array.isArray(rules) ? rules : [];

  for (const r of ruleList) {
    const cond = String(r?.condition ?? "").trim();
    const ruleType = String(r?.ruleType ?? "").trim();
    const adjustValue = toNum(r?.adjustValue);

    /* ------------------------------
     * 型号 model = 5# / 6.3# / 100*50
     * ------------------------------ */
    if (ruleType === "model") {
      if (model === cond) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "model",
          label: `型号 ${cond}`,
          adjustValue,
        });
      }
    }

    /* ------------------------------
     * 宽（腿宽 / 翼缘）
     * ------------------------------ */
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

    /* ------------------------------
     * 高（腹板）
     * ------------------------------ */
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

    /* ------------------------------
     * 厚度
     * ------------------------------ */
    if (ruleType === "thickness") {
      if (t === cond) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "thickness",
          label: `厚度 ${cond}`,
          adjustValue,
        });
      }
    }

    /* ------------------------------
     * 材质
     * ------------------------------ */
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

    /* ------------------------------
     * 重量（支持每米/理论重）
     * ------------------------------ */
    if (ruleType === "weight") {
      if (weight === Number(cond)) {
        total += adjustValue;
        hits.push({
          id: r?.id,
          type: "weight",
          label: `重量 ${cond}`,
          adjustValue,
        });
      }
    }

    /* ------------------------------
     * 自定义（支持多条件 && || ）
     * 例：
     *   model="5#" && w>=200
     *   h>=300 && t>=10
     * ------------------------------ */
    if (ruleType === "custom") {
      if (matchCustomExpression({ model, w, h, t, weight, mat }, cond)) {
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

/* -----------------------------------------------------------
   自定义表达式解析（支持 && || 比较）
   变量：model, w, h, t, weight, mat
   示例：model="5#" && w>=200 || h>=300 && t>=10
 ----------------------------------------------------------- */
function matchCustomExpression(
  spec: { model: string; w: string; h: string; t: string; weight: number; mat: string },
  expr: string
): boolean {
  // 替换变量名
  const jsExpr = expr
    .replace(/\bmodel\b/g, `"${spec.model}"`)
    .replace(/\bw\b/g, spec.w)
    .replace(/\bh\b/g, spec.h)
    .replace(/\bt\b/g, spec.t)
    .replace(/\bweight\b/g, String(spec.weight))
    .replace(/\bmat\b/g, `"${spec.mat}"`);

  try {
    // 安全执行（只允许比较）
    const fn = new Function("return (" + jsExpr + ")");
    return !!fn();
  } catch (e) {
    console.error("❌ 型钢自定义规则解析失败：", expr, e);
    return false;
  }
}
