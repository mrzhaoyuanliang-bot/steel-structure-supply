import PipelineBoard from "@/components/admin/pipeline/PipelineBoard";
import type { SummaryStat } from "@/components/admin/pipeline/PipelineBoard";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { getPipelineBoardData } from "@/lib/pipeline-flow";

export default async function AdminPipelinePage() {
  const user = await getUserFromRequest();
  const emptyTopStats: SummaryStat[] = [
    { label: "应收总额", value: "¥ 0.00", tone: "neutral" },
    { label: "已回款金额", value: "¥ 0.00", tone: "emerald" },
    { label: "未回款金额", value: "¥ 0.00", tone: "danger" },
    { label: "逾期金额", value: "¥ 0.00", tone: "warning" },
  ];
  const data = user?.id
    ? await getPipelineBoardData(user.id)
    : {
        topStats: emptyTopStats,
        statusOptions: [{ label: "全部状态", value: "all" }],
        inProgressOrders: [],
        completedOrders: [],
        waitingReceivableOrders: [],
        contractList: [],
        authorizedAccountCount: 0,
      };

  return (
    <PipelineBoard
      topStats={data.topStats as SummaryStat[]}
      statusOptions={data.statusOptions}
      inProgressOrders={data.inProgressOrders}
      completedOrders={data.completedOrders}
      waitingReceivableOrders={data.waitingReceivableOrders}
      contractList={data.contractList}
      authorizedAccountCount={data.authorizedAccountCount}
    />
  );
}
