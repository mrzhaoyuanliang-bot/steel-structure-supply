import PipelineBoard from "@/components/admin/pipeline/PipelineBoard";
import type { SummaryStat } from "@/components/admin/pipeline/PipelineBoard";
import { isAdminRequestAuthorized } from "@/lib/auth/getAdminRequestAuth";
import { getPipelineBoardData } from "@/lib/pipeline-flow";
import { redirect } from "next/navigation";

export default async function AdminPipelinePage() {
  const isAdminAuthorized = await isAdminRequestAuthorized();
  if (!isAdminAuthorized) {
    redirect("/admin/login");
  }

  const emptyTopStats: SummaryStat[] = [
    { label: "应收总额", value: "¥ 0.00", tone: "neutral" },
    { label: "实收款金额", value: "¥ 0.00", tone: "emerald" },
    { label: "抹零核销", value: "¥ 0.00", tone: "warning" },
    { label: "未收款金额", value: "¥ 0.00", tone: "danger" },
    { label: "逾期金额", value: "¥ 0.00", tone: "warning" },
  ];
  const emptyAllContractStats: SummaryStat[] = [
    { label: "总利润", value: "¥ 0.00", tone: "neutral" },
    { label: "应开发票", value: "¥ 0.00", tone: "neutral" },
    { label: "已开发票", value: "¥ 0.00", tone: "emerald" },
    { label: "未开发票", value: "¥ 0.00", tone: "warning" },
    { label: "应收发票", value: "¥ 0.00", tone: "neutral" },
    { label: "已收发票", value: "¥ 0.00", tone: "emerald" },
    { label: "未收发票", value: "¥ 0.00", tone: "warning" },
  ];
  const data = await getPipelineBoardData(0).catch(() => ({
    topStats: emptyTopStats,
    allContractStats: emptyAllContractStats,
    statusOptions: [{ label: "全部状态", value: "all" }],
    inProgressOrders: [],
    completedOrders: [],
    waitingReceivableOrders: [],
    contractList: [],
    authorizedAccountCount: 0,
  }));

  return (
    <PipelineBoard
      topStats={data.topStats as SummaryStat[]}
      allContractStats={(data.allContractStats || emptyAllContractStats) as SummaryStat[]}
      statusOptions={data.statusOptions}
      inProgressOrders={data.inProgressOrders}
      completedOrders={data.completedOrders}
      waitingReceivableOrders={data.waitingReceivableOrders}
      contractList={data.contractList}
      authorizedAccountCount={data.authorizedAccountCount}
    />
  );
}
