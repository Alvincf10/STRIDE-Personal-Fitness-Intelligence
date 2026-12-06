import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import {
  createTrainingWorkout,
  listTrainingWorkouts,
  previewStructuredWorkout,
} from "@/modules/workout-builder";

export async function GET(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const preview = searchParams.get("preview");
  const type = searchParams.get("type");

  if (preview === "1" || preview === "true") {
    if (!type) {
      return fail("MISSING_TYPE", "type is required for preview.", 400);
    }
    try {
      const draft = await previewStructuredWorkout({
        workoutType: type,
        sessionDate: searchParams.get("date") ?? undefined,
        applyDecisionGate: searchParams.get("gate") !== "0",
      });
      return ok(draft);
    } catch (e) {
      return fail(
        "PREVIEW_FAILED",
        e instanceof Error ? e.message : "Preview failed.",
        400
      );
    }
  }

  const rows = await listTrainingWorkouts({
    fitnessGoalId: searchParams.get("goalId") ?? undefined,
    sessionDate: searchParams.get("date") ?? undefined,
  });
  return ok(rows);
}

export async function POST(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;

  let body: {
    type?: string;
    fitnessGoalId?: string;
    sessionDate?: string;
    name?: string;
    applyDecisionGate?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return fail("INVALID_JSON", "Request body must be JSON.", 400);
  }

  if (!body.type) {
    return fail("MISSING_TYPE", "type is required.", 400);
  }

  try {
    const created = await createTrainingWorkout({
      workoutType: body.type,
      fitnessGoalId: body.fitnessGoalId,
      sessionDate: body.sessionDate,
      name: body.name,
      applyDecisionGate: body.applyDecisionGate,
    });
    return ok(created, { status: 201 });
  } catch (e) {
    const issues = (e as { issues?: unknown }).issues;
    return fail(
      "WORKOUT_CREATE_FAILED",
      e instanceof Error ? e.message : "Could not create workout.",
      400,
      issues ? { headers: { "x-validation-issues": "1" } } : undefined
    );
  }
}
