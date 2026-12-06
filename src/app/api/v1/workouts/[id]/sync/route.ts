import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { connectMongo } from "@/lib/database/mongoose";
import { TrainingWorkout } from "@/models/TrainingWorkout";

type Params = { params: Promise<{ id: string }> };

/**
 * Garmin Personal API write is blocked (Phase 0 audit).
 * Endpoint exists so UI can call Sync without pretending success.
 */
export async function POST(_request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;

  await connectMongo();
  const workout = await TrainingWorkout.findByIdAndUpdate(
    id,
    {
      $set: {
        "sync.status": "failed",
        "sync.provider": "garmin_personal",
        "sync.errorCode": "GARMIN_WRITE_UNSUPPORTED",
        "sync.syncedAt": null,
      },
    },
    { new: true }
  ).lean();

  if (!workout) return fail("NOT_FOUND", "Workout not found.", 404);

  return ok({
    sync: workout.sync,
    blocked: true,
    message:
      "Garmin Personal API does not support workout write. Use FIT export / manual import when available. Official Training API is deferred.",
  });
}

export async function GET(_request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;
  await connectMongo();
  const workout = await TrainingWorkout.findById(id).lean();
  if (!workout) return fail("NOT_FOUND", "Workout not found.", 404);
  return ok({
    sync: workout.sync,
    blocked: true,
    capability: "GARMIN_WRITE_UNSUPPORTED",
  });
}
