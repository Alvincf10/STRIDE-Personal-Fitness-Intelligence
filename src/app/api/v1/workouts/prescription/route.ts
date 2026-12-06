import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import {
  getWorkoutPrescription,
  getWorkoutPrescriptionForDecision,
  parseWorkoutType,
  PRESCRIPTION_WORKOUT_TYPES,
} from "@/modules/workout-prescription";

export async function GET(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const typeParam = searchParams.get("type");
  const daysRaw = Number(searchParams.get("days") ?? "56");
  const days = Number.isFinite(daysRaw) ? daysRaw : 56;

  if (!typeParam || typeParam === "today" || typeParam === "decision") {
    return ok(await getWorkoutPrescriptionForDecision({ days }));
  }

  const workoutType = parseWorkoutType(typeParam);
  if (!workoutType) {
    return fail(
      "INVALID_WORKOUT_TYPE",
      `type must be one of: ${PRESCRIPTION_WORKOUT_TYPES.join(", ")}, or today`,
      400
    );
  }

  return ok(
    await getWorkoutPrescription({
      workoutType,
      days,
      applyDecisionGate: searchParams.get("gate") !== "0",
    })
  );
}
