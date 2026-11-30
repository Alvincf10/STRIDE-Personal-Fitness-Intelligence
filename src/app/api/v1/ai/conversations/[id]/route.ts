import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { deleteConversation, getConversation } from "@/modules/ai/chat";
import { aiFail } from "@/modules/ai/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;
  try {
    const result = await getConversation(id);
    if (!result) return fail("NOT_FOUND", "Conversation not found.", 404);
    return ok(result);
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
    const deleted = await deleteConversation(id);
    if (!deleted) return fail("NOT_FOUND", "Conversation not found.", 404);
    return ok({ deleted: true, id });
  } catch (err) {
    return aiFail(err);
  }
}
