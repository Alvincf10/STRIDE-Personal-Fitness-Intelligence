import { requireApiSession } from "@/lib/auth/guard";
import { ok } from "@/lib/utils/api-response";
import { listReconciliations } from "@/modules/workout-reconciliation";

export async function GET(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const rows = await listReconciliations({
    status: searchParams.get("status") ?? undefined,
    sessionDate: searchParams.get("date") ?? undefined,
    limit: Number(searchParams.get("limit") ?? "50") || 50,
  });
  return ok(rows);
}
