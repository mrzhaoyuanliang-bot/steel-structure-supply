import { PrismaClient } from "@prisma/client";
import { PRODUCT_CATALOG, type ProductCatalogItem } from "@/lib/productCatalog";

export type ProductFamilySource = {
  id: number | string;
  name: string;
  spec?: string | null;
  category?: string | null;
  productType?: string | null;
  slug?: string | null;
  main_image?: string | null;
  main_image_thumb?: string | null;
  price?: number | null;
  updatedAt?: string | Date | null;
  createdAt?: string | Date | null;
};

export type ProductFamilyCard = ProductFamilySource & {
  familyKey: string;
  commonSpecs: string[];
  quoteSpecCount: number;
  materialSummary: string | null;
  warehouseSummary: string | null;
  warehouseCount: number;
};

type BuildProductFamilyCardsOptions = {
  includeQuoteSummaries?: boolean;
};

type FlatQuoteRow = {
  productType: string;
  spec: string;
  thickness: string | null;
  material: string | null;
  warehouseName: string | null;
  priceTax: number;
  updatedAt: Date;
};

type PipeQuoteRow = {
  productType: string;
  specRaw: string | null;
  material: string | null;
  warehouseName: string | null;
  updatedAt: Date;
};

type SpecIndexRow = {
  productType: string;
  spec: string | null;
  thickness: unknown;
  material: string | null;
  warehouseName: string | null;
  updatedAt: Date;
};

type SteelProfileRow = {
  profileType: string;
  spec: string;
  material: string | null;
  warehouseName: string | null;
  updatedAt: Date;
};

const CATALOG_BY_CODE = new Map(PRODUCT_CATALOG.map((item) => [item.code, item] as const));

function normText(value: unknown) {
  return String(value ?? "").trim();
}

function normNumberText(value: unknown) {
  const raw = normText(value);
  if (!raw) return "";
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  return Number.isInteger(n) ? String(n) : String(n).replace(/\.0+$/, "");
}

function normalizeSpecText(input: string | null | undefined) {
  return normText(input).replace(/[×xX]/g, "*").replace(/\s+/g, "");
}

function getCatalogByProduct(product: ProductFamilySource): ProductCatalogItem | null {
  const productType = normText(product.productType);
  if (productType && CATALOG_BY_CODE.has(productType)) return CATALOG_BY_CODE.get(productType)!;

  const name = normText(product.name);
  if (!name) return null;
  return (
    PRODUCT_CATALOG.find((item) => item.label === name) ||
    PRODUCT_CATALOG.find((item) => name.includes(item.label)) ||
    null
  );
}

function getFamilyKey(product: ProductFamilySource) {
  const catalog = getCatalogByProduct(product);
  if (catalog?.code) return catalog.code;
  return normText(product.productType) || normText(product.name) || `product-${product.id}`;
}

function toTime(value: unknown) {
  const time = new Date(value as string | number | Date).getTime();
  return Number.isFinite(time) ? time : 0;
}

function preferRepresentative(current: ProductFamilySource, next: ProductFamilySource) {
  const currentHasImage = !!(current.main_image_thumb || current.main_image);
  const nextHasImage = !!(next.main_image_thumb || next.main_image);
  if (currentHasImage !== nextHasImage) return nextHasImage ? next : current;

  const currentTime = Math.max(toTime(current.updatedAt), toTime(current.createdAt));
  const nextTime = Math.max(toTime(next.updatedAt), toTime(next.createdAt));
  if (currentTime !== nextTime) return nextTime > currentTime ? next : current;

  return Number(next.id) > Number(current.id) ? next : current;
}

function formatQuoteSpec(row: FlatQuoteRow, catalog: ProductCatalogItem | null) {
  const spec = normalizeSpecText(row.spec);
  const thickness = normNumberText(row.thickness);
  const strategy = catalog?.parseStrategy;

  if (!spec) return thickness;
  if (!thickness) return spec;

  if (strategy === "WT" || strategy === "MODEL_THICKNESS") {
    return `${spec}*${thickness}`;
  }

  return spec.includes("*") ? spec : `${spec}*${thickness}`;
}

function takeSummary(values: Iterable<string>, maxItems: number) {
  const list = Array.from(values).filter(Boolean);
  if (!list.length) return null;
  const head = list.slice(0, maxItems).join(" / ");
  return list.length > maxItems ? `${head} 等 ${list.length} 个` : head;
}

function buildCatalogFallbackSpecs(catalog: ProductCatalogItem | null) {
  if (!catalog) return [];

  if (Array.isArray(catalog.specList) && catalog.specList.length > 0) {
    return catalog.specList
      .slice(0, 4)
      .map((item) =>
        item.thickness
          ? `${normalizeSpecText(item.size)}*${normNumberText(item.thickness)}`
          : item.size
      )
      .filter(Boolean);
  }

  const widths = catalog.widthList || [];
  const thicknesses = catalog.thicknessList || [];
  if (!widths.length || !thicknesses.length) return [];

  const preferredThickness =
    catalog.anchorThickness && thicknesses.includes(catalog.anchorThickness)
      ? catalog.anchorThickness
      : thicknesses[0];

  return widths
    .slice(0, 4)
    .map((width) => `${normNumberText(width)}*${normNumberText(preferredThickness)}`)
    .filter(Boolean);
}

export async function buildProductFamilyCards(
  prisma: Pick<PrismaClient, "productpriceflat" | "pipeMatrix" | "specIndex" | "steelProfilePrice">,
  products: ProductFamilySource[],
  options: BuildProductFamilyCardsOptions = {}
): Promise<ProductFamilyCard[]> {
  const includeQuoteSummaries = options.includeQuoteSummaries !== false;
  const familyMap = new Map<string, ProductFamilySource>();
  const familyTypes = new Set<string>();

  for (const product of products) {
    const familyKey = getFamilyKey(product);
    const current = familyMap.get(familyKey);
    familyMap.set(familyKey, current ? preferRepresentative(current, product) : product);
    if (CATALOG_BY_CODE.has(familyKey)) familyTypes.add(familyKey);
  }

  const familyTypeList = Array.from(familyTypes);
  const [quoteRows, pipeRows, specIndexRows, steelProfileRows] =
    includeQuoteSummaries && familyTypeList.length > 0
      ? await Promise.all([
          prisma.productpriceflat.findMany({
            where: { productType: { in: familyTypeList } },
            orderBy: [{ updatedAt: "desc" }, { priceTax: "asc" }],
            take: 5000,
            select: {
              productType: true,
              spec: true,
              thickness: true,
              material: true,
              warehouseName: true,
              priceTax: true,
              updatedAt: true,
            },
          }),
          prisma.pipeMatrix.findMany({
            where: { productType: { in: familyTypeList } },
            orderBy: [{ updatedAt: "desc" }],
            take: 5000,
            select: {
              productType: true,
              specRaw: true,
              material: true,
              warehouseName: true,
              updatedAt: true,
            },
          }),
          prisma.specIndex.findMany({
            where: { productType: { in: familyTypeList } },
            orderBy: [{ updatedAt: "desc" }],
            take: 5000,
            select: {
              productType: true,
              spec: true,
              thickness: true,
              material: true,
              warehouseName: true,
              updatedAt: true,
            },
          }),
          prisma.steelProfilePrice.findMany({
            where: { profileType: { in: familyTypeList } },
            orderBy: [{ updatedAt: "desc" }],
            take: 5000,
            select: {
              profileType: true,
              spec: true,
              material: true,
              warehouseName: true,
              updatedAt: true,
            },
          }),
        ])
      : [[], [], [], []];

  const quoteMap = new Map<string, FlatQuoteRow[]>();
  for (const row of quoteRows) {
    const productType = normText(row.productType);
    if (!productType) continue;
    if (!quoteMap.has(productType)) quoteMap.set(productType, []);
    quoteMap.get(productType)!.push(row);
  }

  const pipeMap = new Map<string, PipeQuoteRow[]>();
  for (const row of pipeRows) {
    const productType = normText(row.productType);
    if (!productType) continue;
    if (!pipeMap.has(productType)) pipeMap.set(productType, []);
    pipeMap.get(productType)!.push(row);
  }

  const specIndexMap = new Map<string, SpecIndexRow[]>();
  for (const row of specIndexRows) {
    const productType = normText(row.productType);
    if (!productType) continue;
    if (!specIndexMap.has(productType)) specIndexMap.set(productType, []);
    specIndexMap.get(productType)!.push(row);
  }

  const steelProfileMap = new Map<string, SteelProfileRow[]>();
  for (const row of steelProfileRows) {
    const profileType = normText(row.profileType);
    if (!profileType) continue;
    if (!steelProfileMap.has(profileType)) steelProfileMap.set(profileType, []);
    steelProfileMap.get(profileType)!.push(row);
  }

  return Array.from(familyMap.entries()).map(([familyKey, product]) => {
    const catalog = CATALOG_BY_CODE.get(familyKey) || getCatalogByProduct(product);
    const rows = quoteMap.get(familyKey) || [];
    const pipeQuoteRows = pipeMap.get(familyKey) || [];
    const indexedRows = specIndexMap.get(familyKey) || [];
    const profileRows = steelProfileMap.get(familyKey) || [];
    const specSet = new Set<string>();
    const quoteRowSet = new Set<string>();
    const materials = new Set<string>();
    const warehouses = new Set<string>();

    for (const row of rows) {
      const spec = formatQuoteSpec(row, catalog);
      if (spec) specSet.add(spec);

      const material = normText(row.material).toUpperCase();
      if (material && material !== "UNDEFINED") materials.add(material);

      const warehouse = normText(row.warehouseName);
      if (warehouse) warehouses.add(warehouse);

      quoteRowSet.add(
        [familyKey, normalizeSpecText(row.spec), normNumberText(row.thickness), material, warehouse]
          .filter(Boolean)
          .join("|")
      );
    }

    for (const row of pipeQuoteRows) {
      const spec = normalizeSpecText(row.specRaw || "");
      if (spec) specSet.add(spec);

      const material = normText(row.material).toUpperCase();
      if (material && material !== "UNDEFINED") materials.add(material);

      const warehouse = normText(row.warehouseName);
      if (warehouse) warehouses.add(warehouse);

      quoteRowSet.add([familyKey, spec, material, warehouse].filter(Boolean).join("|"));
    }

    for (const row of indexedRows) {
      const spec = formatQuoteSpec(
        {
          productType: row.productType,
          spec: row.spec || "",
          thickness: row.thickness == null ? null : String(row.thickness),
          material: row.material,
          warehouseName: row.warehouseName,
          priceTax: 0,
          updatedAt: row.updatedAt,
        },
        catalog
      );
      if (spec) specSet.add(spec);

      const material = normText(row.material).toUpperCase();
      if (material && material !== "UNDEFINED") materials.add(material);

      const warehouse = normText(row.warehouseName);
      if (warehouse) warehouses.add(warehouse);

      quoteRowSet.add([familyKey, spec, material, warehouse].filter(Boolean).join("|"));
    }

    for (const row of profileRows) {
      const spec = normalizeSpecText(row.spec);
      if (spec) specSet.add(spec);

      const material = normText(row.material).toUpperCase();
      if (material && material !== "UNDEFINED") materials.add(material);

      const warehouse = normText(row.warehouseName);
      if (warehouse) warehouses.add(warehouse);

      quoteRowSet.add([familyKey, spec, material, warehouse].filter(Boolean).join("|"));
    }

    const fallbackSpec = normalizeSpecText(product.spec || "");
    const commonSpecs = Array.from(specSet).slice(0, 4);
    if (commonSpecs.length === 0 && fallbackSpec) commonSpecs.push(fallbackSpec);
    if (commonSpecs.length === 0)
      commonSpecs.push(...buildCatalogFallbackSpecs(catalog).slice(0, 4));

    const fallbackMaterials = catalog?.materialList || [];
    const materialSummary =
      takeSummary(materials, 3) ||
      (fallbackMaterials.length ? fallbackMaterials.slice(0, 3).join(" / ") : null);

    return {
      ...product,
      familyKey,
      name: catalog?.label || product.name,
      category: catalog?.category || product.category || null,
      productType: catalog?.code || product.productType || null,
      commonSpecs,
      quoteSpecCount: quoteRowSet.size,
      materialSummary,
      warehouseSummary: takeSummary(warehouses, 3),
      warehouseCount: warehouses.size,
    };
  });
}
