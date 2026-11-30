import { requireApiSession } from "@/lib/auth/guard";
import { ok } from "@/lib/utils/api-response";
import { aiFail } from "@/modules/ai/http";
import { listWeeklyReviews } from "@/modules/ai/weekly-review";

export async function GET(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get("limit") ?? "20");
    const reports = await listWeeklyReviews(Number.isFinite(limit) ? limit : 20);
    return ok({ reports, latest: reports[0] ?? null });
  } catch (err) {
    return aiFail(err);
  }
}
