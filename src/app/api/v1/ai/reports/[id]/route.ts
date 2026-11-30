import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { aiFail } from "@/modules/ai/http";
import { deleteWeeklyReview, getWeeklyReview } from "@/modules/ai/weekly-review";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;
  try {
    const report = await getWeeklyReview(id);
    if (!report) return fail("NOT_FOUND", "Report not found.", 404);
    return ok(report);
  } catch (err) {
    return aiFail(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;
  try {
    const deleted = await deleteWeeklyReview(id);
    if (!deleted) return fail("NOT_FOUND", "Report not found.", 404);
    return ok({ deleted: true, id });
  } catch (err) {
    return aiFail(err);
  }
}
