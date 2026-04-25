// src/types/pipeline-flow.ts

export type PipelineStageKey =
  | "contract"
  | "hold"
  | "inventory"
  | "loading"
  | "delivery"
  | "settlement"
  | "payment"
  | "salesInvoice"
  | "purchase"
  | "payable"
  | "purchasePayment"
  | "invoice"
  | "profit";

export type PipelineDocumentType = Exclude<PipelineStageKey, "salesInvoice" | "invoice">;

export type PipelineBranchKey = "main" | "sales" | "purchase";

export type PipelineNodeState =
  | "completed"
  | "current"
  | "upcoming"
  | "skipped"
  | "optional"
  | "warning";

export type PipelineNextActionKey = "hold" | "inventory" | "purchase" | "loading" | "delivery";
export type PipelinePreviewTarget = PipelineNextActionKey | "purchasePayment";

export type PipelineNode = {
  key: PipelineStageKey;
  label: string;
  state: PipelineNodeState;
  metaText?: string | null;
  href: string | null;
  entityId: number | null;
  isClickable: boolean;
  isInActualPath: boolean;
  hint: string | null;
};

export type PipelineBranch = {
  key: PipelineBranchKey;
  label: string;
  nodes: PipelineNode[];
};

export type PipelineNextAction = {
  key: PipelineNextActionKey;
  label: string;
  href: string;
};

export type PipelineFlow = {
  contractId: number | null;
  currentStageKey: PipelineStageKey;
  currentStageLabel: string;
  actualPathKeys: PipelineStageKey[];
  summaryPathKeys: PipelineStageKey[];
  summaryText: string;
  nodes: PipelineNode[];
  mainNodes: PipelineNode[];
  salesBranchNodes: PipelineNode[];
  purchaseBranchNodes: PipelineNode[];
  profitNode: PipelineNode | null;
  branches: PipelineBranch[];
  nextActions: PipelineNextAction[];
  isPaymentSettled: boolean;
  paymentProgress: number | null;
  paymentProgressText: string | null;
  paymentStatusLabel: string | null;
  contractCloseStatusLabel: string | null;
  mobileSummary?: {
    contractNo: string | null;
    contractAmountText: string | null;
    purchaseSupplierName: string | null;
    purchaseQuantityText: string | null;
    purchaseAmountText: string | null;
  } | null;
};
