// src/components/favorites/ContractEditor.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import HoldOrderDialog, { type HoldOrderDialogItem } from "@/components/favorites/HoldOrderDialog";
import { Button } from "@/components/ui/button";
import { nowBusinessIsoString } from "@/lib/date";
import { resolveProductCode } from "@/lib/productCatalog";
import { formatShipmentQuantity } from "@/lib/delivery-order-format";
import { isMeterOnlySteelType, isPipeType, isProfileType } from "@/lib/weightCalc";
import { buildSteelHashRangeCandidates } from "@/lib/specParser";
import {
  buildContractSpecDisplay,
  formatContractAmount,
  formatContractAmountRaw,
  formatContractDate,
  formatContractDateCn,
  formatContractPriceText,
  formatContractTaxRate,
  formatContractWeight,
  formatChineseUppercaseAmount,
  getContractPriceModeLabel,
  getContractStatusLabel,
  getDefaultContractTerms,
  toContractBlank,
  toContractPending,
} from "@/lib/contract-format";
import type {
  ContractDetail,
  ContractItemDetail,
  ContractItemInput,
  ContractPriceMode,
  ContractSourceType,
  ContractStatus,
} from "@/types/contract";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

type ContractEditorProps = {
  initialOrder?: ContractDetail | null;
  favoriteListId?: number | null;
  onSaved?: (order: ContractDetail) => void;
};

type FavoriteListSummary = {
  id: number;
  name: string;
  itemCount: number;
};

type ContractCustomerProfile = {
  id: number;
  customerName: string | null;
  customerPhone: string | null;
  buyerName: string | null;
  deliveryPlace: string | null;
  createdAt: string;
  updatedAt: string;
};

const DEFAULT_DELIVERY_PLACE = "供方厂内";
const DEFAULT_SELLER_NAME = "天津市钢信通商贸有限公司";
const DEFAULT_CONTACT_PERSON = "王娜";
const DEFAULT_CONTACT_PHONE = "15620702717";
const CONTRACT_SEAL_IMAGE_SRC = "/contract-seal.png";

async function loadImageAsDataUrl(src: string) {
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error("合同章图片加载失败");
  }
  const blob = await response.blob();

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("合同章图片读取失败"));
    reader.readAsDataURL(blob);
  });
}

type FavoriteListItemRow = {
  id: number;
  productId: number;
  key?: string | null;
  specification?: string | null;
  thickness?: string | number | null;
  productName?: string | null;
  productType?: string | null;
  taxPrice?: number | null;
  netPrice?: number | null;
};

type FavoriteDraftMap = Record<
  string,
  {
    tons: string;
    meters: string;
    pieces: string;
  }
>;

type FavoriteQuoteRow = {
  key?: string | null;
  pack?: string | null;
  weight?: number | null;
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  pieceLengthM?: number | null;
};

type WeightFallback = {
  weightPerMeter: number | null;
  weightPerPiece: number | null;
};

type ContractItemForm = {
  localId: string;
  id?: number;
  sourceType: "FAVORITE_LIST" | "MANUAL";
  sourceFavoriteItemId: number | null;
  productId: number | null;
  key: string | null;
  productName: string;
  spec: string;
  thickness: string;
  specDisplay: string;
  quantityText: string;
  quantityPiece: number | null;
  weight: string;
  mappedPrice: string;
  contractPrice: string;
  remark: string;
  sortOrder: number;
};

type ContractWeightMeta = {
  weightPerMeter: number | null;
  weightPerPiece: number | null;
  pieceLengthM: number | null;
};

function toText(value: number | string | null | undefined) {
  return value == null ? "" : String(value);
}

function toNullableString(value: string) {
  const text = String(value || "").trim();
  return text || null;
}

function toNullableNumber(value: string) {
  const num = Number(String(value || "").trim());
  return Number.isFinite(num) ? num : null;
}

function toPositiveNumber(value: string) {
  const num = toNullableNumber(value);
  return num != null && num > 0 ? Math.round(num * 1000) / 1000 : null;
}

function toPositiveNumberOrNull(value: number | string | null | undefined) {
  if (value == null || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function round3(value: number) {
  return Math.round(value * 1000) / 1000;
}

function formatPdfMoneyCell(value?: number | null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "待定";
  return num.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function normalizeDraftMap(value: unknown): FavoriteDraftMap {
  if (!value || typeof value !== "object") return {};

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => {
      const record = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      return [
        String(key),
        {
          tons: String(record.tons ?? ""),
          meters: String(record.meters ?? ""),
          pieces: String(record.pieces ?? ""),
        },
      ];
    })
  );
}

function parsePositiveNumberInput(value?: string | null) {
  const num = Number(String(value || "").trim());
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function parseRowThickness(value?: string | null) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const matched = text.match(/[0-9]+(?:\.[0-9]+)?/);
  if (!matched) return null;
  const num = Number(matched[0]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function buildProfileSpecCandidates(specRaw: string) {
  const spec = String(specRaw || "").trim();
  if (!spec) return [];
  if (spec.includes("#")) return buildSteelHashRangeCandidates(spec);
  const candidates = [spec];
  const withStar = spec.match(/^([0-9]+(?:\.[0-9]+)?#)([^*].+)$/);
  if (withStar) candidates.push(`${withStar[1]}*${withStar[2]}`);
  candidates.push(spec.replace(/#\*/g, "#"));
  return Array.from(new Set(candidates.filter(Boolean)));
}

function resolveRowProductType(productType?: string | null, productName?: string | null) {
  return (
    resolveProductCode(productType) ||
    resolveProductCode(productName) ||
    String(productType || "").trim()
  );
}

function resolveWeightMode(input: {
  productType?: string | null;
  productName?: string | null;
  weight?: number | null;
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  pieceLengthM?: number | null;
}) {
  const productType = resolveRowProductType(input.productType, input.productName);
  const productName = String(input.productName || "")
    .trim()
    .toLowerCase();
  const pieceLength =
    input.pieceLengthM != null &&
    Number.isFinite(Number(input.pieceLengthM)) &&
    Number(input.pieceLengthM) > 0
      ? Number(input.pieceLengthM)
      : 6;
  const isCaseBased = isContractCaseQuantityType({
    productType,
    productName: input.productName,
  });

  const isMeterBased =
    !isCaseBased &&
    (productType === "c_steel" ||
      productType === "z_steel" ||
      isMeterOnlySteelType(productType) ||
      productName.includes("带钢") ||
      productName.includes("卷") ||
      productName.includes("彩涂") ||
      productName.includes("板"));

  const isPieceBased =
    !isCaseBased &&
    !isMeterBased &&
    (isPipeType(productType) ||
      (isProfileType(productType) && productType !== "c_steel" && productType !== "z_steel") ||
      productName.includes("管") ||
      productName.includes("角钢") ||
      productName.includes("槽钢") ||
      productName.includes("h型钢") ||
      productName.includes("工字钢"));

  const fallbackWeight =
    input.weight != null && Number.isFinite(Number(input.weight)) ? Number(input.weight) : null;

  if (isMeterBased) {
    return {
      meter:
        input.weightPerMeter != null
          ? input.weightPerMeter
          : input.weightPerPiece != null
            ? input.weightPerPiece
            : fallbackWeight,
      piece: null,
    };
  }

  if (isPieceBased) {
    const derivedPieceWeight =
      input.weightPerPiece != null
        ? input.weightPerPiece
        : isPipeType(productType) && input.weightPerMeter != null
          ? input.weightPerMeter * pieceLength
          : input.weightPerMeter != null
            ? input.weightPerMeter
            : fallbackWeight;

    return {
      meter: null,
      piece: derivedPieceWeight,
    };
  }

  if (input.weightPerMeter != null) {
    return { meter: input.weightPerMeter, piece: null };
  }

  if (input.weightPerPiece != null) {
    return { meter: null, piece: input.weightPerPiece };
  }

  if (fallbackWeight != null) {
    return { meter: fallbackWeight, piece: null };
  }

  return { meter: null, piece: null };
}

function buildQuantityText(params: {
  row: FavoriteListItemRow;
  draft: { tons: string; meters: string; pieces: string };
  quote: FavoriteQuoteRow | null;
}) {
  const tonInput = parsePositiveNumberInput(params.draft.tons);
  const pieceInput = parsePositiveNumberInput(params.draft.pieces);
  const meterInput = parsePositiveNumberInput(params.draft.meters);

  if (tonInput > 0) {
    return formatShipmentQuantity({
      productType: params.row.productType,
      productName: params.row.productName,
      packCountPerUnit: params.quote?.pack || null,
      quantityTon: tonInput,
      showTotalPiece: true,
    });
  }

  if (pieceInput > 0) {
    return formatShipmentQuantity({
      productType: params.row.productType,
      productName: params.row.productName,
      packCountPerUnit: params.quote?.pack || null,
      quantityPiece: pieceInput,
      showTotalPiece: true,
    });
  }

  if (meterInput > 0) {
    return `${meterInput}米`;
  }

  return "";
}

function buildWeightText(params: {
  row: FavoriteListItemRow;
  draft: { tons: string; meters: string; pieces: string };
  quote: FavoriteQuoteRow | null;
  fallback: WeightFallback | null;
}) {
  const tonInput = parsePositiveNumberInput(params.draft.tons);
  if (tonInput > 0) {
    return toText(round3(tonInput));
  }

  const meterInput = parsePositiveNumberInput(params.draft.meters);
  const pieceInput = parsePositiveNumberInput(params.draft.pieces);
  const resolvedWeight = resolveWeightMode({
    productType: params.row.productType,
    productName: params.row.productName,
    weight: toPositiveNumberOrNull(params.quote?.weight),
    weightPerMeter:
      toPositiveNumberOrNull(params.fallback?.weightPerMeter) ??
      toPositiveNumberOrNull(params.quote?.weightPerMeter),
    weightPerPiece:
      toPositiveNumberOrNull(params.fallback?.weightPerPiece) ??
      toPositiveNumberOrNull(params.quote?.weightPerPiece),
    pieceLengthM: toPositiveNumberOrNull(params.quote?.pieceLengthM),
  });

  if (meterInput > 0 && resolvedWeight.meter != null) {
    return toText(round3((meterInput * resolvedWeight.meter) / 1000));
  }

  if (pieceInput > 0 && resolvedWeight.piece != null) {
    return toText(round3((pieceInput * resolvedWeight.piece) / 1000));
  }

  return "";
}

function toAmount(weight: string, price: string) {
  const weightNum = toPositiveNumber(weight);
  const priceNum = toNullableNumber(price);
  if (weightNum == null || priceNum == null) return null;
  return Math.round(weightNum * priceNum * 100) / 100;
}

function formatContractQuantityCell(value?: string | null) {
  const text = String(value || "").trim();
  if (!text) return "";
  return text.replace(/([，,]?)\s*（共([^）]+)）$/, "\n（共$2）");
}

function parseContractQuantityPieceText(value?: string | null) {
  const text = String(value || "").trim();
  if (!text) return null;

  const totalPieceMatch = text.match(/共\s*(\d+)\s*支/);
  if (totalPieceMatch) {
    return Number(totalPieceMatch[1]);
  }

  const pieceMatch = text.match(/(^|[，,\s+])(\d+)\s*支(?!\s*\/\s*件)/);
  if (pieceMatch) {
    return Number(pieceMatch[2]);
  }

  return null;
}

function extractPdfQuantityNumber(value?: string | null) {
  const text = String(value || "").trim();
  if (!text) return null;

  const totalPieceMatch = text.match(/共\s*(\d+(?:\.\d+)?)\s*支/);
  if (totalPieceMatch) return totalPieceMatch[1];

  const directMatch = text.match(/(\d+(?:\.\d+)?)\s*(卷|支|件|吨|米)/);
  if (directMatch) return directMatch[1];

  const numericMatch = text.match(/(\d+(?:\.\d+)?)/);
  return numericMatch ? numericMatch[1] : null;
}

function resolvePdfQuantityText(item: {
  productName?: string | null;
  productType?: string | null;
  quantityText?: string | null;
  quantityPiece?: number | null;
  weight?: number | null;
}) {
  const quantityText = String(item.quantityText || "").trim();
  const numberText = extractPdfQuantityNumber(quantityText);
  const isCaseType = isContractCaseQuantityType({
    productType: item.productType,
    productName: item.productName,
  });
  const isRollType = isPdfRollQuantityType({
    productType: item.productType,
    productName: item.productName,
  });
  const isPieceType = isPdfPieceQuantityType({
    productType: item.productType,
    productName: item.productName,
  });

  if (isCaseType) {
    if (numberText) return `${numberText}件`;
    return quantityText ? formatContractQuantityCell(quantityText) : "—";
  }

  if (isRollType) {
    if (numberText) return `${numberText}卷`;
    if (item.quantityPiece != null && Number(item.quantityPiece) > 0) {
      return `${Math.round(Number(item.quantityPiece))}卷`;
    }
  }

  if (isPieceType) {
    if (numberText) return `${numberText}支`;
    if (item.quantityPiece != null && Number(item.quantityPiece) > 0) {
      return `${Math.round(Number(item.quantityPiece))}支`;
    }
  }

  if (quantityText) {
    return formatContractQuantityCell(quantityText);
  }

  if (item.quantityPiece != null && Number.isFinite(Number(item.quantityPiece))) {
    return `${Math.round(Number(item.quantityPiece))}支`;
  }

  return "—";
}

function isPdfRollQuantityType(row?: { productType?: string | null; productName?: string | null }) {
  const productType = resolveRowProductType(row?.productType, row?.productName);
  const productName = String(row?.productName || "")
    .trim()
    .toLowerCase();
  return (
    (isMeterOnlySteelType(productType) && productType !== "c_steel" && productType !== "z_steel") ||
    productName.includes("带钢") ||
    productName.includes("卷") ||
    productName.includes("彩涂") ||
    productName.includes("板")
  );
}

function isPdfPieceQuantityType(row?: {
  productType?: string | null;
  productName?: string | null;
}) {
  const productType = resolveRowProductType(row?.productType, row?.productName);
  const productName = String(row?.productName || "")
    .trim()
    .toLowerCase();
  return (
    isPipeType(productType) ||
    (isProfileType(productType) && productType !== "c_steel" && productType !== "z_steel") ||
    productName.includes("管") ||
    productName.includes("角钢") ||
    productName.includes("槽钢") ||
    productName.includes("h型钢") ||
    productName.includes("工字钢")
  );
}

function isContractCaseQuantityType(row?: {
  productType?: string | null;
  productName?: string | null;
}) {
  const productName = String(row?.productName || "")
    .trim()
    .toLowerCase();
  return (
    productName.includes("镀锌圆钢") ||
    productName.includes("圆钢") ||
    productName.includes("镀锌扁钢") ||
    productName.includes("扁钢")
  );
}

function buildPdfQuantityText(params: {
  row: FavoriteListItemRow;
  draft: { tons: string; meters: string; pieces: string };
  quote: FavoriteQuoteRow | null;
}) {
  const pieceInput = parsePositiveNumberInput(params.draft.pieces);
  const tonInput = parsePositiveNumberInput(params.draft.tons);
  const meterInput = parsePositiveNumberInput(params.draft.meters);
  const isCaseType = isContractCaseQuantityType(params.row);
  const isRollType = isPdfRollQuantityType(params.row);
  const isPieceType = isPdfPieceQuantityType(params.row);

  if (pieceInput > 0) {
    if (isCaseType) return `${pieceInput}件`;
    if (isRollType) return `${pieceInput}卷`;
    if (isPieceType) return `${pieceInput}支`;
  }

  const rawText = buildQuantityText(params);
  if (rawText) {
    if (isCaseType) {
      const caseMatch = rawText.match(/(\d+(?:\.\d+)?)\s*(件|支|卷)(?!.*(件|支|卷))/);
      if (caseMatch) {
        return `${caseMatch[1]}件`;
      }
    }

    if (isRollType) {
      const totalCaseMatch = rawText.match(/(\d+(?:\.\d+)?)\s*(件|支|卷)(?!.*(件|支|卷))/);
      if (totalCaseMatch) {
        return `${totalCaseMatch[1]}卷`;
      }
    }

    if (isPieceType) {
      const totalPieceMatch = rawText.match(/共\s*(\d+)\s*支/);
      if (totalPieceMatch) {
        return `${totalPieceMatch[1]}支`;
      }

      const pieceMatch = rawText.match(/(\d+(?:\.\d+)?)\s*支(?!.*支)/);
      if (pieceMatch) {
        return `${pieceMatch[1]}支`;
      }

      const caseMatch = rawText.match(/(\d+(?:\.\d+)?)\s*件(?!.*件)/);
      if (caseMatch) {
        return `${caseMatch[1]}支`;
      }
    }
  }

  if (isCaseType && pieceInput > 0) return `${pieceInput}件`;
  if (isRollType && tonInput > 0) return `${tonInput}卷`;
  if (isPieceType && pieceInput > 0) return `${pieceInput}支`;
  if (meterInput > 0) return `${meterInput}米`;
  if (tonInput > 0) return `${tonInput}吨`;

  return rawText;
}

async function buildExportQuantityMap(params: {
  listId: number | null;
  items: Array<{
    sourceFavoriteItemId?: number | null;
    key?: string | null;
  }>;
}) {
  const listId = params.listId;
  if (!listId) return new Map<string, string>();

  try {
    const [listRes, draftsRes] = await Promise.all([
      fetch(`/api/favorites/list?listId=${listId}`, { cache: "no-store" }),
      fetch(`/api/favorites/drafts?listId=${listId}`, { cache: "no-store" }),
    ]);

    if (!listRes.ok || !draftsRes.ok) {
      return new Map<string, string>();
    }

    const listJson = await listRes.json().catch(() => ({}));
    const draftsJson = await draftsRes.json().catch(() => ({}));
    const rows = Array.isArray(listJson?.data) ? (listJson.data as FavoriteListItemRow[]) : [];
    const draftMap = normalizeDraftMap(draftsJson?.drafts);
    const keys = rows.map((row) => String(row.key || "").trim()).filter(Boolean);

    const quoteMap =
      keys.length > 0
        ? ((await fetch("/api/public/quotes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ keys }),
            cache: "no-store",
          })
            .then((response) => response.json().catch(() => ({})))
            .then((payload) =>
              payload?.map && typeof payload.map === "object"
                ? (payload.map as Record<string, FavoriteQuoteRow>)
                : {}
            )) as Record<string, FavoriteQuoteRow>)
        : {};

    const quantityMap = new Map<string, string>();
    for (const item of params.items) {
      const sourceFavoriteItemId =
        item.sourceFavoriteItemId != null ? Number(item.sourceFavoriteItemId) : null;
      const key = String(item.key || "").trim();
      const row =
        (sourceFavoriteItemId != null
          ? rows.find((candidate) => candidate.id === sourceFavoriteItemId)
          : null) ||
        (key ? rows.find((candidate) => String(candidate.key || "").trim() === key) : null);
      if (!row) continue;

      const rowKey = String(row.key || "").trim();
      const draft = draftMap[rowKey] || { tons: "", meters: "", pieces: "" };
      const quote = rowKey ? quoteMap[rowKey] || null : null;
      const quantityText = buildPdfQuantityText({ row, draft, quote });
      if (!quantityText) continue;

      if (sourceFavoriteItemId != null) {
        quantityMap.set(`id:${sourceFavoriteItemId}`, quantityText);
      }
      if (key) {
        quantityMap.set(`key:${key}`, quantityText);
      }
    }

    return quantityMap;
  } catch {
    return new Map<string, string>();
  }
}

function resolveContractQuantityColumns(item: {
  productName?: string | null;
  productType?: string | null;
  quantityText?: string | null;
  quantityPiece?: number | null;
  weight?: number | null;
}) {
  const defaultUnit = isContractCaseQuantityType({
    productType: item.productType,
    productName: item.productName,
  })
    ? "件"
    : isPdfRollQuantityType({
          productType: item.productType,
          productName: item.productName,
        })
      ? "卷"
      : isPdfPieceQuantityType({
            productType: item.productType,
            productName: item.productName,
          })
        ? "支"
        : "吨";
  const quantityText = String(item.quantityText || "").trim();
  if (quantityText) {
    const matched = quantityText.match(/^([0-9]+(?:\.[0-9]+)?)\s*(吨|件|支|米|卷)?$/);
    if (matched) {
      return {
        quantity: matched[1],
        unit: matched[2] || defaultUnit,
        rawText: quantityText,
        useRawTextEditor: false,
      };
    }

    return {
      quantity: quantityText,
      unit: "—",
      rawText: quantityText,
      useRawTextEditor: true,
    };
  }

  if (
    item.quantityPiece != null &&
    Number.isFinite(Number(item.quantityPiece)) &&
    Number(item.quantityPiece) > 0
  ) {
    return {
      quantity: String(Math.round(Number(item.quantityPiece))),
      unit: "支",
      rawText: `${Math.round(Number(item.quantityPiece))}支`,
      useRawTextEditor: false,
    };
  }

  return {
    quantity: "—",
    unit: defaultUnit,
    rawText: "",
    useRawTextEditor: false,
  };
}

function buildLocalId() {
  return `row_${Math.random().toString(36).slice(2, 10)}`;
}

function mapOrderItemToForm(item: ContractItemDetail): ContractItemForm {
  return {
    localId: buildLocalId(),
    id: item.id,
    sourceType: item.sourceType || "MANUAL",
    sourceFavoriteItemId: item.sourceFavoriteItemId,
    productId: item.productId,
    key: item.key,
    productName: item.productName,
    spec: item.spec || "",
    thickness: item.thickness || "",
    specDisplay: item.specDisplay || buildContractSpecDisplay(item),
    quantityText: item.quantityText || "",
    quantityPiece: item.quantityPiece ?? null,
    weight: toText(item.weight),
    mappedPrice: toText(item.mappedPrice),
    contractPrice: toText(item.contractPrice),
    remark: item.remark || "",
    sortOrder: item.sortOrder,
  };
}

function mapFavoriteRowToForm(
  row: FavoriteListItemRow,
  priceMode: ContractPriceMode
): ContractItemForm {
  const mappedPrice = priceMode === "EXCLUDED" ? row.netPrice : row.taxPrice;
  const spec = String(row.specification || "").trim();
  const thickness = String(row.thickness || "").trim();
  return {
    localId: buildLocalId(),
    sourceType: "FAVORITE_LIST",
    sourceFavoriteItemId: row.id,
    productId: row.productId,
    key: row.key || null,
    productName: String(row.productName || "").trim(),
    spec,
    thickness,
    specDisplay: buildContractSpecDisplay({ spec, thickness }),
    quantityText: "",
    quantityPiece: null,
    weight: "",
    mappedPrice: toText(mappedPrice),
    contractPrice: toText(mappedPrice),
    remark: "",
    sortOrder: 0,
  };
}

function buildManualItem(sortOrder: number): ContractItemForm {
  return {
    localId: buildLocalId(),
    sourceType: "MANUAL",
    sourceFavoriteItemId: null,
    productId: null,
    key: null,
    productName: "",
    spec: "",
    thickness: "",
    specDisplay: "",
    quantityText: "",
    quantityPiece: null,
    weight: "",
    mappedPrice: "",
    contractPrice: "",
    remark: "",
    sortOrder,
  };
}

export default function ContractEditor({
  initialOrder,
  favoriteListId,
  onSaved,
}: ContractEditorProps) {
  const router = useRouter();
  const weightMetaCacheRef = useRef<Map<string, ContractWeightMeta | null>>(new Map());
  const [loading, setLoading] = useState(!initialOrder && Boolean(favoriteListId));
  const [saving, setSaving] = useState(false);
  const [refreshingPrice, setRefreshingPrice] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [nextStepOpen, setNextStepOpen] = useState(false);
  const [holdOrderDialogOpen, setHoldOrderDialogOpen] = useState(false);
  const [profileLookupKey, setProfileLookupKey] = useState<string | null>(null);
  const [order, setOrder] = useState<ContractDetail | null>(initialOrder || null);
  const [sourceFavoriteListName, setSourceFavoriteListName] = useState(
    initialOrder?.listNameSnapshot || ""
  );
  const [availableLists, setAvailableLists] = useState<FavoriteListSummary[]>([]);
  const [sourceMode, setSourceMode] = useState<ContractSourceType>(
    initialOrder?.sourceType === "FAVORITE_LIST" || initialOrder?.sourceType === "MIXED"
      ? "FAVORITE_LIST"
      : favoriteListId
        ? "FAVORITE_LIST"
        : "MANUAL"
  );
  const [selectedFavoriteListId, setSelectedFavoriteListId] = useState<number | null>(
    initialOrder?.sourceFavoriteListId || favoriteListId || null
  );

  const [customerName, setCustomerName] = useState(initialOrder?.customerName || "");
  const [customerPhone, setCustomerPhone] = useState(initialOrder?.customerPhone || "");
  const [signDate, setSignDate] = useState(
    initialOrder?.signDate
      ? String(initialOrder.signDate).slice(0, 10)
      : nowBusinessIsoString().slice(0, 10)
  );
  const [signPlace, setSignPlace] = useState(initialOrder?.signPlace || "天津");
  const [deliveryPlace, setDeliveryPlace] = useState(
    initialOrder?.deliveryPlace || DEFAULT_DELIVERY_PLACE
  );
  const [sellerName, setSellerName] = useState(initialOrder?.sellerName || DEFAULT_SELLER_NAME);
  const [buyerName, setBuyerName] = useState(initialOrder?.buyerName || "");
  const [contactPerson, setContactPerson] = useState(
    initialOrder?.contactPerson || DEFAULT_CONTACT_PERSON
  );
  const [contactPhone, setContactPhone] = useState(
    initialOrder?.contactPhone || DEFAULT_CONTACT_PHONE
  );
  const [priceMode, setPriceMode] = useState<ContractPriceMode>(
    initialOrder?.priceMode || "INCLUDED"
  );
  const [taxRate, setTaxRate] = useState(toText(initialOrder?.taxRate ?? 0.13));
  const [paymentMode, setPaymentMode] = useState(initialOrder?.paymentMode || "款到发货");
  const [remark, setRemark] = useState(initialOrder?.remark || "");
  const [termsExtra, setTermsExtra] = useState(initialOrder?.termsExtra || "");
  const [status, setStatus] = useState<ContractStatus>(initialOrder?.status || "DRAFT");
  const [isPriceLocked, setIsPriceLocked] = useState(Boolean(initialOrder?.isPriceLocked));
  const [items, setItems] = useState<ContractItemForm[]>(
    initialOrder?.items.map(mapOrderItemToForm) || []
  );

  const isConfirmed = status === "CONFIRMED" || isPriceLocked;

  useEffect(() => {
    if (initialOrder) return;

    let alive = true;
    const loadLists = async () => {
      try {
        const res = await fetch("/api/favorite-lists", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        setAvailableLists(
          json?.ok && Array.isArray(json?.lists) ? (json.lists as FavoriteListSummary[]) : []
        );
      } catch {
        if (alive) setAvailableLists([]);
      }
    };

    void loadLists();
    return () => {
      alive = false;
    };
  }, [initialOrder]);

  useEffect(() => {
    if (!initialOrder && sourceMode === "FAVORITE_LIST" && selectedFavoriteListId) {
      void loadFavoriteListItems(selectedFavoriteListId, priceMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrder, sourceMode, selectedFavoriteListId]);

  useEffect(() => {
    const buyer = String(buyerName || "").trim();
    const customer = String(customerName || "").trim();
    const nextLookupKey = `${buyer}__${customer}`;
    if (initialOrder || !nextLookupKey.replace(/_/g, "")) return;
    if (profileLookupKey === nextLookupKey) return;
    if (!buyer && !customer) return;

    let alive = true;
    const run = async () => {
      try {
        const query = new URLSearchParams();
        if (buyer) query.set("buyerName", buyer);
        if (customer) query.set("customerName", customer);
        const res = await fetch(`/api/contracts/customer-profile?${query.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        const nextProfile =
          json?.ok && json?.profile ? (json.profile as ContractCustomerProfile) : null;
        if (!alive) return;
        setProfileLookupKey(nextLookupKey);
        if (!nextProfile) {
          return;
        }
        if (!buyer && nextProfile.buyerName) setBuyerName(nextProfile.buyerName);
        if (!customer && nextProfile.customerName) setCustomerName(nextProfile.customerName);
        if (!customerPhone && nextProfile.customerPhone)
          setCustomerPhone(nextProfile.customerPhone);
        if (
          (!deliveryPlace || deliveryPlace === DEFAULT_DELIVERY_PLACE) &&
          nextProfile.deliveryPlace
        ) {
          setDeliveryPlace(nextProfile.deliveryPlace);
        }
      } catch {
        if (alive) setProfileLookupKey(nextLookupKey);
      }
    };

    void run();
    return () => {
      alive = false;
    };
  }, [buyerName, customerName, customerPhone, deliveryPlace, initialOrder, profileLookupKey]);

  async function loadFavoriteListItems(
    listId: number,
    nextPriceMode: ContractPriceMode,
    refreshOnly = false
  ) {
    try {
      if (refreshOnly) {
        setRefreshingPrice(true);
      } else {
        setLoading(true);
      }

      const res = await fetch(`/api/favorites/list?listId=${listId}`, { cache: "no-store" });
      const draftsRes = await fetch(`/api/favorites/drafts?listId=${listId}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.replace("/favorites");
        return;
      }
      if (res.status === 403) {
        toast.error("当前账号未开通客户报价清单");
        router.replace("/favorites");
        return;
      }

      const json = await res.json().catch(() => ({}));
      const rows = Array.isArray(json?.data) ? (json.data as FavoriteListItemRow[]) : [];
      const draftsJson = await draftsRes.json().catch(() => ({}));
      const draftMap = normalizeDraftMap(draftsJson?.drafts);
      const listName = String(json?.list?.name || "").trim();
      if (listName) setSourceFavoriteListName(listName);

      const keys = rows.map((row) => String(row.key || "").trim()).filter(Boolean);
      const quoteMap =
        keys.length > 0
          ? ((await fetch("/api/public/quotes", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ keys }),
              cache: "no-store",
            })
              .then((response) => response.json().catch(() => ({})))
              .then((payload) =>
                payload?.map && typeof payload.map === "object"
                  ? (payload.map as Record<string, FavoriteQuoteRow>)
                  : {}
              )) as Record<string, FavoriteQuoteRow>)
          : {};

      const fallbackEntries = await Promise.all(
        rows.map(async (row) => {
          const key = String(row.key || "").trim();
          const quote = key ? quoteMap[key] || null : null;
          if (
            !key ||
            !row.specification ||
            (quote?.weightPerMeter != null && Number(quote.weightPerMeter) > 0) ||
            (quote?.weightPerPiece != null && Number(quote.weightPerPiece) > 0)
          ) {
            return [key, { weightPerMeter: null, weightPerPiece: null }] as const;
          }

          const productType = resolveRowProductType(row.productType, row.productName);
          if (!productType) {
            return [key, { weightPerMeter: null, weightPerPiece: null }] as const;
          }

          const candidates = isProfileType(productType)
            ? buildProfileSpecCandidates(String(row.specification || ""))
            : [String(row.specification || "").trim()];

          for (const candidate of candidates) {
            try {
              const params = new URLSearchParams({
                productType,
                spec: candidate,
              });
              const thickness = parseRowThickness(String(row.thickness || ""));
              if (thickness != null) params.set("thickness", String(thickness));
              const response = await fetch(`/api/public/weight-by-spec?${params.toString()}`, {
                cache: "no-store",
              });
              const payload = await response.json().catch(() => null);
              const weightPerMeter = toPositiveNumberOrNull(
                payload?.ok ? payload?.data?.weightPerMeter : null
              );
              const weightPerPiece = toPositiveNumberOrNull(
                payload?.ok ? payload?.data?.weightPerPiece : null
              );
              if (weightPerMeter != null || weightPerPiece != null) {
                return [key, { weightPerMeter, weightPerPiece }] as const;
              }
            } catch {
              // ignore per-row fallback errors
            }
          }

          return [key, { weightPerMeter: null, weightPerPiece: null }] as const;
        })
      );
      const fallbackMap = Object.fromEntries(fallbackEntries);

      if (refreshOnly) {
        setItems((prev) =>
          prev.map((item) => {
            if (item.sourceType !== "FAVORITE_LIST" || !item.sourceFavoriteItemId) return item;
            const row = rows.find((candidate) => candidate.id === item.sourceFavoriteItemId);
            if (!row) return item;
            const key = String(row.key || "").trim();
            const draft = draftMap[key] || { tons: "", meters: "", pieces: "" };
            const quote = key ? quoteMap[key] || null : null;
            const mappedPrice = toText(nextPriceMode === "EXCLUDED" ? row.netPrice : row.taxPrice);
            const shouldSyncContractPrice =
              item.contractPrice === item.mappedPrice || !item.contractPrice;
            return {
              ...item,
              productName: String(row.productName || item.productName || "").trim(),
              spec: String(row.specification || item.spec || "").trim(),
              thickness: String(row.thickness || item.thickness || "").trim(),
              specDisplay: buildContractSpecDisplay({
                spec: String(row.specification || item.spec || "").trim(),
                thickness: String(row.thickness || item.thickness || "").trim(),
              }),
              quantityText: buildQuantityText({ row, draft, quote }),
              weight: buildWeightText({
                row,
                draft,
                quote,
                fallback: key ? fallbackMap[key] || null : null,
              }),
              key: row.key || item.key,
              mappedPrice,
              contractPrice: shouldSyncContractPrice ? mappedPrice : item.contractPrice,
            };
          })
        );
        toast.success("合同价格已刷新");
      } else {
        setItems(
          rows.map((row, index) => {
            const key = String(row.key || "").trim();
            const draft = draftMap[key] || { tons: "", meters: "", pieces: "" };
            const quote = key ? quoteMap[key] || null : null;
            return {
              ...mapFavoriteRowToForm(row, nextPriceMode),
              quantityText: buildQuantityText({ row, draft, quote }),
              weight: buildWeightText({
                row,
                draft,
                quote,
                fallback: key ? fallbackMap[key] || null : null,
              }),
              sortOrder: index,
            };
          })
        );
        if (!customerName && listName) {
          setCustomerName(listName);
          setBuyerName(listName);
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "加载合同来源失败");
    } finally {
      setLoading(false);
      setRefreshingPrice(false);
    }
  }

  const totals = useMemo(() => {
    const totalWeightRaw = items.reduce(
      (sum, item) => sum + (toPositiveNumber(item.weight) || 0),
      0
    );
    const totalAmountRaw = items.reduce(
      (sum, item) => sum + (toAmount(item.weight, item.contractPrice) || 0),
      0
    );
    return {
      totalWeight: totalWeightRaw > 0 ? Math.round(totalWeightRaw * 1000) / 1000 : null,
      totalAmount: totalAmountRaw > 0 ? Math.round(totalAmountRaw * 100) / 100 : null,
    };
  }, [items]);

  const updateItem = (localId: string, patch: Partial<ContractItemForm>) => {
    setItems((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item))
    );
  };

  const fetchContractItemWeightMeta = useCallback(async (item: ContractItemForm) => {
    const cacheKey = [
      item.key || "",
      item.productName || "",
      item.spec || "",
      item.thickness || "",
    ].join("::");
    if (weightMetaCacheRef.current.has(cacheKey)) {
      return weightMetaCacheRef.current.get(cacheKey) || null;
    }

    let nextMeta: ContractWeightMeta | null = null;

    if (item.key) {
      try {
        const payload = await fetch("/api/public/quotes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ keys: [item.key] }),
          cache: "no-store",
        })
          .then((response) => response.json().catch(() => ({})))
          .then((json) =>
            json?.map && typeof json.map === "object"
              ? (json.map as Record<string, FavoriteQuoteRow>)
              : {}
          );
        const quote = payload[item.key];
        if (quote) {
          nextMeta = {
            weightPerMeter: toPositiveNumberOrNull(quote.weightPerMeter),
            weightPerPiece: toPositiveNumberOrNull(quote.weightPerPiece),
            pieceLengthM: toPositiveNumberOrNull(quote.pieceLengthM),
          };
        }
      } catch {
        // ignore quote lookup failures
      }
    }

    const hasResolvedWeight = nextMeta?.weightPerMeter != null || nextMeta?.weightPerPiece != null;
    if (!hasResolvedWeight) {
      const productType = resolveRowProductType(undefined, item.productName);
      const spec = String(
        item.spec ||
          item.specDisplay ||
          buildContractSpecDisplay({
            spec: item.spec,
            thickness: item.thickness,
            specDisplay: item.specDisplay,
          }) ||
          ""
      ).trim();
      if (productType && spec) {
        try {
          const params = new URLSearchParams({
            productType,
            spec,
          });
          const thickness = parseRowThickness(item.thickness);
          if (thickness != null) params.set("thickness", String(thickness));

          const payload = await fetch(`/api/public/weight-by-spec?${params.toString()}`, {
            cache: "no-store",
          }).then((response) => response.json().catch(() => null));

          if (payload?.ok) {
            nextMeta = {
              weightPerMeter: toPositiveNumberOrNull(payload?.data?.weightPerMeter),
              weightPerPiece:
                toPositiveNumberOrNull(payload?.data?.weightPerPiece) ??
                nextMeta?.weightPerPiece ??
                null,
              pieceLengthM: nextMeta?.pieceLengthM ?? null,
            };
          }
        } catch {
          // ignore weight lookup failures
        }
      }
    }

    weightMetaCacheRef.current.set(cacheKey, nextMeta);
    return nextMeta;
  }, []);

  const handleQuantityChange = useCallback(
    async (item: ContractItemForm, nextValue: string, unit: string) => {
      const numericText = nextValue.trim();
      const numericValue = parsePositiveNumberInput(numericText);

      if (!numericText || numericValue <= 0) {
        updateItem(item.localId, {
          quantityText: "",
          quantityPiece: null,
          weight: "",
        });
        return;
      }

      const nextQuantityText = `${numericText}${unit}`;
      const nextQuantityPiece = unit === "卷" || unit === "支" ? Math.round(numericValue) : null;

      updateItem(item.localId, {
        quantityText: nextQuantityText,
        quantityPiece: nextQuantityPiece ?? null,
      });

      if (unit !== "支") {
        return;
      }

      const weightMeta = await fetchContractItemWeightMeta(item);
      const resolvedWeight = resolveWeightMode({
        productName: item.productName,
        weightPerMeter: weightMeta?.weightPerMeter ?? null,
        weightPerPiece: weightMeta?.weightPerPiece ?? null,
        pieceLengthM: weightMeta?.pieceLengthM ?? null,
      });

      if (resolvedWeight.piece == null) {
        return;
      }

      updateItem(item.localId, {
        quantityText: nextQuantityText,
        quantityPiece: nextQuantityPiece ?? null,
        weight: toText(round3((numericValue * resolvedWeight.piece) / 1000)),
      });
    },
    [fetchContractItemWeightMeta]
  );

  const addManualItem = () => {
    if (isConfirmed) return;
    setItems((prev) => [...prev, buildManualItem(prev.length)]);
  };

  const removeItem = (localId: string) => {
    if (isConfirmed) return;
    setItems((prev) =>
      prev
        .filter((item) => item.localId !== localId)
        .map((item, index) => ({ ...item, sortOrder: index }))
    );
  };

  const handleChangePriceMode = async (nextMode: ContractPriceMode) => {
    setPriceMode(nextMode);
    if (sourceMode === "FAVORITE_LIST" && selectedFavoriteListId && !order) {
      await loadFavoriteListItems(selectedFavoriteListId, nextMode);
      return;
    }
    if (!isConfirmed) {
      setItems((prev) =>
        prev.map((item) => {
          if (item.sourceType !== "FAVORITE_LIST") return item;
          return {
            ...item,
            contractPrice: item.contractPrice === item.mappedPrice ? "" : item.contractPrice,
          };
        })
      );
    }
  };

  const buildPayloadItems = useCallback(
    (): ContractItemInput[] =>
      items
        .map((item, index) => ({
          id: item.id,
          sourceType: item.sourceType,
          sourceFavoriteItemId: item.sourceFavoriteItemId,
          productId: item.productId,
          key: item.key,
          productName: item.productName.trim(),
          spec: toNullableString(item.spec),
          thickness: toNullableString(item.thickness),
          specDisplay: toNullableString(
            buildContractSpecDisplay({
              spec: item.spec,
              thickness: item.thickness,
              specDisplay: item.specDisplay,
            })
          ),
          quantityText: toNullableString(item.quantityText),
          quantityPiece:
            toNullableString(item.quantityText) == null
              ? item.quantityPiece
              : parseContractQuantityPieceText(item.quantityText),
          weight: toPositiveNumber(item.weight),
          mappedPrice: toNullableNumber(item.mappedPrice),
          contractPrice: toNullableNumber(item.contractPrice),
          remark: toNullableString(item.remark),
          sortOrder: index,
        }))
        .filter((item) => item.productName),
    [items]
  );

  const buildPayload = (nextStatus: ContractStatus) => ({
    sourceType:
      sourceMode === "FAVORITE_LIST"
        ? items.some((item) => item.sourceType === "MANUAL")
          ? "MIXED"
          : "FAVORITE_LIST"
        : "MANUAL",
    sourceFavoriteListId:
      sourceMode === "FAVORITE_LIST"
        ? selectedFavoriteListId || order?.sourceFavoriteListId || null
        : null,
    customerName: toNullableString(customerName),
    customerPhone: toNullableString(customerPhone),
    signDate: signDate || null,
    signPlace: toNullableString(signPlace),
    deliveryPlace: toNullableString(deliveryPlace),
    sellerName: toNullableString(sellerName),
    buyerName: toNullableString(buyerName),
    contactPerson: toNullableString(contactPerson),
    contactPhone: toNullableString(contactPhone),
    priceMode,
    taxRate: toNullableNumber(taxRate),
    paymentMode: toNullableString(paymentMode),
    isPriceLocked: nextStatus === "CONFIRMED",
    status: nextStatus,
    remark: toNullableString(remark),
    termsExtra: toNullableString(termsExtra),
    items: buildPayloadItems(),
  });

  const handleSave = async (nextStatus: ContractStatus) => {
    if (saving) return;
    const payload = buildPayload(nextStatus);
    if (!payload.items.length) {
      toast.error("合同明细不能为空");
      return;
    }

    try {
      setSaving(true);
      const isUpdate = Boolean(order?.id);
      const res = await fetch(isUpdate ? `/api/contracts/${order?.id}` : "/api/contracts", {
        method: isUpdate ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "保存合同失败");
      }
      const saved = json.order as ContractDetail;
      setOrder(saved);
      setStatus(saved.status);
      setIsPriceLocked(saved.isPriceLocked);
      setItems(saved.items.map(mapOrderItemToForm));
      onSaved?.(saved);
      toast.success(nextStatus === "CONFIRMED" ? "合同已确认" : "合同已保存");
      if (!isUpdate) {
        router.replace(`/favorites/contracts/${saved.id}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存合同失败");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenNextStep = async (target: "hold" | "loading" | "delivery") => {
    const contractId = order?.id || null;
    if (!contractId) {
      toast.error("请先保存并确认合同");
      return;
    }
    if (!(status === "CONFIRMED" || isPriceLocked)) {
      toast.error("请先确认合同后再继续下游流程");
      return;
    }
    setNextStepOpen(false);
    if (target === "hold") {
      setHoldOrderDialogOpen(true);
      return;
    }

    const pathname =
      target === "loading"
        ? "/favorites/loading-orders/create"
        : "/favorites/delivery-orders/create";
    router.push(`${pathname}?contractId=${contractId}`);
  };

  const previewOrder = useMemo<ContractDetail>(() => {
    const fallbackNow = nowBusinessIsoString();
    return {
      id: order?.id || 0,
      contractNo: order?.contractNo || "未保存",
      version: order?.version || 1,
      managementCustomerId: order?.managementCustomerId || null,
      sourceType:
        order?.sourceType || (sourceMode === "FAVORITE_LIST" ? "FAVORITE_LIST" : "MANUAL"),
      sourceFavoriteListId:
        sourceMode === "FAVORITE_LIST"
          ? selectedFavoriteListId || order?.sourceFavoriteListId || null
          : null,
      listNameSnapshot: sourceFavoriteListName || order?.listNameSnapshot || null,
      closure: order?.closure || null,
      closeCheck: order?.closeCheck || null,
      paymentSummary: order?.paymentSummary || {
        receivableAmount: 0,
        paidAmount: 0,
        unpaidAmount: 0,
        postedPaymentCount: 0,
        postedDepositAmount: 0,
        paymentStatus: "UNPAID",
      },
      cancelCheck: order?.cancelCheck || {
        canCancel: true,
        blockingReasons: [],
      },
      customerName: toNullableString(customerName),
      customerPhone: toNullableString(customerPhone),
      signDate: signDate || null,
      signPlace: toNullableString(signPlace),
      deliveryPlace: toNullableString(deliveryPlace),
      sellerName: toNullableString(sellerName),
      buyerName: toNullableString(buyerName),
      contactPerson: toNullableString(contactPerson),
      contactPhone: toNullableString(contactPhone),
      priceMode,
      taxRate: toNullableNumber(taxRate),
      paymentMode: toNullableString(paymentMode),
      isPriceLocked,
      status,
      totalWeight: totals.totalWeight,
      totalAmount: totals.totalAmount,
      remark: toNullableString(remark),
      termsExtra: toNullableString(termsExtra),
      createdAt: order?.createdAt || fallbackNow,
      updatedAt: order?.updatedAt || fallbackNow,
      items: buildPayloadItems().map((item, index) => ({
        id: Number(item.id || index + 1),
        contractOrderId: order?.id || 0,
        sourceType: item.sourceType || "MANUAL",
        sourceFavoriteItemId: item.sourceFavoriteItemId || null,
        productId: item.productId || null,
        key: item.key || null,
        productName: item.productName,
        spec: item.spec || null,
        thickness: item.thickness || null,
        specDisplay:
          buildContractSpecDisplay({
            spec: item.spec,
            thickness: item.thickness,
            specDisplay: item.specDisplay,
          }) || null,
        quantityText: item.quantityText || null,
        quantityPiece:
          toNullableString(item.quantityText) == null
            ? item.quantityPiece
            : parseContractQuantityPieceText(item.quantityText),
        weight: item.weight || null,
        mappedPrice: item.mappedPrice || null,
        contractPrice: item.contractPrice || null,
        amount: toAmount(toText(item.weight), toText(item.contractPrice)),
        remark: item.remark || null,
        sortOrder: index,
        createdAt: order?.createdAt || fallbackNow,
        updatedAt: order?.updatedAt || fallbackNow,
      })),
    };
  }, [
    buyerName,
    contactPerson,
    contactPhone,
    customerName,
    customerPhone,
    deliveryPlace,
    isPriceLocked,
    order,
    paymentMode,
    priceMode,
    remark,
    selectedFavoriteListId,
    sellerName,
    signDate,
    signPlace,
    sourceMode,
    sourceFavoriteListName,
    status,
    taxRate,
    termsExtra,
    buildPayloadItems,
    totals.totalAmount,
    totals.totalWeight,
  ]);

  const holdOrderItems = useMemo<HoldOrderDialogItem[]>(
    () =>
      previewOrder.items.map((item) => ({
        key: String(item.key || `contract-item-${item.id}`),
        productId: item.productId || 0,
        productName: item.productName,
        spec: item.specDisplay || item.spec || "",
        warehouseName: null,
        pack: null,
        taxPrice: item.mappedPrice ?? null,
        netPrice: item.contractPrice ?? null,
        draft: {
          tons: "",
          meters: "",
          pieces: "",
        },
      })),
    [previewOrder.items]
  );

  const handleExportPdf = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      const exportQuantityMap = await buildExportQuantityMap({
        listId: previewOrder.sourceFavoriteListId,
        items: previewOrder.items,
      });
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      await applyChineseFont(doc);
      doc.setFont("ArialUnicodeMS", "normal");
      const contractSealDataUrl = await loadImageAsDataUrl(CONTRACT_SEAL_IMAGE_SRC);

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const sideMargin = 16;
      const contentWidth = pageWidth - sideMargin * 2;
      const topMargin = 12;
      const bottomMargin = 14;
      const cardPadding = 6;
      const labelColor = [102, 122, 152] as const;
      const textColor = [43, 61, 91] as const;
      const borderColor = [225, 232, 242] as const;
      const darkHead = [35, 45, 66] as const;

      const ensureSpace = (currentY: number, requiredHeight: number) => {
        if (currentY + requiredHeight <= pageHeight - bottomMargin) {
          return currentY;
        }
        doc.addPage();
        doc.setFont("ArialUnicodeMS", "normal");
        return topMargin;
      };

      const drawSectionBox = (x: number, y: number, width: number, height: number) => {
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.35);
        doc.rect(x, y, width, height, "S");
      };

      const drawInfoLine = (
        x: number,
        y: number,
        label: string,
        value: string,
        options?: {
          labelWidth?: number;
          valueWidth?: number;
          fontSize?: number;
        }
      ) => {
        const labelWidth = options?.labelWidth ?? 16;
        const valueWidth = options?.valueWidth ?? 52;
        const fontSize = options?.fontSize ?? 9.7;
        doc.setFontSize(fontSize);
        doc.setTextColor(...labelColor);
        doc.text(label, x, y);
        doc.setTextColor(...textColor);
        doc.text(doc.splitTextToSize(value, valueWidth), x + labelWidth, y);
      };

      const headerCardY = topMargin;
      const headerCardHeight = 18;

      doc.setTextColor(...textColor);
      doc.setFontSize(16.5);
      doc.text("天津市钢信通商贸有限公司", pageWidth / 2, headerCardY + 4.5, { align: "center" });
      doc.setFontSize(13.5);
      doc.setTextColor(30, 41, 59);
      doc.text("钢材销售合同", pageWidth / 2, headerCardY + 13.5, { align: "center" });
      doc.setFontSize(10);
      doc.setTextColor(95, 119, 155);
      doc.text(
        `合同编号：${toContractBlank(previewOrder.contractNo)}`,
        pageWidth / 2,
        headerCardY + 18,
        {
          align: "center",
        }
      );

      const dividerY = headerCardY + headerCardHeight + 5;
      doc.setDrawColor(226, 233, 243);
      doc.setLineWidth(0.45);
      doc.line(sideMargin, dividerY, pageWidth - sideMargin, dividerY);

      const infoCardY = dividerY + 4;
      const infoCardHeight = 37;
      drawSectionBox(sideMargin, infoCardY, contentWidth, infoCardHeight);

      const leftInfoX = sideMargin + cardPadding;
      const rightInfoX = sideMargin + contentWidth / 2 + 4;
      const infoStartY = infoCardY + 6.5;
      const infoRowHeight = 5.5;
      const leftValueWidth = 62;
      const rightValueWidth = 46;

      drawInfoLine(leftInfoX, infoStartY, "合同编号：", toContractBlank(previewOrder.contractNo), {
        valueWidth: leftValueWidth,
      });
      drawInfoLine(rightInfoX, infoStartY, "签订地点：", toContractBlank(previewOrder.signPlace), {
        valueWidth: rightValueWidth,
      });
      drawInfoLine(
        leftInfoX,
        infoStartY + infoRowHeight,
        "签订日期：",
        toContractBlank(formatContractDate(previewOrder.signDate)),
        { valueWidth: leftValueWidth }
      );
      drawInfoLine(
        rightInfoX,
        infoStartY + infoRowHeight,
        "交货地点：",
        toContractBlank(previewOrder.deliveryPlace),
        { valueWidth: rightValueWidth }
      );
      drawInfoLine(
        leftInfoX,
        infoStartY + infoRowHeight * 2,
        "供方：",
        toContractBlank(previewOrder.sellerName || DEFAULT_SELLER_NAME),
        { valueWidth: leftValueWidth }
      );
      drawInfoLine(
        rightInfoX,
        infoStartY + infoRowHeight * 2,
        "需方：",
        toContractBlank(previewOrder.buyerName || previewOrder.customerName),
        { valueWidth: rightValueWidth, fontSize: 9.3 }
      );
      drawInfoLine(
        leftInfoX,
        infoStartY + infoRowHeight * 3,
        "联系人：",
        toContractBlank(previewOrder.contactPerson),
        { valueWidth: leftValueWidth }
      );
      drawInfoLine(
        rightInfoX,
        infoStartY + infoRowHeight * 3,
        "需方电话：",
        toContractBlank(previewOrder.customerPhone),
        { valueWidth: rightValueWidth }
      );
      drawInfoLine(
        leftInfoX,
        infoStartY + infoRowHeight * 4,
        "价格口径：",
        toContractBlank(getContractPriceModeLabel(previewOrder.priceMode)),
        { valueWidth: leftValueWidth }
      );
      drawInfoLine(
        rightInfoX,
        infoStartY + infoRowHeight * 4,
        "税率：",
        toContractBlank(formatContractTaxRate(previewOrder.taxRate)),
        { valueWidth: rightValueWidth }
      );
      drawInfoLine(
        leftInfoX,
        infoStartY + infoRowHeight * 5,
        "付款方式：",
        toContractBlank(previewOrder.paymentMode),
        { valueWidth: leftValueWidth }
      );
      drawInfoLine(
        rightInfoX,
        infoStartY + infoRowHeight * 5,
        "锁价状态：",
        previewOrder.isPriceLocked ? "已锁价" : "未锁价",
        { valueWidth: rightValueWidth }
      );

      autoTable(doc, {
        startY: infoCardY + infoCardHeight + 4,
        head: [["No.", "产品名称", "规格", "数量", "重量", "单价", "金额"]],
        body: previewOrder.items
          .map((item, index) => [
            (() => {
              const key = String(item.key || "").trim();
              const sourceFavoriteItemId =
                item.sourceFavoriteItemId != null ? Number(item.sourceFavoriteItemId) : null;
              const syncedQuantityText =
                (sourceFavoriteItemId != null
                  ? exportQuantityMap.get(`id:${sourceFavoriteItemId}`)
                  : null) || (key ? exportQuantityMap.get(`key:${key}`) : null);
              return String(syncedQuantityText || item.quantityText || "").trim();
            })(),
            String(index + 1),
            item.productName,
            buildContractSpecDisplay(item),
            resolvePdfQuantityText({
              productName: item.productName,
              quantityText: (() => {
                const key = String(item.key || "").trim();
                const sourceFavoriteItemId =
                  item.sourceFavoriteItemId != null ? Number(item.sourceFavoriteItemId) : null;
                const syncedQuantityText =
                  (sourceFavoriteItemId != null
                    ? exportQuantityMap.get(`id:${sourceFavoriteItemId}`)
                    : null) || (key ? exportQuantityMap.get(`key:${key}`) : null);
                return String(syncedQuantityText || item.quantityText || "").trim() || null;
              })(),
              quantityPiece: item.quantityPiece,
              weight: item.weight,
            }),
            formatContractWeight(item.weight) || toContractPending(""),
            formatContractPriceText(item.contractPrice),
            formatPdfMoneyCell(item.amount),
          ])
          .map((row) => row.slice(1)),
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 8.8,
          cellPadding: { top: 2.5, right: 2.2, bottom: 2.5, left: 2.2 },
          textColor: [44, 62, 92],
          lineColor: [206, 214, 226],
          lineWidth: 0.15,
          valign: "middle",
        },
        headStyles: {
          fillColor: [...darkHead],
          textColor: [255, 255, 255],
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          halign: "center",
          valign: "middle",
        },
        alternateRowStyles: {
          fillColor: [250, 252, 255],
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
        },
        margin: { left: sideMargin, right: sideMargin },
        columnStyles: {
          0: { cellWidth: 9, halign: "center" },
          1: { cellWidth: 29, halign: "left" },
          2: { cellWidth: 24, halign: "left" },
          3: { cellWidth: 40, halign: "center" },
          4: { cellWidth: 16, halign: "center" },
          5: { cellWidth: 16, halign: "right" },
          6: { cellWidth: 44, halign: "right" },
        },
      });

      const endY =
        (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 110;
      const totalWeightText =
        previewOrder.totalWeight != null
          ? formatContractWeight(previewOrder.totalWeight)
          : "______ 吨";
      const totalAmountRaw = formatContractAmountRaw(previewOrder.totalAmount);
      const totalAmountText = totalAmountRaw ? `￥ ${totalAmountRaw} 元` : "￥ __________ 元";
      const textWidth = contentWidth - cardPadding * 2;
      const defaultTermsLines = doc.splitTextToSize(getDefaultContractTerms(), textWidth);
      const extraTermsLines = previewOrder.termsExtra
        ? doc.splitTextToSize(previewOrder.termsExtra, textWidth)
        : [];
      const summaryHeight = 22;
      const defaultTermsHeight = 8 + defaultTermsLines.length * 4.4 + 5;
      const extraTermsHeight =
        extraTermsLines.length > 0 ? 8 + extraTermsLines.length * 4.4 + 5 : 0;
      const signatureHeight = 26;
      const tailBlockHeight =
        summaryHeight + defaultTermsHeight + extraTermsHeight + signatureHeight;

      let currentY = endY + 12;
      if (currentY + tailBlockHeight > pageHeight - bottomMargin) {
        doc.addPage();
        doc.setFont("ArialUnicodeMS", "normal");
        currentY = topMargin;
      }

      currentY = ensureSpace(currentY, summaryHeight);
      drawSectionBox(sideMargin, currentY, contentWidth, summaryHeight);
      doc.setFontSize(10.5);
      doc.setTextColor(...labelColor);
      doc.text(`合计重量：${totalWeightText}`, sideMargin + cardPadding, currentY + 7);
      doc.text(
        `合计金额（大写）：${formatChineseUppercaseAmount(previewOrder.totalAmount)}`,
        sideMargin + cardPadding,
        currentY + 13
      );
      doc.text(`小写：${totalAmountText}`, sideMargin + cardPadding, currentY + 19);

      currentY += summaryHeight;
      currentY = ensureSpace(currentY, defaultTermsHeight);
      drawSectionBox(sideMargin, currentY, contentWidth, defaultTermsHeight);
      doc.setFontSize(9.8);
      doc.setTextColor(...labelColor);
      doc.text("默认条款：", sideMargin + cardPadding, currentY + 7);
      doc.setTextColor(...textColor);
      doc.text(defaultTermsLines, sideMargin + cardPadding, currentY + 12);

      currentY += defaultTermsHeight;

      if (extraTermsLines.length > 0) {
        currentY = ensureSpace(currentY, extraTermsHeight);
        drawSectionBox(sideMargin, currentY, contentWidth, extraTermsHeight);
        doc.setTextColor(...labelColor);
        doc.text("附加条款：", sideMargin + cardPadding, currentY + 7);
        doc.setTextColor(...textColor);
        doc.text(extraTermsLines, sideMargin + cardPadding, currentY + 12);
        currentY += extraTermsHeight;
      }

      currentY = ensureSpace(currentY, signatureHeight);
      const signatureY = currentY;
      const sealSize = 26;
      const supplierInfoX = sideMargin + cardPadding;
      const supplierMetaX = supplierInfoX;
      const sealX = sideMargin + 36;
      const sealY = signatureY + 0.5;

      drawSectionBox(sideMargin, signatureY, contentWidth, signatureHeight);
      doc.setFontSize(9.2);
      doc.setTextColor(...textColor);
      doc.text(
        `供方：${previewOrder.sellerName || "天津市钢信通商贸有限公司"}（盖章）`,
        supplierInfoX,
        signatureY + 8
      );
      doc.text(
        `需方：${toContractBlank(previewOrder.buyerName || previewOrder.customerName)}（签字/盖章）`,
        sideMargin + 92,
        signatureY + 8
      );
      doc.setFontSize(8.5);
      doc.text(
        `供方联系人：${toContractBlank(previewOrder.contactPerson)}`,
        supplierMetaX,
        signatureY + 15
      );
      doc.text(
        `供方电话：${toContractBlank(previewOrder.contactPhone)}`,
        supplierMetaX,
        signatureY + 21
      );
      doc.setFontSize(9);
      doc.text(
        `日期：${formatContractDateCn(previewOrder.signDate) || "______年____月____日"}`,
        sideMargin + 92,
        signatureY + 21
      );
      doc.addImage(contractSealDataUrl, "PNG", sealX, sealY, sealSize, sealSize);
      doc.save(`合同-${previewOrder.contractNo || "草稿"}.pdf`);
    } catch (error) {
      console.error("导出合同失败:", error);
      toast.error("导出 PDF 失败");
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        正在加载合同...
      </div>
    );
  }

  const switchToManual = () => {
    if (sourceMode === "MANUAL") return;
    if (items.length > 0) {
      const confirmed = window.confirm("切换为手工填写后，将清空当前已带入的合同明细，是否继续？");
      if (!confirmed) return;
    }
    setSourceMode("MANUAL");
    setSelectedFavoriteListId(null);
    setSourceFavoriteListName("");
    setItems([]);
  };

  const switchToFavoriteList = async (nextListId: number | null) => {
    if (!nextListId) {
      toast.error("请选择收藏清单");
      return;
    }
    if (sourceMode !== "FAVORITE_LIST" || selectedFavoriteListId !== nextListId) {
      if (items.length > 0) {
        const confirmed = window.confirm("切换为收藏清单带入后，将覆盖当前合同明细，是否继续？");
        if (!confirmed) return;
      }
    }
    setSourceMode("FAVORITE_LIST");
    setSelectedFavoriteListId(nextListId);
    await loadFavoriteListItems(nextListId, priceMode);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-2 rounded-[16px] border border-gray-200 bg-white px-3 py-3 md:hidden">
          <button
            type="button"
            onClick={() => void handleSave("DRAFT")}
            disabled={saving}
            className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-xs font-medium text-gray-950 disabled:text-gray-300"
          >
            {saving ? (
              <Loader2 className="h-[22px] w-[22px] animate-spin" />
            ) : (
              <Save className="h-[22px] w-[22px]" />
            )}
            <span>保存</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave("CONFIRMED")}
            disabled={saving || isConfirmed}
            className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-xs font-medium text-gray-950 disabled:text-gray-300"
          >
            <ShieldCheck className="h-[22px] w-[22px]" />
            <span>{isConfirmed ? "已确认" : "确认"}</span>
          </button>
          {order?.id && (status === "CONFIRMED" || isPriceLocked) ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setNextStepOpen((prev) => !prev)}
                className="flex w-full flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-xs font-medium text-gray-950"
              >
                <Plus className="h-[22px] w-[22px]" />
                <span>下一步</span>
              </button>
              {nextStepOpen ? (
                <div className="absolute left-1/2 z-20 mt-2 w-28 -translate-x-1/2 rounded-2xl border border-gray-200 bg-white p-2">
                  <button
                    type="button"
                    onClick={() => handleOpenNextStep("hold")}
                    className="flex w-full justify-center rounded-xl px-3 py-2 text-sm text-gray-700 active:bg-gray-50"
                  >
                    去留货
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              disabled
              className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-xs font-medium text-gray-300"
            >
              <Plus className="h-[22px] w-[22px]" />
              <span>下一步</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting}
            className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-xs font-medium text-gray-950 disabled:text-gray-300"
          >
            {exporting ? (
              <Loader2 className="h-[22px] w-[22px] animate-spin" />
            ) : (
              <Download className="h-[22px] w-[22px]" />
            )}
            <span>PDF</span>
          </button>
        </div>

        <div className="hidden flex-col gap-3 md:flex md:flex-row md:flex-wrap">
          <Button
            onClick={() => void handleSave("DRAFT")}
            disabled={saving}
            className="h-10 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300 sm:h-9"
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            保存草稿
          </Button>
          <Button
            variant="outline"
            onClick={() => void handleSave("CONFIRMED")}
            disabled={saving || isConfirmed}
            className="h-10 rounded-full px-4 text-sm font-semibold sm:h-9"
          >
            <ShieldCheck className="mr-1.5 h-4 w-4" />
            {isConfirmed ? "合同已确认" : "确认合同"}
          </Button>
          {order?.id && (status === "CONFIRMED" || isPriceLocked) ? (
            <div className="relative">
              <Button
                variant="outline"
                onClick={() => setNextStepOpen((prev) => !prev)}
                className="h-10 w-full rounded-full px-4 text-sm font-semibold sm:h-9 sm:w-auto"
              >
                下一步
                <ChevronDown className="ml-1.5 h-4 w-4" />
              </Button>
              {nextStepOpen ? (
                <div className="absolute left-0 z-20 mt-2 w-40 rounded-2xl border border-gray-200 bg-white p-2">
                  <button
                    type="button"
                    onClick={() => handleOpenNextStep("hold")}
                    className="flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                  >
                    去留货
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          <Button
            variant="outline"
            onClick={handleExportPdf}
            disabled={exporting}
            className="h-9 rounded-full px-4 text-sm font-semibold sm:h-9"
          >
            <Download className="mr-1.5 h-4 w-4" />
            {exporting ? "导出中..." : "下载 PDF"}
          </Button>
          {sourceMode === "FAVORITE_LIST" && selectedFavoriteListId ? (
            <Button
              variant="outline"
              onClick={() => void loadFavoriteListItems(selectedFavoriteListId, priceMode, true)}
              disabled={refreshingPrice || isConfirmed}
              className="h-10 rounded-full px-4 text-sm font-semibold sm:h-9"
            >
              <RefreshCw className={`mr-1.5 h-4 w-4 ${refreshingPrice ? "animate-spin" : ""}`} />
              刷新价格
            </Button>
          ) : null}
        </div>

        {!order ? (
          <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
            <div className="text-sm font-semibold text-gray-900">合同来源</div>
            <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center">
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  checked={sourceMode === "MANUAL"}
                  onChange={switchToManual}
                  disabled={isConfirmed}
                />
                手工填写
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  checked={sourceMode === "FAVORITE_LIST"}
                  onChange={() => {
                    if (selectedFavoriteListId) {
                      void switchToFavoriteList(selectedFavoriteListId);
                    } else {
                      setSourceMode("FAVORITE_LIST");
                    }
                  }}
                  disabled={isConfirmed}
                />
                从收藏清单带入
              </label>
              <select
                value={selectedFavoriteListId || ""}
                onChange={(e) => void switchToFavoriteList(Number(e.target.value) || null)}
                disabled={isConfirmed || sourceMode !== "FAVORITE_LIST"}
                className="h-10 min-w-[240px] rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
              >
                <option value="">选择收藏清单</option>
                {availableLists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name}（{list.itemCount}项）
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        <div className="rounded-[16px] border border-gray-200 bg-white px-4 py-5 md:max-w-[240mm] md:rounded-[28px] md:px-6 md:py-7">
          <div className="border-b border-gray-200 pb-4 md:pb-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
              <div>
                <div className="text-xl font-bold tracking-tight text-gray-900 sm:text-[28px] sm:font-extrabold">
                  天津市钢信通合同单
                </div>
                <div className="mt-2 text-sm text-gray-500">
                  合同编号：{previewOrder.contractNo}
                </div>
                {sourceFavoriteListName ? (
                  <div className="mt-1 text-xs text-gray-400">
                    来源清单：{sourceFavoriteListName}
                  </div>
                ) : null}
              </div>
              <div className="inline-flex rounded-full bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700">
                {getContractStatusLabel(status)}
              </div>
            </div>

            <section className="mt-4 rounded-[14px] border border-gray-200 bg-gray-50/60 px-4 py-4 md:mt-5 md:rounded-2xl md:px-5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-x-8 md:gap-y-4">
                <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                  <div className="text-xs font-medium tracking-wide text-gray-500">签订日期</div>
                  <input
                    type="date"
                    value={signDate}
                    onChange={(e) => setSignDate(e.target.value)}
                    disabled={isConfirmed}
                    className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-sm font-semibold text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                  />
                </label>
                <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                  <div className="text-xs font-medium tracking-wide text-gray-500">签订地点</div>
                  <input
                    value={signPlace}
                    onChange={(e) => setSignPlace(e.target.value)}
                    disabled={isConfirmed}
                    className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-sm font-semibold text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                  />
                </label>
                <label className="col-span-2 block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                  <div className="text-xs font-medium tracking-wide text-gray-500">交货地点</div>
                  <input
                    value={deliveryPlace}
                    onChange={(e) => setDeliveryPlace(e.target.value)}
                    disabled={isConfirmed}
                    className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-sm font-semibold text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                  />
                </label>

                <label className="col-span-2 block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                  <div className="text-xs font-medium tracking-wide text-gray-500">供方</div>
                  <input
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    disabled={isConfirmed}
                    className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-sm font-medium text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                  />
                </label>
                <label className="col-span-2 block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                  <div className="text-xs font-medium tracking-wide text-gray-500">需方</div>
                  <input
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    disabled={isConfirmed}
                    placeholder="填写需方公司/客户名称"
                    className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-sm font-medium text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                  />
                </label>

                <div className="col-span-2 grid grid-cols-2 gap-3 md:col-span-4 md:grid-cols-4 md:gap-x-8 md:gap-y-4">
                  <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs font-medium tracking-wide text-gray-500">价格口径</div>
                    <select
                      value={priceMode}
                      onChange={(e) =>
                        void handleChangePriceMode(e.target.value as ContractPriceMode)
                      }
                      disabled={isConfirmed}
                      className="mt-1 h-auto w-full appearance-none border-0 bg-transparent px-0 py-0 text-sm font-medium text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                    >
                      <option value="INCLUDED">含税</option>
                      <option value="EXCLUDED">不含税</option>
                    </select>
                  </label>
                  <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs font-medium tracking-wide text-gray-500">税率</div>
                    <input
                      value={taxRate}
                      onChange={(e) => setTaxRate(e.target.value)}
                      disabled={isConfirmed}
                      className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-sm font-medium text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                    />
                  </label>
                  <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs font-medium tracking-wide text-gray-500">付款方式</div>
                    <input
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      disabled={isConfirmed}
                      className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-sm font-medium text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                    />
                  </label>
                  <div className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs font-medium tracking-wide text-gray-500">锁价状态</div>
                    <div className="mt-1 text-sm font-medium text-gray-900">
                      {isConfirmed ? "已锁价" : "未锁价"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 border-t border-gray-200 pt-3">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-x-6 md:gap-y-2">
                  <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-[11px] tracking-wide text-gray-400">客户联系人</div>
                    <input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      disabled={isConfirmed}
                      className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-xs text-gray-600 outline-none focus:ring-0 disabled:text-gray-600"
                    />
                  </label>
                  <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-[11px] tracking-wide text-gray-400">客户电话</div>
                    <input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      disabled={isConfirmed}
                      className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-xs text-gray-600 outline-none focus:ring-0 disabled:text-gray-600"
                    />
                  </label>
                  <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-[11px] tracking-wide text-gray-400">供方联系人</div>
                    <input
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      disabled={isConfirmed}
                      className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-xs text-gray-600 outline-none focus:ring-0 disabled:text-gray-600"
                    />
                  </label>
                  <label className="block rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-[11px] tracking-wide text-gray-400">供方电话</div>
                    <input
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      disabled={isConfirmed}
                      className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-xs text-gray-600 outline-none focus:ring-0 disabled:text-gray-600"
                    />
                  </label>
                </div>
                {remark ? (
                  <label className="mt-3 block border-t border-gray-100 pt-2">
                    <div className="text-[11px] tracking-wide text-gray-400">备注</div>
                    <input
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      disabled={isConfirmed}
                      className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0 text-xs text-gray-600 outline-none focus:ring-0 disabled:text-gray-600"
                    />
                  </label>
                ) : null}
              </div>
            </section>
          </div>

          <div className="mt-5 space-y-4 md:mt-6 md:space-y-5">
            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="text-base font-bold text-gray-900 md:text-sm md:font-semibold">
                  商品明细
                </div>
                <Button
                  variant="outline"
                  onClick={addManualItem}
                  disabled={isConfirmed}
                  className="h-8 rounded-full px-3 text-xs font-semibold md:h-9 md:px-4 md:text-sm"
                >
                  <Plus className="mr-1 h-3.5 w-3.5 md:mr-1.5 md:h-4 md:w-4" />
                  手工新增明细
                </Button>
              </div>
              <div className="space-y-3 md:hidden">
                {items.map((item, index) => {
                  const amount = toAmount(item.weight, item.contractPrice);
                  const quantityColumns = resolveContractQuantityColumns({
                    productName: item.productName,
                    quantityText: item.quantityText,
                    quantityPiece: item.quantityPiece,
                    weight: toPositiveNumber(item.weight),
                  });
                  const mappedPrice = toNullableNumber(item.mappedPrice);

                  return (
                    <article
                      key={`mobile-${item.localId}`}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                    >
                      <div className="grid grid-cols-2 bg-slate-50">
                        <div className="min-w-0 px-4 py-3">
                          <div className="flex min-w-0 items-center gap-2">
                            {isConfirmed ? (
                              <div className="min-w-0 flex-1 break-words text-sm font-bold leading-6 text-slate-900 [overflow-wrap:anywhere]">
                                {index + 1}. {item.productName || "—"}
                              </div>
                            ) : (
                              <input
                                value={`${index + 1}. ${item.productName}`}
                                onChange={(e) =>
                                  updateItem(item.localId, {
                                    productName: e.target.value.replace(/^\s*\d+\.\s*/, ""),
                                  })
                                }
                                className="min-w-0 flex-1 border-0 bg-transparent px-0 py-0 text-sm font-bold leading-6 text-slate-900 outline-none focus:ring-0"
                              />
                            )}
                            {!isConfirmed ? (
                              <button
                                type="button"
                                onClick={() => removeItem(item.localId)}
                                title="删除"
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-red-500 active:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                        {isConfirmed ? (
                          <div className="min-w-0 break-words px-4 py-3 text-left text-sm font-semibold leading-6 text-slate-500 [overflow-wrap:anywhere]">
                            规格：
                            {buildContractSpecDisplay({
                              spec: item.spec,
                              thickness: item.thickness,
                              specDisplay: item.specDisplay,
                            }) || "—"}
                          </div>
                        ) : (
                          <label className="min-w-0 px-4 py-3">
                            <input
                              value={`规格：${buildContractSpecDisplay({
                                spec: item.spec,
                                thickness: item.thickness,
                                specDisplay: item.specDisplay,
                              })}`}
                              onChange={(e) =>
                                updateItem(item.localId, {
                                  specDisplay: e.target.value.replace(/^\s*规格[:：]\s*/, ""),
                                })
                              }
                              className="w-full border-0 bg-transparent px-0 py-0 text-left text-sm font-semibold leading-6 text-slate-500 outline-none focus:ring-0"
                            />
                          </label>
                        )}
                      </div>

                      <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100">
                        <label className="block px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">单价</div>
                          {mappedPrice != null && mappedPrice > 0 ? (
                            <div className="mb-1 whitespace-nowrap text-[11px] text-slate-400">
                              参考 {item.mappedPrice}
                            </div>
                          ) : null}
                          <input
                            value={item.contractPrice}
                            onChange={(e) =>
                              updateItem(item.localId, { contractPrice: e.target.value })
                            }
                            disabled={isConfirmed}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-slate-900 disabled:text-slate-900"
                          />
                          <div className="mt-0.5 text-right text-[11px] text-slate-400">元/吨</div>
                        </label>

                        <div className="block px-4 py-3">
                          <div className="text-[11px] text-slate-500">计价方式</div>
                          <div className="mt-1 text-right text-sm font-semibold text-slate-700">
                            元/吨
                          </div>
                        </div>

                        <label className="block px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">数量</div>
                          {quantityColumns.useRawTextEditor ? (
                            <textarea
                              value={quantityColumns.rawText}
                              onChange={(e) =>
                                updateItem(item.localId, {
                                  quantityText: e.target.value.trim(),
                                })
                              }
                              disabled={isConfirmed}
                              rows={2}
                              className="min-h-10 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-right text-sm font-medium leading-5 text-slate-900 outline-none focus:border-slate-900 disabled:text-slate-900"
                            />
                          ) : (
                            <div className="relative">
                              <input
                                value={
                                  quantityColumns.quantity === "—" ? "" : quantityColumns.quantity
                                }
                                onChange={(e) =>
                                  void handleQuantityChange(
                                    item,
                                    e.target.value,
                                    quantityColumns.unit
                                  )
                                }
                                disabled={isConfirmed}
                                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 pr-8 text-right text-sm font-medium tabular-nums text-slate-900 outline-none focus:border-slate-900 disabled:text-slate-900"
                              />
                              {quantityColumns.unit !== "—" ? (
                                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                                  {quantityColumns.unit}
                                </span>
                              ) : null}
                            </div>
                          )}
                        </label>

                        <label className="block px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">重量</div>
                          <div className="relative">
                            <input
                              value={item.weight}
                              onChange={(e) => updateItem(item.localId, { weight: e.target.value })}
                              disabled={isConfirmed}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 pr-8 text-right text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-slate-900 disabled:text-slate-900"
                            />
                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                              吨
                            </span>
                          </div>
                        </label>

                        <div className="block px-4 py-3">
                          <div className="text-[11px] text-slate-500">金额</div>
                          <div className="mt-1 text-right text-sm font-black tabular-nums tracking-tight text-slate-950">
                            {formatContractAmount(amount) || "—"}
                          </div>
                        </div>

                        <label className="block px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">备注</div>
                          <input
                            value={item.remark}
                            onChange={(e) => updateItem(item.localId, { remark: e.target.value })}
                            disabled={isConfirmed}
                            placeholder="—"
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm font-semibold text-slate-700 outline-none focus:border-slate-900 disabled:text-slate-700"
                          />
                        </label>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="hidden overflow-x-auto rounded-[14px] border border-gray-200 md:block md:rounded-2xl">
                <table className="min-w-[720px] border-collapse text-sm md:min-w-full">
                  <thead className="bg-gray-100 text-gray-700">
                    <tr>
                      <th className="w-14 whitespace-nowrap border-b border-gray-200 px-2 py-3 text-center font-semibold">
                        行号
                      </th>
                      <th className="min-w-[92px] whitespace-nowrap border-b border-gray-200 px-3 py-3 text-left font-semibold">
                        产品名称
                      </th>
                      <th className="min-w-[108px] whitespace-nowrap border-b border-gray-200 px-3 py-3 text-left font-semibold">
                        规格
                      </th>
                      <th className="min-w-[136px] whitespace-nowrap border-b border-gray-200 px-2 py-3 text-right font-semibold">
                        数量
                      </th>
                      <th className="w-24 whitespace-nowrap border-b border-gray-200 px-2 py-3 text-right font-semibold">
                        重量
                      </th>
                      <th className="w-20 whitespace-nowrap border-b border-gray-200 px-2 py-3 text-right font-semibold">
                        单价
                      </th>
                      <th className="w-24 whitespace-nowrap border-b border-gray-200 px-2 py-3 text-right font-semibold">
                        金额
                      </th>
                      {!isConfirmed ? (
                        <th className="w-16 whitespace-nowrap border-b border-gray-200 px-2 py-3 text-center font-semibold">
                          操作
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="bg-white">
                    {items.map((item, index) => {
                      const amount = toAmount(item.weight, item.contractPrice);
                      const quantityColumns = resolveContractQuantityColumns({
                        productName: item.productName,
                        quantityText: item.quantityText,
                        quantityPiece: item.quantityPiece,
                        weight: toPositiveNumber(item.weight),
                      });
                      const mappedPrice = toNullableNumber(item.mappedPrice);
                      return (
                        <tr key={item.localId} className="transition-colors hover:bg-gray-50/80">
                          <td className="border-b border-gray-100 px-3 py-3 text-center text-sm font-medium text-gray-500">
                            {index + 1}
                          </td>
                          <td className="border-b border-gray-100 px-3 py-3 align-top">
                            <input
                              value={item.productName}
                              onChange={(e) =>
                                updateItem(item.localId, { productName: e.target.value })
                              }
                              disabled={isConfirmed}
                              className="w-full border-0 bg-transparent px-0 py-0 text-sm font-semibold text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                            />
                          </td>
                          <td className="border-b border-gray-100 px-3 py-3 align-top">
                            <input
                              value={buildContractSpecDisplay({
                                spec: item.spec,
                                thickness: item.thickness,
                                specDisplay: item.specDisplay,
                              })}
                              onChange={(e) =>
                                updateItem(item.localId, {
                                  specDisplay: e.target.value,
                                })
                              }
                              disabled={isConfirmed}
                              className="w-full border-0 bg-transparent px-0 py-0 text-sm text-gray-700 outline-none focus:ring-0 disabled:text-gray-700"
                            />
                          </td>
                          <td className="border-b border-gray-100 px-3 py-3 text-right align-top">
                            {quantityColumns.useRawTextEditor ? (
                              <textarea
                                value={quantityColumns.rawText}
                                onChange={(e) =>
                                  updateItem(item.localId, {
                                    quantityText: e.target.value.trim(),
                                  })
                                }
                                disabled={isConfirmed}
                                rows={2}
                                className="w-full resize-none border-0 bg-transparent px-0 py-0 text-right text-sm leading-5 text-gray-700 outline-none focus:ring-0 disabled:text-gray-700"
                              />
                            ) : (
                              <div className="relative">
                                <input
                                  value={
                                    quantityColumns.quantity === "—" ? "" : quantityColumns.quantity
                                  }
                                  onChange={(e) =>
                                    void handleQuantityChange(
                                      item,
                                      e.target.value,
                                      quantityColumns.unit
                                    )
                                  }
                                  disabled={isConfirmed}
                                  className="w-full border-0 bg-transparent px-0 py-0 pr-7 text-right text-sm tabular-nums text-gray-700 outline-none focus:ring-0 disabled:text-gray-700"
                                />
                                {quantityColumns.unit !== "—" ? (
                                  <span className="pointer-events-none absolute right-0 top-0 text-sm text-gray-500">
                                    {quantityColumns.unit}
                                  </span>
                                ) : null}
                              </div>
                            )}
                          </td>
                          <td className="border-b border-gray-100 px-3 py-3 text-right align-top">
                            <div className="relative">
                              <input
                                value={item.weight}
                                onChange={(e) =>
                                  updateItem(item.localId, { weight: e.target.value })
                                }
                                disabled={isConfirmed}
                                className="w-full border-0 bg-transparent px-0 py-0 pr-7 text-right text-sm tabular-nums text-gray-700 outline-none focus:ring-0 disabled:text-gray-700"
                              />
                              <span className="pointer-events-none absolute right-0 top-0 text-sm text-gray-500">
                                吨
                              </span>
                            </div>
                          </td>
                          <td className="border-b border-gray-100 px-3 py-3 text-right align-top">
                            {mappedPrice != null && mappedPrice > 0 ? (
                              <div className="whitespace-nowrap text-[11px] text-gray-400">
                                参考 {item.mappedPrice}
                              </div>
                            ) : null}
                            <input
                              value={item.contractPrice}
                              onChange={(e) =>
                                updateItem(item.localId, { contractPrice: e.target.value })
                              }
                              disabled={isConfirmed}
                              className="w-full border-0 bg-transparent px-0 py-0 text-right text-sm font-medium tabular-nums text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                            />
                            <div className="mt-0.5 whitespace-nowrap text-[11px] text-gray-400">
                              元/吨
                            </div>
                          </td>
                          <td className="border-b border-gray-100 px-3 py-3 text-right align-top text-base font-bold tabular-nums whitespace-nowrap text-gray-900">
                            {formatContractAmount(amount) || "—"}
                          </td>
                          {!isConfirmed ? (
                            <td className="border-b border-gray-100 px-3 py-3 text-center align-top">
                              <button
                                type="button"
                                onClick={() => removeItem(item.localId)}
                                title="删除"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-red-500 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 md:rounded-2xl md:px-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-end">
                <div className="mr-auto">
                  <div className="text-sm font-semibold text-slate-900">汇总</div>
                  <div className="mt-1 text-xs leading-5 text-slate-500">
                    汇总口径以合同明细重量与金额为准。
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-left md:min-w-32 md:rounded-2xl md:px-4 md:text-right">
                  <div className="text-[11px] text-slate-500 md:text-xs md:font-medium md:tracking-wide">
                    合计重量
                  </div>
                  <div className="mt-1 text-xl font-black tracking-tight text-slate-950 md:text-lg md:font-semibold">
                    {formatContractWeight(totals.totalWeight) || "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-left md:min-w-32 md:rounded-2xl md:px-4 md:text-right">
                  <div className="text-[11px] text-slate-500 md:text-xs md:font-medium md:tracking-wide">
                    合计金额
                  </div>
                  <div className="mt-1 text-2xl font-black tracking-tight text-slate-950 md:text-xl">
                    {formatContractAmount(totals.totalAmount) || "—"}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-white px-5 py-4">
              <div className="text-sm font-semibold text-gray-900">条款区</div>
              <div className="mt-4 space-y-4">
                <label className="block">
                  <div className="mb-2 text-xs font-medium tracking-wide text-gray-500">
                    默认条款模板
                  </div>
                  <textarea
                    value={getDefaultContractTerms()}
                    disabled
                    rows={6}
                    className="w-full resize-none rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4 text-[13px] leading-[1.6] text-gray-600"
                  />
                </label>
                {!isConfirmed || termsExtra.trim() ? (
                  <label className="block">
                    <div className="mb-2 text-xs font-medium tracking-wide text-gray-500">
                      附加条款
                    </div>
                    <textarea
                      value={termsExtra}
                      onChange={(e) => setTermsExtra(e.target.value)}
                      disabled={isConfirmed}
                      rows={5}
                      className="w-full resize-none rounded-2xl border border-gray-200 bg-white px-4 py-4 text-[13px] leading-[1.6] text-gray-700 outline-none focus:border-gray-900 disabled:bg-gray-50"
                    />
                  </label>
                ) : null}
              </div>
            </section>

            {!isConfirmed ? (
              <section className="rounded-2xl border border-gray-200 bg-white px-5 py-4">
                <div className="text-sm font-semibold text-gray-900">签章区</div>
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-dashed border-gray-300 px-4 py-5 text-sm text-gray-700">
                    <div className="font-semibold text-gray-900">供方</div>
                    <div className="mt-2">{sellerName || "天津市钢信通商贸有限公司"}</div>
                    <div className="mt-2">联系人：{contactPerson || "待填写"}</div>
                    <div className="mt-1">电话：{contactPhone || "待填写"}</div>
                  </div>
                  <div className="rounded-2xl border border-dashed border-gray-300 px-4 py-5 text-sm text-gray-700">
                    <div className="font-semibold text-gray-900">需方</div>
                    <div className="mt-2">{buyerName || customerName || "待填写"}</div>
                    <div className="mt-2">客户：{customerName || "待填写"}</div>
                    <div className="mt-1">日期：{formatContractDate(signDate) || "待填写"}</div>
                  </div>
                </div>
                <div className="mt-4 rounded-2xl border border-dashed border-gray-300 px-4 py-10 text-center text-sm text-gray-400">
                  公章与签字区域
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </div>
      {order?.id ? (
        <HoldOrderDialog
          open={holdOrderDialogOpen}
          listId={selectedFavoriteListId || order.sourceFavoriteListId || 0}
          listName={
            sourceFavoriteListName || order.listNameSnapshot || order.contractNo || "合同留货"
          }
          items={holdOrderItems}
          initialContractOrderId={order.id}
          onClose={() => setHoldOrderDialogOpen(false)}
        />
      ) : null}
    </div>
  );
}
