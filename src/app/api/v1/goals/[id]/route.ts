import { z } from "zod";
import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { deleteGoal, updateGoal } from "@/modules/race-goals/service";

const patchSchema = z.object({
  type: z.enum(["1k", "5k", "10k", "half_marathon", "marathon", "custom"]).optional(),
  title: z.string().min(1).optional(),
  status: z
    .enum(["active", "paused", "completed", "cancelled"])
    .optional(),
  targetDistanceMeters: z.number().positive().nullable().optional(),
  targetTimeSeconds: z.number().positive().nullable().optional(),
  targetDate: z.string().nullable().optional(),
  notes: z.string().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;
  const json = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Invalid goal payload.");
  }
  const updated = await updateGoal(id, parsed.data);
  if (!updated) return fail("NOT_FOUND", "Goal not found.", 404);
  return ok(updated);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await context.params;
  const deleted = await deleteGoal(id);
  if (!deleted) return fail("NOT_FOUND", "Goal not found.", 404);
  return ok({ deleted: true, id });
}
