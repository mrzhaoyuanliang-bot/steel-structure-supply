// src/components/pipeline/DocumentFlowSection.tsx
"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import FlowProgress from "@/components/pipeline/FlowProgress";
import type {
  PipelineDocumentType,
  PipelineFlow,
  PipelinePreviewTarget,
} from "@/types/pipeline-flow";

type DocumentFlowSectionProps = {
  docType: PipelineDocumentType;
  docId: number | null | undefined;
  previewTarget?: PipelinePreviewTarget | null;
  refreshKey?: string | number | null;
  className?: string;
};

export default function DocumentFlowSection({
  docType,
  docId,
  previewTarget = null,
  refreshKey = null,
  className,
}: DocumentFlowSectionProps) {
  const [flow, setFlow] = useState<PipelineFlow | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!docId) {
      setFlow(null);
      return;
    }

    let alive = true;
    const run = async () => {
      try {
        setLoading(true);
        const query = new URLSearchParams({
          docType,
          docId: String(docId),
        });
        if (previewTarget) {
          query.set("previewTarget", previewTarget);
        }

        const res = await fetch(`/api/pipeline-flow?${query.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.flow) {
          throw new Error(json?.msg || "流程链路加载失败");
        }

        if (alive) setFlow(json.flow as PipelineFlow);
      } catch (error) {
        if (alive) {
          setFlow(null);
          toast.error(error instanceof Error ? error.message : "流程链路加载失败");
        }
      } finally {
        if (alive) setLoading(false);
      }
    };

    void run();
    return () => {
      alive = false;
    };
  }, [docId, docType, previewTarget, refreshKey]);

  if (!docId) return null;

  if (loading && !flow) {
    return (
      <div
        className={[
          "flex items-center justify-center gap-3 rounded-[28px] border border-gray-200 bg-white py-8 text-sm text-gray-500 shadow-sm",
          className || "",
        ].join(" ")}
      >
        <Loader2 className="h-4 w-4 animate-spin" />
        正在加载流程链路...
      </div>
    );
  }

  if (!flow) return null;

  return <FlowProgress flow={flow} className={className} />;
}
