import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminRefineShell } from "@/features/admin/components/AdminRefineShell";
import { getServerAdminSession } from "@/lib/server/admin-session";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const result = await getServerAdminSession();

  if (result.status === "unauthenticated") {
    redirect("/admin/login");
  }
  if (result.status === "forbidden") {
    redirect("/admin/login?reason=forbidden");
  }
  if (result.status === "unavailable") {
    redirect("/admin/login?reason=unavailable");
  }

  return <AdminRefineShell session={result.data}>{children}</AdminRefineShell>;
}
