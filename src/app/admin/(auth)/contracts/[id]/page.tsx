import { notFound, redirect } from "next/navigation";
import AdminContractDetailView from "@/components/admin/contracts/AdminContractDetailView";
import { isAdminRequestAuthorized } from "@/lib/auth/getAdminRequestAuth";
import { getContractDetailByIdForAdmin } from "@/lib/contracts";

type AdminContractDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function AdminContractDetailPage({ params }: AdminContractDetailPageProps) {
  const isAdminAuthorized = await isAdminRequestAuthorized();
  if (!isAdminAuthorized) {
    redirect("/admin/login");
  }

  const { id: rawId } = await params;
  const contractId = Number(rawId);
  if (!Number.isInteger(contractId) || contractId <= 0) {
    notFound();
  }

  const order = await getContractDetailByIdForAdmin(contractId);
  if (!order) {
    notFound();
  }

  return <AdminContractDetailView order={order} />;
}
