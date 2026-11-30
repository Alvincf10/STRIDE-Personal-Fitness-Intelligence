import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { decidePlanProposal } from "@/modules/ai/adaptive";
import { aiFail } from "@/modules/ai/http";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;
  try {
    const proposal = await decidePlanProposal(id, "approved");
    if (!proposal) return fail("NOT_FOUND", "Proposal not found.", 404);
    return ok(proposal);
  } catch (err) {
    return aiFail(err);
  }
}
