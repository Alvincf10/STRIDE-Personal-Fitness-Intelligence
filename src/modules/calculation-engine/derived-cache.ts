import { connectMongo } from "@/lib/database/mongoose";
import { DerivedMetricCache } from "@/models";
import type { DataSufficiency } from "./types";
import {
  CALCULATION_ENGINE_VERSION,
  CALCULATION_VERSIONS,
  type CalculationMetricId,
} from "./versions";

export type DerivedScope =
  | "activities"
  | "health"
  | "fit"
  | "hr_zones"
  | "all";

export type DerivedCacheEntry<T = unknown> = {
  metricId: CalculationMetricId;
  periodKey: string;
  calculationVersion: string;
  engineVersion: string;
  value: T;
  unit?: string;
  dataSufficiency: DataSufficiency;
  evidenceIds: string[];
  calculatedAt: string;
  invalidatedAt: string | null;
  fromCache: boolean;
};

export type DerivedCacheRecord = {
  metricId: string;
  periodKey: string;
  calculationVersion: string;
  engineVersion: string;
  value: unknown;
  unit?: string | null;
  dataSufficiency: DataSufficiency;
  evidenceIds: string[];
  calculatedAt: Date | string;
  invalidatedAt: Date | string | null;
};

export type DerivedCacheStore = {
  findOne(
    metricId: string,
    periodKey: string
  ): Promise<DerivedCacheRecord | null>;
  upsert(input: {
    metricId: string;
    periodKey: string;
    calculationVersion: string;
    engineVersion: string;
    value: unknown;
    unit?: string;
    dataSufficiency: DataSufficiency;
    evidenceIds: string[];
    calculatedAt: Date;
  }): Promise<void>;
  markInvalidated(metricIds: CalculationMetricId[] | "all"): Promise<number>;
};

/** Scope → metrics that must recompute when that source changes (FR-005). */
export const SCOPE_METRICS: Record<
  Exclude<DerivedScope, "all">,
  CalculationMetricId[]
> = {
  activities: [
    "estimated_load",
    "acute_load",
    "chronic_load",
    "form",
    "hr_zones",
    "aerobic_efficiency",
    "decoupling",
    "running_dna",
    "race_prediction",
    "pace_prescription",
  ],
  health: ["recovery", "form", "running_dna"],
  fit: ["decoupling", "aerobic_efficiency", "pace_prescription"],
  hr_zones: [
    "hr_zones",
    "estimated_load",
    "acute_load",
    "chronic_load",
    "form",
    "pace_prescription",
  ],
};

export function metricsForScope(scope: DerivedScope): CalculationMetricId[] | "all" {
  if (scope === "all") return "all";
  return SCOPE_METRICS[scope];
}

export function isDerivedEntryFresh(
  entry: {
    calculationVersion: string;
    engineVersion?: string;
    invalidatedAt: Date | string | null | undefined;
  },
  expectedVersion: string,
  engineVersion: string = CALCULATION_ENGINE_VERSION
): boolean {
  if (entry.invalidatedAt != null) return false;
  if (entry.calculationVersion !== expectedVersion) return false;
  if (
    entry.engineVersion != null &&
    entry.engineVersion !== engineVersion
  ) {
    return false;
  }
  return true;
}

export function createDerivedCache(store: DerivedCacheStore) {
  async function invalidateDerivedMetrics(scope: DerivedScope): Promise<number> {
    const metrics = metricsForScope(scope);
    return store.markInvalidated(metrics);
  }

  async function getOrComputeDerived<T>(options: {
    metricId: CalculationMetricId;
    periodKey: string;
    version?: string;
    unit?: string;
    evidenceIds?: string[];
    dataSufficiency?: DataSufficiency;
    compute: () => Promise<{
      value: T;
      dataSufficiency?: DataSufficiency;
      evidenceIds?: string[];
      unit?: string;
    }>;
  }): Promise<DerivedCacheEntry<T>> {
    const version =
      options.version ?? CALCULATION_VERSIONS[options.metricId];
    const existing = await store.findOne(options.metricId, options.periodKey);
    if (
      existing &&
      isDerivedEntryFresh(existing, version) &&
      existing.value !== undefined
    ) {
      return {
        metricId: options.metricId,
        periodKey: options.periodKey,
        calculationVersion: existing.calculationVersion,
        engineVersion: existing.engineVersion,
        value: existing.value as T,
        unit: existing.unit ?? options.unit,
        dataSufficiency: existing.dataSufficiency,
        evidenceIds: existing.evidenceIds ?? [],
        calculatedAt:
          typeof existing.calculatedAt === "string"
            ? existing.calculatedAt
            : new Date(existing.calculatedAt).toISOString(),
        invalidatedAt: null,
        fromCache: true,
      };
    }

    const computed = await options.compute();
    const calculatedAt = new Date();
    const dataSufficiency =
      computed.dataSufficiency ??
      options.dataSufficiency ??
      "insufficient";
    const evidenceIds = computed.evidenceIds ?? options.evidenceIds ?? [];
    const unit = computed.unit ?? options.unit;

    await store.upsert({
      metricId: options.metricId,
      periodKey: options.periodKey,
      calculationVersion: version,
      engineVersion: CALCULATION_ENGINE_VERSION,
      value: computed.value,
      unit,
      dataSufficiency,
      evidenceIds,
      calculatedAt,
    });

    return {
      metricId: options.metricId,
      periodKey: options.periodKey,
      calculationVersion: version,
      engineVersion: CALCULATION_ENGINE_VERSION,
      value: computed.value,
      unit,
      dataSufficiency,
      evidenceIds,
      calculatedAt: calculatedAt.toISOString(),
      invalidatedAt: null,
      fromCache: false,
    };
  }

  return { invalidateDerivedMetrics, getOrComputeDerived };
}

const mongoStore: DerivedCacheStore = {
  async findOne(metricId, periodKey) {
    await connectMongo();
    const row = await DerivedMetricCache.findOne({ metricId, periodKey }).lean();
    if (!row) return null;
    return {
      metricId: row.metricId,
      periodKey: row.periodKey,
      calculationVersion: row.calculationVersion,
      engineVersion: row.engineVersion,
      value: row.value,
      unit: row.unit,
      dataSufficiency: row.dataSufficiency as DataSufficiency,
      evidenceIds: row.evidenceIds ?? [],
      calculatedAt: row.calculatedAt,
      invalidatedAt: row.invalidatedAt ?? null,
    };
  },
  async upsert(input) {
    await connectMongo();
    await DerivedMetricCache.findOneAndUpdate(
      { metricId: input.metricId, periodKey: input.periodKey },
      {
        $set: {
          calculationVersion: input.calculationVersion,
          engineVersion: input.engineVersion,
          value: input.value,
          unit: input.unit,
          dataSufficiency: input.dataSufficiency,
          evidenceIds: input.evidenceIds,
          calculatedAt: input.calculatedAt,
          invalidatedAt: null,
        },
      },
      { upsert: true }
    );
  },
  async markInvalidated(metricIds) {
    await connectMongo();
    const filter =
      metricIds === "all" ? {} : { metricId: { $in: metricIds } };
    const result = await DerivedMetricCache.updateMany(filter, {
      $set: { invalidatedAt: new Date() },
    });
    // Training decisions depend on the same source domains.
    try {
      const { invalidateTrainingDecisions } = await import(
        "@/modules/training-decision/service"
      );
      await invalidateTrainingDecisions();
    } catch {
      // Decision module optional during early boot.
    }
    return result.modifiedCount ?? 0;
  },
};

const defaultCache = createDerivedCache(mongoStore);

export const invalidateDerivedMetrics = defaultCache.invalidateDerivedMetrics;
export const getOrComputeDerived = defaultCache.getOrComputeDerived;

/**
 * Invalidate all derived rows and recompute the current-window snapshots.
 * Historical ReportSnapshot / AI weekly reports are not rewritten (FR-012).
 */
export async function recalculateDerivedMetrics(): Promise<{
  invalidated: number;
  warmed: string[];
}> {
  const invalidated = await invalidateDerivedMetrics("all");
  const warmed: string[] = [];

  const { getTrainingLoad } = await import("@/modules/training-load/service");
  const { getHrZoneIntelligence } = await import("@/modules/hr-zones/service");
  const { getAerobicDecoupling } = await import(
    "@/modules/aerobic-decoupling/service"
  );
  const { getAerobicEfficiency } = await import(
    "@/modules/aerobic-efficiency/service"
  );
  const { getRecoveryOverview } = await import("@/modules/recovery/service");
  const { getRunningDna } = await import(
    "@/modules/personal-intelligence/baselines"
  );

  await getTrainingLoad({ days: 42 });
  warmed.push("estimated_load:load:42d");
  await getHrZoneIntelligence({ days: 28 });
  warmed.push("hr_zones:zones:28d");
  await getAerobicDecoupling({ days: 28 });
  warmed.push("decoupling:decoupling:28d");
  await getAerobicEfficiency({ days: 28 });
  warmed.push("aerobic_efficiency:efficiency:28d");
  await getRecoveryOverview();
  warmed.push("recovery:recovery:current");
  await getRunningDna();
  warmed.push("running_dna:dna:current");

  return { invalidated, warmed };
}
