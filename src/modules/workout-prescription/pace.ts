import { PACE_BAND_POLICY } from "./policy";
import type {
  EligiblePaceSample,
  PaceEvidenceBundle,
  PacePrescription,
  PrescriptionWorkoutType,
} from "./types";

const MIN_DISTANCE_METERS = 3000;
const MIN_SAMPLES_EASY = 3;
const MIN_SAMPLES_QUALITY = 2;

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Drop extreme outliers that would skew a single-run prescription. */
export function trimOutliers(values: number[]): number[] {
  if (values.length < 5) return [...values];
  const sorted = [...values].sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.1)];
  const hi = sorted[Math.ceil(sorted.length * 0.9) - 1];
  return values.filter((v) => v >= lo && v <= hi);
}

export function isEligiblePaceSample(input: {
  activityType?: string;
  distanceMeters?: number | null;
  paceSecPerKm?: number | null;
}): boolean {
  if (input.activityType && input.activityType !== "running") return false;
  if (
    typeof input.distanceMeters !== "number" ||
    input.distanceMeters < MIN_DISTANCE_METERS
  ) {
    return false;
  }
  if (
    typeof input.paceSecPerKm !== "number" ||
    !Number.isFinite(input.paceSecPerKm) ||
    input.paceSecPerKm <= 0
  ) {
    return false;
  }
  // Sanity: reject absurd paces (<2:00/km or >15:00/km)
  if (input.paceSecPerKm < 120 || input.paceSecPerKm > 900) return false;
  return true;
}

/**
 * Build easy / quality anchors from eligible samples.
 * Easy = slower half median (or Z2-tagged if provided separately).
 * Quality = faster quartile median when enough samples exist.
 */
export function buildPaceAnchors(
  samples: EligiblePaceSample[],
  options?: {
    zone2Paces?: number[];
    racePaceSecPerKm?: number | null;
    window?: { start: string; end: string; label: string } | null;
  }
): PaceEvidenceBundle {
  const paces = samples
    .map((s) => s.paceSecPerKm)
    .filter((p) => Number.isFinite(p));
  const trimmed = trimOutliers(paces);
  const evidenceRefs = samples.slice(0, 8).map((s) => ({
    id: s.id,
    kind: "activity",
    label: `${s.startedAt.slice(0, 10)} · ${Math.round(s.distanceMeters)}m`,
  }));

  const sourceCodes: string[] = [];
  let easyPaceSecPerKm: number | null = null;

  const z2 = (options?.zone2Paces ?? []).filter(
    (p) => p >= 120 && p <= 900
  );
  if (z2.length >= MIN_SAMPLES_EASY) {
    easyPaceSecPerKm = median(z2);
    sourceCodes.push("zone2_pace_median");
    evidenceRefs.push({
      id: "evidence.zone2_paces",
      kind: "aerobic_efficiency",
      label: `Zone 2 pace samples (${z2.length})`,
    });
  } else if (trimmed.length >= MIN_SAMPLES_EASY) {
    const sorted = [...trimmed].sort((a, b) => a - b);
    // Slower half ≈ easier efforts (higher sec/km)
    const slowerHalf = sorted.slice(Math.floor(sorted.length / 2));
    easyPaceSecPerKm = median(slowerHalf) ?? median(trimmed);
    sourceCodes.push("recent_easy_half_median");
  }

  let qualityPaceSecPerKm: number | null = null;
  if (trimmed.length >= MIN_SAMPLES_QUALITY + 2) {
    const sorted = [...trimmed].sort((a, b) => a - b);
    const faster = sorted.slice(0, Math.max(2, Math.ceil(sorted.length * 0.25)));
    qualityPaceSecPerKm = median(faster);
    sourceCodes.push("recent_quality_quartile");
  } else if (options?.racePaceSecPerKm != null) {
    qualityPaceSecPerKm = options.racePaceSecPerKm;
    sourceCodes.push("race_pace_as_quality_fallback");
  }

  const racePaceSecPerKm =
    options?.racePaceSecPerKm != null &&
    Number.isFinite(options.racePaceSecPerKm)
      ? options.racePaceSecPerKm
      : null;
  if (racePaceSecPerKm != null) sourceCodes.push("race_estimate_pace");

  return {
    windowDays: 0,
    samples,
    easyPaceSecPerKm,
    qualityPaceSecPerKm,
    racePaceSecPerKm,
    sourceCodes,
    evidenceRefs,
    performanceWindow: options?.window ?? null,
  };
}

function roundPace(sec: number): number {
  return Math.round(sec);
}

export function prescribePace(
  workoutType: PrescriptionWorkoutType,
  evidence: PaceEvidenceBundle
): PacePrescription {
  const policy = PACE_BAND_POLICY[workoutType];
  const empty = (reasoningCode: string, limitations: string[]): PacePrescription => ({
    available: false,
    unit: "sec_per_km",
    minSecPerKm: null,
    maxSecPerKm: null,
    priority: policy.pacePriority,
    source: null,
    reasoningCode,
    confidence: "insufficient",
    performanceWindow: evidence.performanceWindow,
    evidenceRefs: evidence.evidenceRefs,
    limitations,
  });

  let anchor: number | null = null;
  let source: string | null = null;

  if (policy.anchor === "easy") {
    anchor = evidence.easyPaceSecPerKm;
    source = evidence.sourceCodes.find((c) => c.includes("easy") || c.includes("zone2")) ??
      evidence.sourceCodes[0] ??
      null;
  } else if (policy.anchor === "quality") {
    anchor = evidence.qualityPaceSecPerKm ?? evidence.racePaceSecPerKm;
    source =
      evidence.sourceCodes.find((c) => c.includes("quality") || c.includes("race")) ??
      evidence.sourceCodes[0] ??
      null;
    if (anchor == null && evidence.easyPaceSecPerKm != null) {
      // Deterministic fallback: quality ≈ 10% faster than easy when no quality samples
      anchor = evidence.easyPaceSecPerKm * 0.9;
      source = "easy_pace_derived_quality";
    }
  } else {
    anchor = evidence.racePaceSecPerKm ?? evidence.qualityPaceSecPerKm;
    source =
      evidence.sourceCodes.find((c) => c.includes("race")) ??
      evidence.sourceCodes[0] ??
      null;
  }

  if (anchor == null || !Number.isFinite(anchor)) {
    return empty("insufficient_evidence", [
      "Not enough eligible running activities to prescribe pace.",
      "Need ≥3 runs ≥3 km with valid pace (or Zone 2 / race evidence).",
    ]);
  }

  let minSecPerKm = roundPace(anchor * policy.minFactor);
  let maxSecPerKm = roundPace(anchor * policy.maxFactor);
  if (minSecPerKm > maxSecPerKm) {
    const swap = minSecPerKm;
    minSecPerKm = maxSecPerKm;
    maxSecPerKm = swap;
  }

  const sampleCount = evidence.samples.length;
  const confidence =
    sampleCount >= 8 && evidence.easyPaceSecPerKm != null
      ? "high"
      : sampleCount >= MIN_SAMPLES_EASY
        ? "medium"
        : "low";

  return {
    available: true,
    unit: "sec_per_km",
    minSecPerKm,
    maxSecPerKm,
    priority: policy.pacePriority,
    source,
    reasoningCode: `band_from_${policy.anchor}_anchor`,
    confidence,
    performanceWindow: evidence.performanceWindow,
    evidenceRefs: evidence.evidenceRefs,
    limitations:
      confidence === "low"
        ? ["Limited samples — treat pace range as guidance only."]
        : source === "easy_pace_derived_quality"
          ? ["Quality pace derived from easy anchor; no direct quality samples."]
          : [],
  };
}
