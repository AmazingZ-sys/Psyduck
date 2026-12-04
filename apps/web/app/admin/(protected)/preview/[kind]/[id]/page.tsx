import { PreviewModule } from "@/features/admin/modules/PreviewModule";

export default async function AdminPreviewPage({
  params,
}: {
  params: Promise<{ kind: string; id: string }>;
}) {
  const { kind, id } = await params;
  return <PreviewModule kind={kind} id={id} />;
}
