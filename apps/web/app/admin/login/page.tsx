import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/features/admin/components/AdminLoginForm";
import { getServerAdminSession } from "@/lib/server/admin-session";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const [sessionResult, params] = await Promise.all([getServerAdminSession(), searchParams]);

  if (sessionResult.status === "authenticated") {
    redirect("/admin");
  }

  return <AdminLoginForm reason={params.reason} />;
}
