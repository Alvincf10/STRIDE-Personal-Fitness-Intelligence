import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import {
  getTrainingWorkout,
  updateTrainingWorkout,
  type WorkoutStep,
} from "@/modules/workout-builder";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;
  const doc = await getTrainingWorkout(id);
  if (!doc) return fail("NOT_FOUND", "Workout not found.", 404);
  return ok(doc);
}

export async function PATCH(request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;

  let body: { name?: string; steps?: WorkoutStep[] };
  try {
    body = await request.json();
  } catch {
    return fail("INVALID_JSON", "Request body must be JSON.", 400);
  }

  try {
    const updated = await updateTrainingWorkout(id, body);
    if (!updated) return fail("NOT_FOUND", "Workout not found.", 404);
    return ok(updated);
  } catch (e) {
    return fail(
      "WORKOUT_UPDATE_FAILED",
      e instanceof Error ? e.message : "Could not update workout.",
      400
    );
  }
}
