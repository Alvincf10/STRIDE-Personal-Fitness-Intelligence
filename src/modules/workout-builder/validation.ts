import type { WorkoutStep, WorkoutValidationIssue } from "./types";

function validateStep(
  step: WorkoutStep,
  path: string,
  issues: WorkoutValidationIssue[]
) {
  if (step.type === "repeat") {
    if (
      typeof step.repeatCount !== "number" ||
      !Number.isInteger(step.repeatCount) ||
      step.repeatCount < 1 ||
      step.repeatCount > 30
    ) {
      issues.push({
        code: "invalid_repeat_count",
        message: "Repeat count must be an integer between 1 and 30.",
        path,
      });
    }
    if (!step.steps?.length) {
      issues.push({
        code: "empty_repeat_block",
        message: "Repeat block must contain at least one step.",
        path,
      });
    } else {
      step.steps.forEach((child, i) =>
        validateStep(child, `${path}.steps[${i}]`, issues)
      );
    }
    return;
  }

  if (step.durationType !== "open") {
    if (
      typeof step.durationValue !== "number" ||
      !Number.isFinite(step.durationValue) ||
      step.durationValue <= 0
    ) {
      issues.push({
        code: "invalid_duration",
        message: "Duration must be a positive number.",
        path,
      });
    }
  }

  if (step.target) {
    const { min, max, type } = step.target;
    if (
      (type === "pace" || type === "hr_range") &&
      min != null &&
      max != null &&
      min > max
    ) {
      issues.push({
        code: "inverted_target_range",
        message: "Target min cannot exceed max.",
        path: `${path}.target`,
      });
    }
    if (type === "hr_zone" && (step.target.zone == null || step.target.zone < 1)) {
      issues.push({
        code: "invalid_hr_zone",
        message: "HR zone target requires a valid zone number.",
        path: `${path}.target`,
      });
    }
  }
}

function countExecutionSteps(steps: WorkoutStep[]): number {
  let count = 0;
  for (const step of steps) {
    if (step.type === "repeat") {
      count += (step.repeatCount ?? 1) * countExecutionSteps(step.steps ?? []);
    } else if (step.type !== "rest" || step.durationValue) {
      count += 1;
    }
  }
  return count;
}

export function validateWorkoutSteps(
  steps: WorkoutStep[]
): WorkoutValidationIssue[] {
  const issues: WorkoutValidationIssue[] = [];
  if (!steps.length) {
    issues.push({
      code: "no_steps",
      message: "Workout must have at least one step.",
    });
    return issues;
  }

  steps.forEach((step, i) => validateStep(step, `steps[${i}]`, issues));

  if (countExecutionSteps(steps) < 1) {
    issues.push({
      code: "no_execution_steps",
      message: "Workout must have at least one execution step.",
    });
  }

  return issues;
}

export function estimateWorkoutTotals(steps: WorkoutStep[]): {
  plannedDistanceMeters: number | null;
  plannedDurationSeconds: number | null;
} {
  let distance = 0;
  let duration = 0;
  let hasDistance = false;
  let hasDuration = false;

  const walk = (list: WorkoutStep[], multiplier = 1) => {
    for (const step of list) {
      if (step.type === "repeat") {
        walk(step.steps ?? [], multiplier * (step.repeatCount ?? 1));
        continue;
      }
      if (step.durationType === "distance" && step.durationValue != null) {
        distance += step.durationValue * multiplier;
        hasDistance = true;
      }
      if (step.durationType === "time" && step.durationValue != null) {
        duration += step.durationValue * multiplier;
        hasDuration = true;
      }
    }
  };

  walk(steps);
  return {
    plannedDistanceMeters: hasDistance ? Math.round(distance) : null,
    plannedDurationSeconds: hasDuration ? Math.round(duration) : null,
  };
}
