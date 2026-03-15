// src/lib/budget/priceLookup.ts

import { getMockPricePerTon, getMockSectionWeight } from "@/lib/budget/mock";
import type {
  BudgetInputKey,
  BudgetPriceLookupParams,
  BudgetPriceLookupResult,
  BudgetProductConfig,
  BudgetSectionLookupResult,
} from "@/lib/budget/types";
import { buildBudgetSpecTextFromValues } from "@/lib/budget/calculate";

function normalize(input: string) {
  return String(input || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}

export function buildBudgetPriceLookupParams(
  input: {
    product?: BudgetProductConfig | null;
    model: string;
    material: string;
    values: Partial<Record<BudgetInputKey, string>>;
  }
): BudgetPriceLookupParams | null {
  const { product, model, material, values } = input;
  if (!product?.priceProductType || !product.canPriceMatch) return null;

  const specText = buildBudgetSpecTextFromValues({ model, values, product });
  if (!specText) return null;

  const thickness = values.thickness ? normalize(values.thickness) : undefined;
  const materialText = material ? material.trim() : undefined;

  if (product.formulaKind === "square_tube") {
    const sideA = normalize(values.sideA || "");
    const sideB = normalize(values.sideB || "");
    if (!sideA || !sideB || !thickness) return null;
    return {
      productType: product.priceProductType,
      spec: `${sideA}*${sideB}`,
      thickness,
      material: materialText,
    };
  }

  if (product.formulaKind === "round_pipe") {
    const diameter = normalize(values.diameter || "");
    if (!diameter || !thickness) return null;
    return { productType: product.priceProductType, spec: diameter, thickness, material: materialText };
  }

  if (product.formulaKind === "section_lookup") {
    return { productType: product.priceProductType, spec: normalize(model), material: materialText };
  }

  if (product.formulaKind === "cz_purlin") {
    const modelText = normalize(model);
    if (!modelText || !thickness) return null;
    return {
      productType: product.priceProductType,
      spec: modelText,
      thickness,
      material: materialText,
    };
  }

  return {
    productType: product.priceProductType,
    spec: normalize(specText),
    thickness,
    material: materialText,
  };
}

export async function lookupBudgetPrice(
  params: BudgetPriceLookupParams
): Promise<BudgetPriceLookupResult> {
  const search = new URLSearchParams({
    productType: params.productType,
    spec: params.spec,
  });

  if (params.thickness) search.set("thickness", params.thickness);
  if (params.material) search.set("material", params.material);

  try {
    const response = await fetch(`/api/public/product-price?${search.toString()}`, {
      cache: "no-store",
      credentials: "include",
    });
    const data = (await response.json().catch(() => null)) as
      | {
          ok?: boolean;
          priceTaxIncluded?: number | null;
          updatedAt?: string | null;
          message?: string;
          error?: string;
        }
      | null;

    const pricePerTon = Number(data?.priceTaxIncluded);
    if (response.ok && data?.ok && Number.isFinite(pricePerTon) && pricePerTon > 0) {
      return {
        ok: true,
        pricePerTon,
        source: "api",
        hint: "已匹配现有最终销售价快照",
        updatedAt: data?.updatedAt ?? null,
      };
    }
  } catch {
    // ignore and fallback to mock
  }

  const mockPrice = getMockPricePerTon(params.productType, params.spec, params.thickness);
  if (mockPrice) {
    return {
      ok: true,
      pricePerTon: mockPrice,
      source: "mock",
      hint: "未命中实时快照，已回退到预算参考价",
    };
  }

  return {
    ok: false,
    source: "mock",
    hint: "暂无报价，可手动输入单价",
  };
}

export async function lookupSectionWeight(
  kind: "angle" | "channel" | "h" | "i",
  model: string
): Promise<BudgetSectionLookupResult> {
  const normalizedModel = normalize(model);
  if (!normalizedModel) {
    return { ok: false, source: "mock", hint: "请输入型号后再查询理论重量" };
  }

  try {
    const params = new URLSearchParams({ q: normalizedModel, kind });
    const response = await fetch(`/api/public/weights/section-lookup?${params.toString()}`, {
      cache: "no-store",
    });
    const data = (await response.json().catch(() => null)) as
      | {
          ok?: boolean;
          rows?: Array<{ kgPerM?: number; spec?: string }>;
        }
      | null;
    const first = Array.isArray(data?.rows) ? data?.rows[0] : null;
    const kgPerM = Number(first?.kgPerM);
    if (response.ok && data?.ok && Number.isFinite(kgPerM) && kgPerM > 0) {
      return {
        ok: true,
        kgPerM,
        source: "api",
        hint: `已按 ${first?.spec || normalizedModel} 查到理论米重`,
      };
    }
  } catch {
    // ignore and fallback to mock
  }

  const mockWeight = getMockSectionWeight(kind, normalizedModel);
  if (mockWeight) {
    return {
      ok: true,
      kgPerM: mockWeight,
      source: "mock",
      hint: "未命中理论重量表，已回退本地常用型钢数据",
    };
  }

  return {
    ok: false,
    source: "mock",
    hint: "暂无该型号理论重量，请手动核对型号或补充理论表",
  };
}
