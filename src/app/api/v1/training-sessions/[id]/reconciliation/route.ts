import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { connectMongo } from "@/lib/database/mongoose";
import { TrainingWorkout } from "@/models/TrainingWorkout";
import {
  getReconciliationForSession,
  reconcileSessions,
} from "@/modules/workout-reconciliation";

type Params = { params: Promise<{ id: string }> };

/** `id` is a TrainingWorkout id. */
export async function GET(_request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;
  await connectMongo();
  const workout = await TrainingWorkout.findById(id).lean();
  if (!workout?.sessionDate) {
    return fail("NOT_FOUND", "Training session/workout not found.", 404);
  }
  const rows = await getReconciliationForSession({
    sessionDate: workout.sessionDate,
    plannedType: workout.type,
    fitnessGoalId: workout.fitnessGoalId
      ? String(workout.fitnessGoalId)
      : undefined,
  });
  return ok(rows);
}

export async function POST(_request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;
  await connectMongo();
  const workout = await TrainingWorkout.findById(id).lean();
  if (!workout?.sessionDate) {
    return fail("NOT_FOUND", "Training session/workout not found.", 404);
  }
  const result = await reconcileSessions({
    fromDate: workout.sessionDate,
    toDate: workout.sessionDate,
    source: "auto",
  });
  return ok(result);
}
