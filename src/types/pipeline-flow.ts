export type PipelineStageKey =
  | "contract"
  | "hold"
  | "inventory"
  | "purchase"
  | "loading"
  | "delivery"
  | "settlement"
  | "payment";

export type PipelineDocumentType = PipelineStageKey;

export type PipelineNodeState =
  | "completed"
  | "current"
  | "upcoming"
  | "skipped"
  | "optional"
  | "warning";

export type PipelineNextActionKey = "hold" | "inventory" | "purchase" | "loading" | "delivery";

export type PipelineNode = {
  key: PipelineStageKey;
  label: string;
  state: PipelineNodeState;
  href: string | null;
  entityId: number | null;
  isClickable: boolean;
  isInActualPath: boolean;
  hint: string | null;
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
  nextActions: PipelineNextAction[];
  isPaymentSettled: boolean;
  paymentProgress: number | null;
  paymentProgressText: string | null;
  paymentStatusLabel: string | null;
  paymentCompletionTag: string | null;
};
