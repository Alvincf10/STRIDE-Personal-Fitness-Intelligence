import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import {
  getTrainingWorkout,
  serializeWorkoutExport,
} from "@/modules/workout-builder";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;
  const doc = await getTrainingWorkout(id);
  if (!doc) return fail("NOT_FOUND", "Workout not found.", 404);
  return ok(serializeWorkoutExport(doc as never));
}
