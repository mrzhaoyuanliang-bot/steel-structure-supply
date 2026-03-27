// src/components/favorites/ContractEditor.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Download, Loader2, Plus, RefreshCw, Save, ShieldCheck, Trash2 } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { resolveProductCode } from "@/lib/productCatalog";
import { formatShipmentQuantity } from "@/lib/delivery-order-format";
import { isMeterOnlySteelType, isPipeType, isProfileType } from "@/lib/weightCalc";
import { buildSteelHashRangeCandidates } from "@/lib/specParser";
import {
  buildContractSpecDisplay,
  buildContractCopyText,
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
  weight: string;
  mappedPrice: string;
  contractPrice: string;
  remark: string;
  sortOrder: number;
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
  return resolveProductCode(productType) || resolveProductCode(productName) || String(productType || "").trim();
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
  const productName = String(input.productName || "").trim().toLowerCase();
  const pieceLength =
    input.pieceLengthM != null && Number.isFinite(Number(input.pieceLengthM)) && Number(input.pieceLengthM) > 0
      ? Number(input.pieceLengthM)
      : 6;

  const isMeterBased =
    productType === "c_steel" ||
    productType === "z_steel" ||
    isMeterOnlySteelType(productType) ||
    productName.includes("带钢") ||
    productName.includes("卷") ||
    productName.includes("彩涂") ||
    productName.includes("板");

  const isPieceBased =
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
    weight: toText(item.weight),
    mappedPrice: toText(item.mappedPrice),
    contractPrice: toText(item.contractPrice),
    remark: item.remark || "",
    sortOrder: item.sortOrder,
  };
}

function mapFavoriteRowToForm(row: FavoriteListItemRow, priceMode: ContractPriceMode): ContractItemForm {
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
    weight: "",
    mappedPrice: "",
    contractPrice: "",
    remark: "",
    sortOrder,
  };
}

export default function ContractEditor({ initialOrder, favoriteListId, onSaved }: ContractEditorProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(!initialOrder && Boolean(favoriteListId));
  const [saving, setSaving] = useState(false);
  const [refreshingPrice, setRefreshingPrice] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletingProfile, setDeletingProfile] = useState(false);
  const [nextStepOpen, setNextStepOpen] = useState(false);
  const [profileLookupKey, setProfileLookupKey] = useState<string | null>(null);
  const [profile, setProfile] = useState<ContractCustomerProfile | null>(null);
  const [order, setOrder] = useState<ContractDetail | null>(initialOrder || null);
  const [sourceFavoriteListName, setSourceFavoriteListName] = useState(initialOrder?.listNameSnapshot || "");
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
  const [signDate, setSignDate] = useState(initialOrder?.signDate ? String(initialOrder.signDate).slice(0, 10) : "");
  const [signPlace, setSignPlace] = useState(initialOrder?.signPlace || "天津");
  const [deliveryPlace, setDeliveryPlace] = useState(initialOrder?.deliveryPlace || DEFAULT_DELIVERY_PLACE);
  const [sellerName, setSellerName] = useState(initialOrder?.sellerName || DEFAULT_SELLER_NAME);
  const [buyerName, setBuyerName] = useState(initialOrder?.buyerName || "");
  const [contactPerson, setContactPerson] = useState(initialOrder?.contactPerson || DEFAULT_CONTACT_PERSON);
  const [contactPhone, setContactPhone] = useState(initialOrder?.contactPhone || DEFAULT_CONTACT_PHONE);
  const [priceMode, setPriceMode] = useState<ContractPriceMode>(initialOrder?.priceMode || "INCLUDED");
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
          json?.ok && Array.isArray(json?.lists)
            ? (json.lists as FavoriteListSummary[])
            : []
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
          setProfile(null);
          return;
        }
        setProfile(nextProfile);
        if (!buyer && nextProfile.buyerName) setBuyerName(nextProfile.buyerName);
        if (!customer && nextProfile.customerName) setCustomerName(nextProfile.customerName);
        if (!customerPhone && nextProfile.customerPhone) setCustomerPhone(nextProfile.customerPhone);
        if ((!deliveryPlace || deliveryPlace === DEFAULT_DELIVERY_PLACE) && nextProfile.deliveryPlace) {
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

  async function loadFavoriteListItems(listId: number, nextPriceMode: ContractPriceMode, refreshOnly = false) {
    try {
      if (refreshOnly) {
        setRefreshingPrice(true);
      } else {
        setLoading(true);
      }

      const res = await fetch(`/api/favorites/list?listId=${listId}`, { cache: "no-store" });
      const draftsRes = await fetch(`/api/favorites/drafts?listId=${listId}`, { cache: "no-store" });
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
            ((quote?.weightPerMeter != null && Number(quote.weightPerMeter) > 0) ||
              (quote?.weightPerPiece != null && Number(quote.weightPerPiece) > 0))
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
              const weightPerMeter = toPositiveNumberOrNull(payload?.ok ? payload?.data?.weightPerMeter : null);
              const weightPerPiece = toPositiveNumberOrNull(payload?.ok ? payload?.data?.weightPerPiece : null);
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
            const shouldSyncContractPrice = item.contractPrice === item.mappedPrice || !item.contractPrice;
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
    const totalWeightRaw = items.reduce((sum, item) => sum + (toPositiveNumber(item.weight) || 0), 0);
    const totalAmountRaw = items.reduce((sum, item) => sum + (toAmount(item.weight, item.contractPrice) || 0), 0);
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

  const addManualItem = () => {
    if (isConfirmed) return;
    setItems((prev) => [...prev, buildManualItem(prev.length)]);
  };

  const removeItem = (localId: string) => {
    if (isConfirmed) return;
    setItems((prev) => prev.filter((item) => item.localId !== localId).map((item, index) => ({ ...item, sortOrder: index })));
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

  const handleOpenNextStep = (target: "hold" | "loading" | "delivery") => {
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
    const pathname =
      target === "hold"
        ? "/favorites/hold-orders/create"
        : target === "loading"
          ? "/favorites/loading-orders/create"
          : "/favorites/delivery-orders/create";
    router.push(`${pathname}?contractId=${contractId}`);
  };

  const previewOrder = useMemo<ContractDetail>(
    () => ({
      id: order?.id || 0,
      contractNo: order?.contractNo || "未保存",
      sourceType:
        order?.sourceType ||
        (sourceMode === "FAVORITE_LIST" ? "FAVORITE_LIST" : "MANUAL"),
      sourceFavoriteListId:
        sourceMode === "FAVORITE_LIST"
          ? selectedFavoriteListId || order?.sourceFavoriteListId || null
          : null,
      listNameSnapshot: sourceFavoriteListName || order?.listNameSnapshot || null,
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
      createdAt: order?.createdAt || new Date().toISOString(),
      updatedAt: order?.updatedAt || new Date().toISOString(),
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
        weight: item.weight || null,
        mappedPrice: item.mappedPrice || null,
        contractPrice: item.contractPrice || null,
        amount: toAmount(toText(item.weight), toText(item.contractPrice)),
        remark: item.remark || null,
        sortOrder: index,
        createdAt: order?.createdAt || new Date().toISOString(),
        updatedAt: order?.updatedAt || new Date().toISOString(),
      })),
    }),
    [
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
    ]
  );

  const handleExportPdf = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      await applyChineseFont(doc);
      doc.setFont("ArialUnicodeMS", "normal");

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const leftX = 16;
      const rightX = 108;
      const labelWidth = 22;
      const rowHeight = 7;
      const topMargin = 18;
      const bottomMargin = 18;

      const ensureSpace = (currentY: number, requiredHeight: number) => {
        if (currentY + requiredHeight <= pageHeight - bottomMargin) {
          return currentY;
        }
        doc.addPage();
        doc.setFont("ArialUnicodeMS", "normal");
        return topMargin;
      };

      const drawPair = (
        y: number,
        leftLabel: string,
        leftValue: string,
        rightLabel: string,
        rightValue: string
      ) => {
        doc.setFontSize(10.5);
        doc.text(leftLabel, leftX, y);
        doc.text(leftValue, leftX + labelWidth, y);
        doc.text(rightLabel, rightX, y);
        doc.text(rightValue, rightX + labelWidth, y);
      };

      doc.setFontSize(13);
      doc.setTextColor(75, 85, 99);
      doc.text("天津市钢信通商贸有限公司", pageWidth / 2, 20, { align: "center" });
      doc.setFontSize(20);
      doc.setTextColor(17, 24, 39);
      doc.text("钢材销售合同", pageWidth / 2, 30, { align: "center" });

      doc.setDrawColor(160, 160, 160);
      doc.line(16, 36, 194, 36);

      let headerY = 44;
      drawPair(
        headerY,
        "合同编号：",
        toContractBlank(previewOrder.contractNo),
        "签订地点：",
        toContractBlank(previewOrder.signPlace)
      );
      headerY += rowHeight;
      drawPair(
        headerY,
        "签订日期：",
        toContractBlank(formatContractDate(previewOrder.signDate)),
        "交货地点：",
        toContractBlank(previewOrder.deliveryPlace)
      );
      headerY += rowHeight;
      drawPair(
        headerY,
        "供方：",
        toContractBlank(previewOrder.sellerName || "天津市钢信通商贸有限公司"),
        "需方：",
        toContractBlank(previewOrder.buyerName || previewOrder.customerName)
      );
      headerY += rowHeight;
      drawPair(
        headerY,
        "联系人：",
        toContractBlank(previewOrder.contactPerson),
        "需方电话：",
        toContractBlank(previewOrder.customerPhone)
      );
      headerY += rowHeight;
      drawPair(
        headerY,
        "价格口径：",
        toContractBlank(getContractPriceModeLabel(previewOrder.priceMode)),
        "税率：",
        toContractBlank(formatContractTaxRate(previewOrder.taxRate))
      );
      headerY += rowHeight;
      drawPair(
        headerY,
        "付款方式：",
        toContractBlank(previewOrder.paymentMode),
        "锁价状态：",
        previewOrder.isPriceLocked ? "已锁价" : "未锁价"
      );

      autoTable(doc, {
        startY: headerY + 8,
        head: [["No.", "产品名称", "规格", "数量", "重量", "单价", "金额"]],
        body: previewOrder.items.map((item, index) => [
          String(index + 1),
          item.productName,
          buildContractSpecDisplay(item),
          formatContractQuantityCell(item.quantityText),
          formatContractWeight(item.weight) || toContractPending(""),
          formatContractPriceText(item.contractPrice),
          formatPdfMoneyCell(item.amount),
        ]),
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 8.8,
          cellPadding: 2.2,
          textColor: [31, 41, 55],
          lineColor: [180, 180, 180],
          lineWidth: 0.1,
        },
        headStyles: {
          fillColor: [55, 65, 81],
          textColor: [255, 255, 255],
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          halign: "center",
          valign: "middle",
        },
        margin: { left: 14, right: 14 },
        columnStyles: {
          0: { cellWidth: 10, halign: "center" },
          1: { cellWidth: 28 },
          2: { cellWidth: 28 },
          3: { cellWidth: 44 },
          4: { cellWidth: 20, halign: "center" },
          5: { cellWidth: 18, halign: "right" },
          6: { cellWidth: 30, halign: "right" },
        },
      });

      const endY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 110;
      const totalWeightText = previewOrder.totalWeight != null ? formatContractWeight(previewOrder.totalWeight) : "______ 吨";
      const totalAmountRaw = formatContractAmountRaw(previewOrder.totalAmount);
      const totalAmountText = totalAmountRaw ? `￥ ${totalAmountRaw} 元` : "￥ __________ 元";
      const defaultTermsLines = doc.splitTextToSize(getDefaultContractTerms(), 176);
      const extraTermsLines = previewOrder.termsExtra ? doc.splitTextToSize(previewOrder.termsExtra, 176) : [];
      const summaryHeight = 28;
      const defaultTermsHeight = 8 + defaultTermsLines.length * 5 + 6;
      const extraTermsHeight = extraTermsLines.length > 0 ? 8 + extraTermsLines.length * 5 + 6 : 0;
      const signatureHeight = 32;
      const tailBlockHeight =
        summaryHeight + defaultTermsHeight + extraTermsHeight + signatureHeight;

      let currentY = endY + 12;
      if (currentY + tailBlockHeight > pageHeight - bottomMargin) {
        doc.addPage();
        doc.setFont("ArialUnicodeMS", "normal");
        currentY = topMargin;
      }

      currentY = ensureSpace(currentY, summaryHeight);
      doc.setFontSize(11);
      doc.text(`合计重量：${totalWeightText}`, 14, currentY);
      doc.text(`合计金额（大写）：${formatChineseUppercaseAmount(previewOrder.totalAmount)}`, 14, currentY + 8);
      doc.text(`小写：${totalAmountText}`, 14, currentY + 16);

      currentY += summaryHeight;
      currentY = ensureSpace(currentY, defaultTermsHeight);
      doc.setFontSize(10);
      doc.text("默认条款：", 14, currentY);
      doc.text(defaultTermsLines, 18, currentY + 7);

      currentY += defaultTermsHeight;

      if (extraTermsLines.length > 0) {
        currentY = ensureSpace(currentY, extraTermsHeight);
        doc.text("附加条款：", 14, currentY);
        doc.text(extraTermsLines, 18, currentY + 7);
        currentY += extraTermsHeight;
      }

      currentY = ensureSpace(currentY, signatureHeight);
      const signatureY = currentY;

      doc.setFontSize(10.5);
      doc.text(`供方：${previewOrder.sellerName || "天津市钢信通商贸有限公司"}（盖章）`, 14, signatureY);
      doc.text(`需方：${toContractBlank(previewOrder.buyerName || previewOrder.customerName)}（签字/盖章）`, 108, signatureY);
      doc.setFontSize(9.5);
      doc.text(`供方联系人：${toContractBlank(previewOrder.contactPerson)}`, 14, signatureY + 8);
      doc.text(`供方电话：${toContractBlank(previewOrder.contactPhone)}`, 14, signatureY + 15);
      doc.setFontSize(10.5);
      doc.text(`日期：${formatContractDateCn(previewOrder.signDate) || "______年____月____日"}`, 108, signatureY + 15);
      doc.rect(142, signatureY - 8, 38, 24);
      doc.setFontSize(9);
      doc.text("盖章区域", 151, signatureY + 5);
      doc.save(`合同-${previewOrder.contractNo || "草稿"}.pdf`);
    } catch (error) {
      console.error("导出合同失败:", error);
      toast.error("导出 PDF 失败");
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteCustomerProfile = async () => {
    if (deletingProfile) return;
    const buyer = String(buyerName || "").trim();
    const customer = String(customerName || "").trim();
    if (!buyer && !customer) {
      toast.error("当前没有可删除的客户档案");
      return;
    }
    if (!window.confirm("确认删除该客户的回填档案吗？不会影响已保存的历史合同。")) {
      return;
    }

    try {
      setDeletingProfile(true);
      const query = new URLSearchParams();
      if (buyer) query.set("buyerName", buyer);
      if (customer) query.set("customerName", customer);
      const res = await fetch(`/api/contracts/customer-profile?${query.toString()}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除客户档案失败");
      }
      setProfile(null);
      setProfileLookupKey(null);
      toast.success("客户档案已删除");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除客户档案失败");
    } finally {
      setDeletingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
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
      <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => void handleSave("DRAFT")}
            disabled={saving}
            className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
          >
            {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
            保存草稿
          </Button>
          <Button
            variant="outline"
            onClick={() => void handleSave("CONFIRMED")}
            disabled={saving || isConfirmed}
            className="h-9 rounded-full px-4 text-sm font-semibold"
          >
            <ShieldCheck className="mr-1.5 h-4 w-4" />
            {isConfirmed ? "合同已确认" : "确认合同"}
          </Button>
          {order?.id && (status === "CONFIRMED" || isPriceLocked) ? (
            <div className="relative">
              <Button
                variant="outline"
                onClick={() => setNextStepOpen((prev) => !prev)}
                className="h-9 rounded-full px-4 text-sm font-semibold"
              >
                下一步
                <ChevronDown className="ml-1.5 h-4 w-4" />
              </Button>
              {nextStepOpen ? (
                <div className="absolute left-0 z-20 mt-2 w-40 rounded-2xl border border-gray-200 bg-white p-2 shadow-lg">
                  <button
                    type="button"
                    onClick={() => handleOpenNextStep("hold")}
                    className="flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                  >
                    去留货
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenNextStep("loading")}
                    className="mt-1 flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                  >
                    去装车
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenNextStep("delivery")}
                    className="mt-1 flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                  >
                    去发货单
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          <Button variant="outline" onClick={handleExportPdf} disabled={exporting} className="h-9 rounded-full px-4 text-sm font-semibold">
            <Download className="mr-1.5 h-4 w-4" />
            {exporting ? "导出中..." : "下载 PDF"}
          </Button>
          {sourceMode === "FAVORITE_LIST" && selectedFavoriteListId ? (
            <Button
              variant="outline"
              onClick={() => void loadFavoriteListItems(selectedFavoriteListId, priceMode, true)}
              disabled={refreshingPrice || isConfirmed}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              <RefreshCw className={`mr-1.5 h-4 w-4 ${refreshingPrice ? "animate-spin" : ""}`} />
              刷新价格
            </Button>
          ) : null}
        </div>

        {!order ? (
          <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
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

        <div className="mt-5 max-w-[210mm] rounded-[28px] border border-gray-100 bg-white px-6 py-7 shadow-sm">
          <div className="text-center">
            <div className="text-[28px] font-extrabold tracking-tight text-gray-900">天津市钢信通合同单</div>
            <div className="mt-2 text-sm text-gray-500">合同编号：{previewOrder.contractNo}</div>
            {sourceFavoriteListName ? <div className="mt-1 text-xs text-gray-400">来源清单：{sourceFavoriteListName}</div> : null}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4">
            <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div className="text-sm font-semibold text-gray-900">合同抬头信息</div>
              <div className="mt-3 space-y-4">
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="mb-3 text-xs font-semibold tracking-wide text-gray-500">签约信息</div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <label className="block">
                      <div className="mb-1 text-xs text-gray-500">签订日期</div>
                      <input type="date" value={signDate} onChange={(e) => setSignDate(e.target.value)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                    <label className="block">
                      <div className="mb-1 text-xs text-gray-500">签订地点</div>
                      <input value={signPlace} onChange={(e) => setSignPlace(e.target.value)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                    <label className="block md:col-span-2">
                      <div className="mb-1 text-xs text-gray-500">交货地点</div>
                      <input value={deliveryPlace} onChange={(e) => setDeliveryPlace(e.target.value)} disabled={isConfirmed} placeholder="填写交货地点" className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="mb-1 text-xs font-semibold tracking-wide text-gray-500">供方信息（我方）</div>
                  <div className="mb-3 text-xs text-gray-400">天津市钢信通商贸有限公司一侧信息</div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <label className="block">
                      <div className="mb-1 text-xs text-gray-500">供方公司名称</div>
                      <input value={sellerName} onChange={(e) => setSellerName(e.target.value)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                    <label className="block">
                      <div className="mb-1 text-xs text-gray-500">供方联系人</div>
                      <input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} disabled={isConfirmed} placeholder="填写我方联系人" className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                    <label className="block md:col-span-2">
                      <div className="mb-1 text-xs text-gray-500">供方联系电话</div>
                      <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} disabled={isConfirmed} placeholder="填写我方联系电话" className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="mb-1 text-xs font-semibold tracking-wide text-gray-500">需方信息（客户）</div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="text-xs text-gray-400">客户签约主体与联系信息</div>
                    {profile ? (
                      <Button
                        variant="outline"
                        onClick={() => void handleDeleteCustomerProfile()}
                        disabled={deletingProfile || isConfirmed}
                        className="h-7 rounded-full border-red-200 px-3 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                      >
                        {deletingProfile ? "删除中..." : "删除客户档案"}
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <label className="block">
                      <div className="mb-1 text-xs text-gray-500">需方公司名称</div>
                      <input value={buyerName} onChange={(e) => setBuyerName(e.target.value)} disabled={isConfirmed} placeholder="填写需方公司/客户名称" className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                    <label className="block">
                      <div className="mb-1 text-xs text-gray-500">客户名称</div>
                      <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                    <label className="block md:col-span-2">
                      <div className="mb-1 text-xs text-gray-500">客户电话</div>
                      <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                    </label>
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div className="text-sm font-semibold text-gray-900">价格与结算规则区</div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">价格口径</div>
                  <select value={priceMode} onChange={(e) => void handleChangePriceMode(e.target.value as ContractPriceMode)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50">
                    <option value="INCLUDED">含税</option>
                    <option value="EXCLUDED">不含税</option>
                  </select>
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">税率</div>
                  <input value={taxRate} onChange={(e) => setTaxRate(e.target.value)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">付款方式</div>
                  <input value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">锁价状态</div>
                  <input value={isConfirmed ? "已锁价" : "未锁价"} disabled className="h-11 w-full rounded-2xl border border-gray-200 bg-gray-100 px-4 text-sm text-gray-500" />
                </label>
                <label className="block md:col-span-2">
                  <div className="mb-1 text-xs text-gray-500">备注</div>
                  <input value={remark} onChange={(e) => setRemark(e.target.value)} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                </label>
              </div>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-gray-900">商品明细区</div>
                <Button variant="outline" onClick={addManualItem} disabled={isConfirmed} className="h-9 rounded-full px-4 text-sm font-semibold">
                  <Plus className="mr-1.5 h-4 w-4" />
                  手工新增明细
                </Button>
              </div>
              <div className="mt-4 space-y-3">
                {items.map((item, index) => {
                  const amount = toAmount(item.weight, item.contractPrice);
                  return (
                    <div key={item.localId} className="rounded-2xl border border-gray-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-sm font-semibold text-gray-900">明细 {index + 1}</div>
                        <Button
                          variant="outline"
                          onClick={() => removeItem(item.localId)}
                          disabled={isConfirmed}
                          className="h-8 rounded-full border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                          删除
                        </Button>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">产品名称</div>
                          <input value={item.productName} onChange={(e) => updateItem(item.localId, { productName: e.target.value })} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">规格</div>
                          <input
                            value={item.spec}
                            onChange={(e) =>
                              updateItem(item.localId, {
                                spec: e.target.value,
                                specDisplay: buildContractSpecDisplay({
                                  spec: e.target.value,
                                  thickness: item.thickness,
                                }),
                              })
                            }
                            disabled={isConfirmed}
                            className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                          />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">厚度</div>
                          <input
                            value={item.thickness}
                            onChange={(e) =>
                              updateItem(item.localId, {
                                thickness: e.target.value,
                                specDisplay: buildContractSpecDisplay({
                                  spec: item.spec,
                                  thickness: e.target.value,
                                }),
                              })
                            }
                            disabled={isConfirmed}
                            placeholder="如：2.5"
                            className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                          />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">完整规格</div>
                          <input
                            value={buildContractSpecDisplay({
                              spec: item.spec,
                              thickness: item.thickness,
                              specDisplay: item.specDisplay,
                            })}
                            disabled
                            className="h-11 w-full rounded-2xl border border-gray-200 bg-gray-100 px-4 text-sm text-gray-500"
                          />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">数量描述</div>
                          <input value={item.quantityText} onChange={(e) => updateItem(item.localId, { quantityText: e.target.value })} disabled={isConfirmed} placeholder="如：18支/件，20件 + 15支（共375支）" className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">重量（吨）</div>
                          <input value={item.weight} onChange={(e) => updateItem(item.localId, { weight: e.target.value })} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">默认价格</div>
                          <input value={item.mappedPrice} onChange={(e) => updateItem(item.localId, { mappedPrice: e.target.value })} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">合同价格</div>
                          <input value={item.contractPrice} onChange={(e) => updateItem(item.localId, { contractPrice: e.target.value })} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">金额</div>
                          <input value={formatContractAmount(amount)} disabled className="h-11 w-full rounded-2xl border border-gray-200 bg-gray-100 px-4 text-sm text-gray-500" />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">备注</div>
                          <input value={item.remark} onChange={(e) => updateItem(item.localId, { remark: e.target.value })} disabled={isConfirmed} className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 rounded-2xl bg-gray-900 px-4 py-4 text-sm text-white">
                合计重量：{formatContractWeight(totals.totalWeight) || "—"} ｜ 合计金额：{formatContractAmount(totals.totalAmount) || "—"} ｜ 状态：{getContractStatusLabel(status)}
              </div>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div className="text-sm font-semibold text-gray-900">条款区</div>
              <div className="mt-3 grid grid-cols-1 gap-3">
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">默认条款模板</div>
                  <textarea value={getDefaultContractTerms()} disabled rows={5} className="w-full rounded-2xl border border-gray-200 bg-gray-100 px-4 py-3 text-sm text-gray-500" />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">附加条款</div>
                  <textarea value={termsExtra} onChange={(e) => setTermsExtra(e.target.value)} disabled={isConfirmed} rows={5} className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50" />
                </label>
              </div>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div className="text-sm font-semibold text-gray-900">签章区</div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-600">
                  供方：{sellerName || "天津市钢信通"}
                </div>
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-600">
                  供方联系人：{contactPerson || "待填写"}
                  <br />
                  供方电话：{contactPhone || "待填写"}
                </div>
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-600">
                  需方：{buyerName || customerName || "待填写"}
                </div>
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-600">
                  日期：{formatContractDate(signDate) || "待填写"}
                </div>
              </div>
              <div className="mt-3 rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-8 text-center text-sm text-gray-400">
                公章位置预留
              </div>
            </section>
          </div>
        </div>

        {order ? (
          <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold text-gray-900">微信复制预览</div>
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-gray-50 p-4 text-xs leading-6 text-gray-700">
              {buildContractCopyText(previewOrder)}
            </pre>
          </div>
        ) : null}
      </div>
    </div>
  );
}
