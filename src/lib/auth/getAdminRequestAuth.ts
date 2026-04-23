import { cookies } from "next/headers";
import { isAdminCookieAuthorized } from "@/lib/auth/adminAuth";

export async function isAdminRequestAuthorized() {
  const cookieStore = await cookies();
  const adminToken = cookieStore.get("gxt_admin")?.value || null;
  return isAdminCookieAuthorized(adminToken);
}
