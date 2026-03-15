// src/lib/budget/types.ts

export type BudgetPricingUnit = "吨" | "米" | "支";

export type BudgetFormulaKind =
  | "strip"
  | "square_tube"
  | "round_pipe"
  | "round_bar"
  | "cz_purlin"
  | "section_lookup"
  | "flat_bar";

export type BudgetSpecMode = "dimensions" | "model" | "hybrid";

export type BudgetInputKey =
  | "thickness"
  | "width"
  | "sideA"
  | "sideB"
  | "diameter"
  | "length"
  | "stripWidth";

export type BudgetInputConfig = {
  key: BudgetInputKey;
  label: string;
  placeholder: string;
  unit: string;
  options?: string[];
};

export type BudgetProductConfig = {
  key: string;
  name: string;
  priceProductType: string | null;
  formulaKind: BudgetFormulaKind;
  specMode: BudgetSpecMode;
  inputs: BudgetInputConfig[];
  defaultUnit: BudgetPricingUnit;
  supportedUnits: BudgetPricingUnit[];
  standardNo: string;
  materialOptions: string[];
  commonUnitText: string;
  formulaText: string;
  description: string;
  canPriceMatch: boolean;
  modelOptions?: string[];
  modelStripWidthMap?: Record<string, string>;
  sectionKind?: "angle" | "channel" | "h" | "i";
  defaultValues?: Partial<Record<BudgetInputKey, string>>;
};

export type BudgetRowDraft = {
  id: string;
  productKey: string;
  model: string;
  material: string;
  standardNo: string;
  pricingUnit: BudgetPricingUnit;
  quantity: string;
  unitPrice: string;
  unitPriceMode: "auto" | "manual";
  unitPriceHint: string;
  tonPriceReference: number | null;
  remark: string;
  values: Partial<Record<BudgetInputKey, string>>;
  sectionWeightKgPerM: number | null;
};

export type BudgetLineCalculation = {
  specText: string;
  formulaLabel: string;
  kgPerM: number | null;
  kgPerPiece: number | null;
  totalWeightKg: number;
  totalWeightTon: number;
  amount: number;
  averageTonPrice: number | null;
  hasEnoughParams: boolean;
};

export type BudgetSummaryData = {
  totalRows: number;
  totalWeightKg: number;
  totalWeightTon: number;
  totalAmount: number;
  totalAmountNoTax: number;
  averageTonPrice: number | null;
};

export type BudgetPriceLookupParams = {
  productType: string;
  spec: string;
  thickness?: string;
  material?: string;
};

export type BudgetPriceLookupResult =
  | {
      ok: true;
      pricePerTon: number;
      source: "api" | "mock";
      hint: string;
      updatedAt?: string | null;
    }
  | {
      ok: false;
      source: "api" | "mock";
      hint: string;
    };

export type BudgetSectionLookupResult =
  | {
      ok: true;
      kgPerM: number;
      source: "api" | "mock";
      hint: string;
    }
  | {
      ok: false;
      source: "api" | "mock";
      hint: string;
    };

export type BudgetPublishedSpecMeta = {
  spec: string;
  thicknesses: string[];
  width?: string | null;
  sideA?: string | null;
  sideB?: string | null;
  diameter?: string | null;
  stripWidth?: string | null;
};

export type BudgetPublishedOptionPayload = {
  specOptions: string[];
  thicknessOptions: string[];
  thicknessBySpec: Record<string, string[]>;
  materialOptions: string[];
  specMetaBySpec: Record<string, BudgetPublishedSpecMeta>;
};
