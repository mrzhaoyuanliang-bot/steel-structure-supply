// src/lib/matrix/modules/cz_steel.ts
// C/Z 型钢矩阵：从 productCatalog.specList 直接生成（含 stripWidth，用于规则/米重）

type CatalogItem = {
  code: string;
  materialList?: string[];
  specList?: Array<{
    size: string; // 例如 "80*40*20"
    thickness: number; // 例如 2.5
    stripWidth?: number | null; // 例如 175（展开宽）
    weight?: number | null; // kg/m（可手填）
  }>;
};

function toFixed4(n: number) {
  return Number(n.toFixed(4));
}

/**
 * ✅ 米重（kg/m）
 * 你要求：用“展开宽”来算（按带钢公式）
 * thickness(mm) * stripWidth(mm) * 7.85 / 1000
 */
function calcWeightByStrip(thicknessMm: number, stripWidthMm: number) {
  return toFixed4((thicknessMm * stripWidthMm * 7.85) / 1000);
}

export function generateSpecs(product: CatalogItem) {
  const materialDefault = product.materialList?.[0] || "Q235";
  const rows = product.specList || [];

  // 没有 specList 就直接空（但我们会在 API 里给出明确报错）
  return rows
    .filter((r) => r.size && r.thickness)
    .map((r) => {
      const size = String(r.size).trim(); // ✅ 80*40*20（型号）
      const thickness = Number(r.thickness); // ✅ 厚度（数值）
      const stripWidth = r.stripWidth == null ? null : Number(r.stripWidth); // ✅ 展开宽（数值）

      const out: Record<string, unknown> = {
        // ✅ ✅ ✅ 关键：明确提供 spec 字段（很多地方优先读 spec）
        // 这样不会兜底去拿 width=展开宽 当“型号”
        spec: size,

        // ✅ 型号（不带厚度）
        size,
        model: size,
        specification: size,

        // ✅ 厚度单独列（统一用字符串输出，兼容你现有逻辑）
        thickness: String(thickness),

        // ✅ 材质：默认材质
        material: materialDefault,
      };

      // ✅ 展开宽：用于规则/米重
      // 注意：width 一定要是“数字”，避免被当字符串型号显示
      if (stripWidth && Number.isFinite(stripWidth) && stripWidth > 0) {
        out.stripWidth = stripWidth;
        out.width = stripWidth; // ✅ 给规则系统命中用（你说“现有 width 规则就能命中”）
      }

      // ✅ weight：优先用 specList 里手填的 weight；没有就按展开宽公式算
      if (stripWidth && Number.isFinite(stripWidth) && stripWidth > 0) {
        out.weight = r.weight != null ? Number(r.weight) : calcWeightByStrip(thickness, stripWidth);
      }

      return out;
    });
}
