/** Map Training Decision recommendation → workout-builder / prescription type. */
export function recommendationToWorkoutType(
  recommendation: string | undefined | null
): string | null {
  switch (recommendation) {
    case "EASY_RUN":
      return "easy";
    case "LONG_RUN":
      return "long_run";
    case "TEMPO":
      return "tempo";
    case "INTERVAL":
      return "interval";
    case "RECOVERY":
      return "recovery";
    default:
      return null;
  }
}

export function primaryDecisionReason(
  reasons: Array<{ code: string; message: string; severity: string }> | undefined
) {
  if (!reasons?.length) return null;
  return (
    reasons.find((r) => r.severity === "BLOCKING") ??
    reasons.find((r) => r.severity === "WARNING") ??
    reasons[0]
  );
}

export function formatDurationRange(
  range: { min: number; max: number } | undefined | null,
  unavailable: string
): string {
  if (!range) return unavailable;
  if (range.min === range.max) return `${range.min} min`;
  return `${range.min}–${range.max} min`;
}

export function formatDistanceRangeKm(
  range: { min: number; max: number } | undefined | null,
  unavailable: string
): string {
  if (!range) return unavailable;
  if (range.min === range.max) return `${range.min.toFixed(1)} km`;
  return `${range.min.toFixed(1)}–${range.max.toFixed(1)} km`;
}

export function formatPaceRange(
  minSecPerKm: number | null,
  maxSecPerKm: number | null,
  unavailable: string
): string {
  if (minSecPerKm == null || maxSecPerKm == null) return unavailable;
  const fmt = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };
  return `${fmt(minSecPerKm)}–${fmt(maxSecPerKm)} /km`;
}

export function formatHrRange(
  minBpm: number | null,
  maxBpm: number | null,
  unavailable: string,
  bpmLabel: string
): string {
  if (minBpm == null || maxBpm == null) return unavailable;
  return `${Math.round(minBpm)}–${Math.round(maxBpm)} ${bpmLabel}`;
}

export function summarizeStep(
  steps: Array<{
    type: string;
    name?: string;
    durationSeconds?: number | null;
    distanceMeters?: number | null;
  }> | undefined,
  type: "warmup" | "cooldown" | "main",
  unavailable: string
): string {
  if (!steps?.length) return unavailable;
  let step;
  if (type === "warmup") step = steps.find((s) => s.type === "warmup");
  else if (type === "cooldown") step = steps.find((s) => s.type === "cooldown");
  else {
    step =
      steps.find((s) => s.type === "run" || s.type === "interval") ??
      steps.find((s) => s.type !== "warmup" && s.type !== "cooldown");
  }
  if (!step) return unavailable;
  const parts: string[] = [];
  if (step.name) parts.push(step.name);
  if (step.durationSeconds != null && Number.isFinite(step.durationSeconds)) {
    const m = Math.round(step.durationSeconds / 60);
    parts.push(`${m} min`);
  } else if (
    step.distanceMeters != null &&
    Number.isFinite(step.distanceMeters)
  ) {
    parts.push(`${(step.distanceMeters / 1000).toFixed(1)} km`);
  }
  return parts.length ? parts.join(" · ") : unavailable;
}
