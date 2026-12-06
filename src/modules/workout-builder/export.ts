import type { WorkoutStep } from "./types";

/**
 * Portable structured workout payload for manual import / future FIT adapter.
 * Not a Garmin Personal API write — export only.
 */
export type ExportedWorkout = {
  format: "stride.workout.v1";
  exportedAt: string;
  workout: {
    id: string;
    name: string;
    type: string;
    sessionDate: string | null;
    plannedDistanceMeters: number | null;
    plannedDurationSeconds: number | null;
    steps: WorkoutStep[];
    prescription: unknown;
    sync: unknown;
  };
  delivery: {
    garminPersonalWrite: "blocked";
    recommended: "manual_garmin_connect_or_fit_import";
    notes: string[];
  };
};

export function serializeWorkoutExport(doc: {
  _id: unknown;
  name: string;
  type: string;
  sessionDate?: string | null;
  plannedDistanceMeters?: number | null;
  plannedDurationSeconds?: number | null;
  steps?: WorkoutStep[];
  prescription?: unknown;
  sync?: unknown;
}): ExportedWorkout {
  return {
    format: "stride.workout.v1",
    exportedAt: new Date().toISOString(),
    workout: {
      id: String(doc._id),
      name: doc.name,
      type: doc.type,
      sessionDate: doc.sessionDate ?? null,
      plannedDistanceMeters: doc.plannedDistanceMeters ?? null,
      plannedDurationSeconds: doc.plannedDurationSeconds ?? null,
      steps: (doc.steps ?? []) as WorkoutStep[],
      prescription: doc.prescription ?? null,
      sync: doc.sync ?? null,
    },
    delivery: {
      garminPersonalWrite: "blocked",
      recommended: "manual_garmin_connect_or_fit_import",
      notes: [
        "Garmin Personal API does not expose workout write.",
        "Import this structure manually into Garmin Connect, or use a future FIT export adapter.",
        "Forerunner 165 will execute structured workouts once they exist in Connect and sync to the device.",
      ],
    },
  };
}
