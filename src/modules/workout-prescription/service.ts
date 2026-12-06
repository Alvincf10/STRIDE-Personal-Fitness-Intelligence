import { connectMongo } from "@/lib/database/mongoose";
import { paceFromDistanceDuration } from "@/lib/utils/units";
import { Activity } from "@/models";
import { getAerobicEfficiency } from "@/modules/aerobic-efficiency/service";
import { CALCULATION_VERSIONS } from "@/modules/calculation-engine/versions";
import { getGoalProgress } from "@/modules/race-goals/service";
import { getOrCreateHrZones } from "@/modules/settings/service";
import { getTrainingDecision } from "@/modules/training-decision";
import { prescribeHeartRate } from "./hr";
import { buildPaceAnchors, isEligiblePaceSample, prescribePace } from "./pace";
import {
  intensityClassFor,
  mapPrescriptionToRecommendation,
  parseWorkoutType,
} from "./policy";
import type {
  EligiblePaceSample,
  PaceEvidenceBundle,
  PrescriptionSufficiency,
  PrescriptionWorkoutType,
  WorkoutPrescription,
} from "./types";

const DEFAULT_WINDOW_DAYS = 56;
export const PACE_PRESCRIPTION_VERSION =
  CALCULATION_VERSIONS.pace_prescription;

function periodBounds(days: number, now = new Date()) {
  const end = new Date(now);
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - days);
  start.setUTCHours(0, 0, 0, 0);
  return {
    start,
    end,
    label: `Last ${days} days`,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

async function loadEligibleSamples(
  days: number,
  now = new Date()
): Promise<EligiblePaceSample[]> {
  await connectMongo();
  const { start } = periodBounds(days, now);
  const runs = await Activity.find({
    activityType: "running",
    startedAt: { $gte: start },
    distanceMeters: { $gte: 3000 },
  })
    .sort({ startedAt: -1 })
    .lean();

  const samples: EligiblePaceSample[] = [];
  for (const run of runs) {
    const pace =
      run.averagePaceSecPerKm ??
      paceFromDistanceDuration(
        run.distanceMeters ?? 0,
        run.durationSeconds ?? 0
      );
    if (
      !isEligiblePaceSample({
        activityType: run.activityType,
        distanceMeters: run.distanceMeters,
        paceSecPerKm: pace,
      })
    ) {
      continue;
    }
    samples.push({
      id: String(run._id),
      startedAt: new Date(run.startedAt).toISOString(),
      distanceMeters: run.distanceMeters!,
      paceSecPerKm: pace!,
      averageHeartRateBpm:
        typeof run.averageHeartRateBpm === "number"
          ? run.averageHeartRateBpm
          : undefined,
    });
  }
  return samples;
}

async function loadZone2Paces(days: number): Promise<number[]> {
  try {
    const efficiency = await getAerobicEfficiency({ days });
    const fromObs = (efficiency?.observations ?? [])
      .filter(
        (o: { band?: string; paceSecPerKm?: number }) =>
          o.band === "z2" && typeof o.paceSecPerKm === "number"
      )
      .map((o: { paceSecPerKm: number }) => o.paceSecPerKm);
    if (fromObs.length >= 3) return fromObs;

    const median = efficiency?.bands?.z2?.medianPaceSecPerKm;
    if (typeof median === "number" && Number.isFinite(median)) {
      // Repeat median to satisfy minimum sample gate only when band itself is ready
      const count = efficiency?.bands?.z2?.sampleCount ?? 0;
      if (count >= 3) return Array.from({ length: count }, () => median);
    }
    return fromObs;
  } catch {
    return [];
  }
}

async function loadRacePaceSecPerKm(): Promise<number | null> {
  try {
    const progress = await getGoalProgress();
    const row = progress.find(
      (p) =>
        p.progress.estimateSeconds != null &&
        p.progress.confidence !== "insufficient" &&
        typeof p.goal.targetDistanceMeters === "number" &&
        p.goal.targetDistanceMeters > 0
    );
    if (!row?.progress.estimateSeconds || !row.goal.targetDistanceMeters) {
      return null;
    }
    const km = row.goal.targetDistanceMeters / 1000;
    if (km <= 0) return null;
    return row.progress.estimateSeconds / km;
  } catch {
    return null;
  }
}

export async function buildPaceEvidence(options?: {
  days?: number;
  now?: Date;
}): Promise<PaceEvidenceBundle> {
  const days = Math.min(90, Math.max(14, options?.days ?? DEFAULT_WINDOW_DAYS));
  const now = options?.now ?? new Date();
  const bounds = periodBounds(days, now);
  const [samples, zone2Paces, racePaceSecPerKm] = await Promise.all([
    loadEligibleSamples(days, now),
    loadZone2Paces(days),
    loadRacePaceSecPerKm(),
  ]);

  const bundle = buildPaceAnchors(samples, {
    zone2Paces,
    racePaceSecPerKm,
    window: {
      start: bounds.startIso,
      end: bounds.endIso,
      label: bounds.label,
    },
  });
  return { ...bundle, windowDays: days };
}

function resolveSufficiency(
  paceAvailable: boolean,
  hrAvailable: boolean,
  paceConfidence: string
): PrescriptionSufficiency {
  if (!paceAvailable && !hrAvailable) return "insufficient";
  if (!paceAvailable || paceConfidence === "low" || !hrAvailable) {
    return "limited";
  }
  return "sufficient";
}

export async function getWorkoutPrescription(input: {
  workoutType: PrescriptionWorkoutType | string;
  days?: number;
  now?: Date;
  /** When false, skip Training Decision gate (tests / offline). Default true. */
  applyDecisionGate?: boolean;
}): Promise<WorkoutPrescription> {
  const workoutType = parseWorkoutType(String(input.workoutType));
  const generatedAt = (input.now ?? new Date()).toISOString();

  if (!workoutType) {
    return {
      workoutType: "custom",
      intensityClass: "unavailable",
      pace: {
        available: false,
        unit: "sec_per_km",
        minSecPerKm: null,
        maxSecPerKm: null,
        priority: "secondary",
        source: null,
        reasoningCode: "unknown_workout_type",
        confidence: "insufficient",
        performanceWindow: null,
        evidenceRefs: [],
        limitations: ["Unknown workout type."],
      },
      heartRate: {
        available: false,
        zone: null,
        zoneLabel: null,
        minBpm: null,
        maxBpm: null,
        priority: "secondary",
        source: null,
        reasoningCode: "unknown_workout_type",
        limitations: ["Unknown workout type."],
      },
      suggestedDistanceKm: null,
      suggestedDurationMinutes: null,
      dataSufficiency: "insufficient",
      calculationVersion: PACE_PRESCRIPTION_VERSION,
      decisionGate: {
        allowed: false,
        decisionStatus: null,
        recommendation: null,
        blockedReason: "Unknown workout type.",
        allowedAlternatives: [],
      },
      limitations: ["Unknown workout type."],
      generatedAt,
    };
  }

  const applyGate = input.applyDecisionGate !== false;
  let decisionGate: WorkoutPrescription["decisionGate"] = {
    allowed: true,
    decisionStatus: null,
    recommendation: null,
    blockedReason: null,
    allowedAlternatives: [],
  };

  let suggestedDistanceKm: WorkoutPrescription["suggestedDistanceKm"] = null;
  let suggestedDurationMinutes: WorkoutPrescription["suggestedDurationMinutes"] =
    null;

  if (applyGate) {
    const decision = await getTrainingDecision({
      date: (input.now ?? new Date()).toISOString().slice(0, 10),
    });
    const mapped = mapPrescriptionToRecommendation(workoutType);
    const blocked = decision.blockedOptions.includes(mapped);
    const insufficient = decision.status === "INSUFFICIENT_DATA";
    const hardBlocked =
      blocked ||
      (insufficient &&
        (mapped === "TEMPO" ||
          mapped === "INTERVAL" ||
          mapped === "LONG_RUN"));

    decisionGate = {
      allowed: !hardBlocked,
      decisionStatus: decision.status,
      recommendation: decision.recommendation,
      blockedReason: hardBlocked
        ? blocked
          ? `Training Decision blocks ${mapped}.`
          : "Insufficient data for hard session intensity."
        : null,
      allowedAlternatives: decision.allowedAlternatives,
    };

    suggestedDistanceKm = decision.suggestedDistanceKm ?? null;
    suggestedDurationMinutes = decision.suggestedDurationMinutes ?? null;

    // Soft align: if decision recommends a different type and this is hard-blocked,
    // still return prescription numbers as unavailable for the requested type.
  }

  const [evidence, hrZones] = await Promise.all([
    buildPaceEvidence({ days: input.days, now: input.now }),
    getOrCreateHrZones(),
  ]);

  const pace = prescribePace(workoutType, evidence);
  const heartRate = prescribeHeartRate(
    workoutType,
    hrZones.zones as Array<{
      zone: number;
      minBpm: number;
      maxBpm: number;
      label: string;
    }>
  );

  const limitations: string[] = [];
  if (!decisionGate.allowed) {
    limitations.push(
      decisionGate.blockedReason ??
        "Workout intensity not allowed by Training Decision."
    );
  }
  limitations.push(...pace.limitations, ...heartRate.limitations);

  const dataSufficiency = resolveSufficiency(
    pace.available,
    heartRate.available,
    pace.confidence
  );

  // When blocked, keep evidence visible but mark pace/HR as not for execution
  const gatedPace = decisionGate.allowed
    ? pace
    : {
        ...pace,
        available: false,
        reasoningCode: pace.available
          ? "blocked_by_training_decision"
          : pace.reasoningCode,
        limitations: [
          ...pace.limitations,
          "Prescription withheld — Training Decision does not allow this intensity.",
        ],
      };

  const gatedHr = decisionGate.allowed
    ? heartRate
    : {
        ...heartRate,
        available: false,
        reasoningCode: heartRate.available
          ? "blocked_by_training_decision"
          : heartRate.reasoningCode,
        limitations: [
          ...heartRate.limitations,
          "HR target withheld — Training Decision does not allow this intensity.",
        ],
      };

  return {
    workoutType,
    intensityClass: decisionGate.allowed
      ? intensityClassFor(workoutType)
      : "unavailable",
    pace: gatedPace,
    heartRate: gatedHr,
    suggestedDistanceKm: decisionGate.allowed ? suggestedDistanceKm : null,
    suggestedDurationMinutes: decisionGate.allowed
      ? suggestedDurationMinutes
      : null,
    dataSufficiency: decisionGate.allowed ? dataSufficiency : "insufficient",
    calculationVersion: PACE_PRESCRIPTION_VERSION,
    decisionGate,
    limitations: [...new Set(limitations)],
    generatedAt,
  };
}

export async function getWorkoutPrescriptionForDecision(options?: {
  days?: number;
  now?: Date;
}): Promise<WorkoutPrescription> {
  const decision = await getTrainingDecision({
    date: (options?.now ?? new Date()).toISOString().slice(0, 10),
  });
  const fromRec = ((): PrescriptionWorkoutType | null => {
    switch (decision.recommendation) {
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
      case "REST":
      case "CROSS_TRAIN":
      case "NO_RECOMMENDATION":
        return null;
      default:
        return null;
    }
  })();

  const workoutType =
    parseWorkoutType(decision.planWorkoutType) ?? fromRec ?? "easy";
  if (
    decision.recommendation === "REST" ||
    decision.recommendation === "NO_RECOMMENDATION"
  ) {
    const generatedAt = (options?.now ?? new Date()).toISOString();
    return {
      workoutType: "recovery",
      intensityClass: "rest",
      pace: {
        available: false,
        unit: "sec_per_km",
        minSecPerKm: null,
        maxSecPerKm: null,
        priority: "secondary",
        source: null,
        reasoningCode: "rest_day",
        confidence: "insufficient",
        performanceWindow: null,
        evidenceRefs: [],
        limitations: ["Training Decision recommends rest — no run prescription."],
      },
      heartRate: {
        available: false,
        zone: null,
        zoneLabel: null,
        minBpm: null,
        maxBpm: null,
        priority: "secondary",
        source: null,
        reasoningCode: "rest_day",
        limitations: ["Rest day — no HR workout target."],
      },
      suggestedDistanceKm: null,
      suggestedDurationMinutes: null,
      dataSufficiency: "insufficient",
      calculationVersion: PACE_PRESCRIPTION_VERSION,
      decisionGate: {
        allowed: false,
        decisionStatus: decision.status,
        recommendation: decision.recommendation,
        blockedReason: "Rest / no recommendation day.",
        allowedAlternatives: decision.allowedAlternatives,
      },
      limitations: ["Rest / no recommendation day."],
      generatedAt,
    };
  }

  return getWorkoutPrescription({
    workoutType,
    days: options?.days,
    now: options?.now,
    applyDecisionGate: true,
  });
}
