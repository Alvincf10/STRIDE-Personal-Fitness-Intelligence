import { getAerobicDecoupling } from "@/modules/aerobic-decoupling/service";
import { getAerobicEfficiency } from "@/modules/aerobic-efficiency/service";
import { getHrZoneIntelligence } from "@/modules/hr-zones/service";
import { getRunningDna } from "@/modules/personal-intelligence/baselines";
import { getGoalProgress } from "@/modules/race-goals/service";
import { getRecoveryOverview } from "@/modules/recovery/service";
import {
  ATL_TAU_DAYS,
  CTL_TAU_DAYS,
  getTrainingLoad,
  METHOD as LOAD_METHOD,
} from "@/modules/training-load/service";
import { getWorkoutPrescriptionForDecision } from "@/modules/workout-prescription/service";
import type { CalculationResult, DataSufficiency } from "./types";
import {
  CALCULATION_ENGINE_VERSION,
  CALCULATION_VERSIONS,
  type CalculationMetricId,
} from "./versions";

export type CalculationCatalogEntry = {
  metricId: CalculationMetricId;
  label: string;
  method: string;
  unit?: string;
  calculationVersion: string;
  description: string;
};

export const CALCULATION_CATALOG: CalculationCatalogEntry[] = [
  {
    metricId: "estimated_load",
    label: "STRIDE Estimated Load",
    method: LOAD_METHOD,
    unit: "edwards_load",
    calculationVersion: CALCULATION_VERSIONS.estimated_load,
    description:
      "Edwards zone-weighted minutes from Garmin hrTimeInZone_* summaries.",
  },
  {
    metricId: "acute_load",
    label: "Acute Load (ATL)",
    method: "banister_ewma",
    unit: "edwards_load",
    calculationVersion: CALCULATION_VERSIONS.acute_load,
    description: `Banister-style EWMA of estimated load (τ=${ATL_TAU_DAYS}d).`,
  },
  {
    metricId: "chronic_load",
    label: "Chronic Load (CTL)",
    method: "banister_ewma",
    unit: "edwards_load",
    calculationVersion: CALCULATION_VERSIONS.chronic_load,
    description: `Banister-style EWMA of estimated load (τ=${CTL_TAU_DAYS}d).`,
  },
  {
    metricId: "form",
    label: "Form (CTL − ATL)",
    method: "banister_form",
    unit: "edwards_load",
    calculationVersion: CALCULATION_VERSIONS.form,
    description: "Chronic minus acute load. Descriptive fitness/fatigue proxy only.",
  },
  {
    metricId: "hr_zones",
    label: "HR Zone Intelligence",
    method: "garmin_hrTimeInZone_summary",
    unit: "seconds",
    calculationVersion: CALCULATION_VERSIONS.hr_zones,
    description: "Garmin-provided time-in-zone summaries.",
  },
  {
    metricId: "aerobic_efficiency",
    label: "Aerobic Efficiency",
    method: "pace_at_hr_bands",
    calculationVersion: CALCULATION_VERSIONS.aerobic_efficiency,
    description: "Pace-at-effort bands from runs with average HR.",
  },
  {
    metricId: "decoupling",
    label: "Aerobic Decoupling",
    method: "half_split_hr_pace",
    unit: "percent",
    calculationVersion: CALCULATION_VERSIONS.decoupling,
    description: "Half-split HR vs pace drift from valid chart samples.",
  },
  {
    metricId: "recovery",
    label: "Recovery Status",
    method: "baseline_relative",
    calculationVersion: CALCULATION_VERSIONS.recovery,
    description: "Baseline-relative recovery from RHR, HRV, sleep, Body Battery.",
  },
  {
    metricId: "race_prediction",
    label: "Race Prediction",
    method: "riegel",
    unit: "seconds",
    calculationVersion: CALCULATION_VERSIONS.race_prediction,
    description: "Riegel estimate from best valid coverage effort.",
  },
  {
    metricId: "running_dna",
    label: "Running DNA",
    method: "descriptive_history_index",
    unit: "score_0_100",
    calculationVersion: CALCULATION_VERSIONS.running_dna,
    description: "Descriptive history index — not an absolute athlete rating.",
  },
  {
    metricId: "pace_prescription",
    label: "Adaptive Pace Prescription",
    method: "evidence_ranked_pace_bands",
    unit: "sec_per_km",
    calculationVersion: CALCULATION_VERSIONS.pace_prescription,
    description:
      "Personal pace/HR targets from eligible Garmin runs, HR zones, and Training Decision gates.",
  },
];

const CATALOG_BY_ID = new Map(
  CALCULATION_CATALOG.map((entry) => [entry.metricId, entry])
);

export function listCalculationMetrics(): CalculationCatalogEntry[] {
  return [...CALCULATION_CATALOG];
}

export function getCalculationCatalogEntry(
  metricId: CalculationMetricId
): CalculationCatalogEntry | undefined {
  return CATALOG_BY_ID.get(metricId);
}

export function getCalculationVersion(metricId: CalculationMetricId): string {
  return CALCULATION_VERSIONS[metricId];
}

export function getCalculationEngineVersion(): string {
  return CALCULATION_ENGINE_VERSION;
}

function sufficiencyFromStatus(
  status: string | undefined,
  available: boolean
): DataSufficiency {
  if (!available || status === "insufficient_data" || status === "insufficient") {
    return "insufficient";
  }
  if (status === "limited" || status === "partial") return "limited";
  return "sufficient";
}

function periodDays(days: number, now = new Date()) {
  const end = now.toISOString();
  const start = new Date(now.getTime() - days * 86400000).toISOString();
  return { start, end, label: `Last ${days} days` };
}

export type GetCalculationOptions = {
  days?: number;
  now?: Date;
};

/**
 * Single entry point for canonical derived metrics (FR-010 / FR-014).
 * Wraps existing calculation services — does not reimplement formulas.
 */
export async function getCalculation(
  metricId: CalculationMetricId,
  options: GetCalculationOptions = {}
): Promise<CalculationResult> {
  const entry = CATALOG_BY_ID.get(metricId);
  if (!entry) {
    throw new Error(`Unknown calculation metric: ${metricId}`);
  }

  const now = options.now ?? new Date();
  const calculatedAt = now.toISOString();

  switch (metricId) {
    case "estimated_load":
    case "acute_load":
    case "chronic_load":
    case "form": {
      const load = await getTrainingLoad({ days: options.days ?? 42 });
      const impulse = load.impulseResponse;
      const valueByMetric = {
        estimated_load: load.volume.last7Days.strideEstimatedLoad,
        acute_load: impulse.acuteLoad,
        chronic_load: impulse.chronicLoad,
        form: impulse.formScore,
      } as const;
      return {
        metricId,
        label: entry.label,
        method: entry.method,
        unit: entry.unit,
        calculationVersion: entry.calculationVersion,
        inputPeriod: periodDays(load.windowDays, now),
        calculatedAt,
        dataSufficiency: sufficiencyFromStatus(load.status, load.available),
        evidenceRefs: [
          {
            id: `calc.${metricId}`,
            kind: "training_load",
            label: load.label,
          },
        ],
        available: load.available,
        value: valueByMetric[metricId],
        limitations: load.limitations,
        sourceLabel: load.sourceLabel,
      };
    }
    case "hr_zones": {
      const zones = await getHrZoneIntelligence({ days: options.days ?? 28 });
      return {
        metricId,
        label: entry.label,
        method: entry.method,
        unit: entry.unit,
        calculationVersion: entry.calculationVersion,
        inputPeriod: periodDays(zones.windowDays, now),
        calculatedAt,
        dataSufficiency: sufficiencyFromStatus(zones.status, zones.available),
        evidenceRefs: [
          {
            id: "calc.hr_zones",
            kind: "hr_zones",
            label: zones.sourceLabel,
          },
        ],
        available: zones.available,
        value: zones.distribution,
        limitations: zones.limitations,
        sourceLabel: zones.sourceLabel,
      };
    }
    case "aerobic_efficiency": {
      const efficiency = await getAerobicEfficiency({
        days: options.days ?? 56,
      });
      return {
        metricId,
        label: entry.label,
        method: entry.method,
        unit: entry.unit,
        calculationVersion: entry.calculationVersion,
        inputPeriod: periodDays(efficiency.windowDays ?? 56, now),
        calculatedAt,
        dataSufficiency: sufficiencyFromStatus(
          efficiency.status,
          efficiency.available
        ),
        evidenceRefs: [
          {
            id: "calc.aerobic_efficiency",
            kind: "aerobic_efficiency",
            label: entry.label,
          },
        ],
        available: efficiency.available,
        value: efficiency,
        limitations: efficiency.limitations ?? [],
        sourceLabel: efficiency.sourceLabel,
      };
    }
    case "decoupling": {
      const decoupling = await getAerobicDecoupling({
        days: options.days ?? 28,
      });
      return {
        metricId,
        label: entry.label,
        method: entry.method,
        unit: entry.unit,
        calculationVersion: entry.calculationVersion,
        inputPeriod: periodDays(decoupling.windowDays, now),
        calculatedAt,
        dataSufficiency: sufficiencyFromStatus(
          decoupling.status,
          decoupling.available
        ),
        evidenceRefs: [
          {
            id: "calc.decoupling",
            kind: "decoupling",
            label: decoupling.sourceLabel,
          },
        ],
        available: decoupling.available,
        value: {
          eligibleCount: decoupling.eligibleCount,
          sessions: decoupling.sessions?.filter((s) => s.eligible).slice(0, 5),
        },
        limitations: decoupling.limitations,
        sourceLabel: decoupling.sourceLabel,
      };
    }
    case "recovery": {
      const recovery = await getRecoveryOverview();
      const available = recovery.status !== "insufficient_data";
      return {
        metricId,
        label: entry.label,
        method: entry.method,
        unit: entry.unit,
        calculationVersion: entry.calculationVersion,
        calculatedAt,
        dataSufficiency: sufficiencyFromStatus(recovery.status, available),
        evidenceRefs: [
          {
            id: "calc.recovery",
            kind: "recovery",
            label: recovery.label,
          },
        ],
        available,
        value: {
          status: recovery.status,
          label: recovery.label,
          factors: recovery.factors,
        },
        limitations: [
          "disclaimer" in recovery && typeof recovery.disclaimer === "string"
            ? recovery.disclaimer
            : "Informational only. Not a medical diagnosis or readiness determination.",
        ],
        sourceLabel: "Baseline-relative recovery signals",
      };
    }
    case "race_prediction": {
      const progress = await getGoalProgress();
      const withEstimate = progress.find(
        (row) =>
          row.progress.estimateSeconds != null &&
          row.progress.confidence !== "insufficient"
      );
      const row = withEstimate ?? progress[0] ?? null;
      const available = Boolean(
        row?.progress.estimateSeconds != null &&
          row.progress.confidence !== "insufficient"
      );
      return {
        metricId,
        label: entry.label,
        method: entry.method,
        unit: entry.unit,
        calculationVersion: entry.calculationVersion,
        calculatedAt,
        dataSufficiency: available
          ? row?.progress.confidence === "low"
            ? "limited"
            : "sufficient"
          : "insufficient",
        evidenceRefs: [
          {
            id: "calc.race_prediction",
            kind: "race_prediction",
            label: row?.progress.method ?? "riegel",
          },
        ],
        available,
        value: row
          ? {
              goalId: String(row.goal._id),
              goalTitle: row.goal.title,
              estimateSeconds: row.progress.estimateSeconds,
              estimateRangeSeconds: row.progress.estimateRangeSeconds,
              confidence: row.progress.confidence,
              method: row.progress.method,
              factors: row.progress.factors,
            }
          : null,
        limitations: [
          row?.progress.note ??
            "Need a race goal and a valid coverage effort before prediction is available.",
          "Statistical estimate only. Not a guaranteed race time.",
        ],
        sourceLabel: "Riegel from best valid coverage effort",
      };
    }
    case "running_dna": {
      const dna = await getRunningDna();
      return {
        metricId,
        label: entry.label,
        method: entry.method,
        unit: entry.unit,
        calculationVersion: entry.calculationVersion,
        inputPeriod: periodDays(dna.windowDays, now),
        calculatedAt,
        dataSufficiency: sufficiencyFromStatus(dna.status, dna.available),
        evidenceRefs: [
          {
            id: "calc.running_dna",
            kind: "running_dna",
            label: dna.methodology,
          },
        ],
        available: dna.available,
        value: {
          status: dna.status,
          coverage: dna.coverage,
          dimensions: dna.dimensions,
        },
        limitations: [dna.methodology, dna.stabilityNote],
        sourceLabel: dna.methodology,
      };
    }
    case "pace_prescription": {
      const prescription = await getWorkoutPrescriptionForDecision({
        days: options.days ?? 56,
        now,
      });
      const available =
        prescription.pace.available || prescription.heartRate.available;
      return {
        metricId,
        label: entry.label,
        method: entry.method,
        unit: entry.unit,
        calculationVersion: entry.calculationVersion,
        inputPeriod: periodDays(options.days ?? 56, now),
        calculatedAt,
        dataSufficiency: prescription.dataSufficiency,
        evidenceRefs: prescription.pace.evidenceRefs.slice(0, 8),
        available,
        value: prescription,
        limitations: prescription.limitations,
        sourceLabel: "Evidence-ranked pace + personal HR zones",
      };
    }
    default: {
      const _exhaustive: never = metricId;
      throw new Error(`Unhandled calculation metric: ${_exhaustive}`);
    }
  }
}
