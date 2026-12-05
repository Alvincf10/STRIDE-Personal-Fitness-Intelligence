import { connectMongo } from "@/lib/database/mongoose";
import { metersToKm } from "@/lib/utils/units";
import { Activity, DailyMetrics, ReportSnapshot } from "@/models";
import { CALCULATION_VERSIONS } from "@/modules/calculation-engine/versions";
import { getHrZoneIntelligence } from "@/modules/hr-zones/service";
import { buildProvenanceSnapshot } from "@/modules/provenance/build";
import type { ProvenanceSnapshot } from "@/modules/provenance/types";
import { getDailySuggestion } from "@/modules/running-coach/daily-suggestion";
import {
  DECISION_RULE_VERSION,
  getTrainingDecision,
} from "@/modules/training-decision";
import { getTrainingLoad } from "@/modules/training-load/service";

function periodKey(start: Date, end: Date) {
  return `${start.toISOString().slice(0, 10)}_${end.toISOString().slice(0, 10)}`;
}

function avg(values: number[]) {
  if (!values.length) return null;
  return Number(
    (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)
  );
}

export type WeeklyReportPayload = {
  calculationVersion: string;
  period: { start: string; end: string; label: string };
  running: {
    activityCount: number;
    distanceKm: number;
    durationSeconds: number;
    activities: Array<{
      id: string;
      name?: string | null;
      startedAt: string;
      distanceMeters: number | null;
      averagePaceSecPerKm: number | null;
      averageHeartRateBpm: number | null;
    }>;
  };
  wellness: {
    days: number;
    avgBodyBattery: number | null;
    avgStress: number | null;
    avgSteps: number | null;
  };
  performance: {
    strideLoad7d: number;
    formScore: number;
    formAvailable: boolean;
    formSufficiency: string;
    zone2Percent: number | null;
  };
  coach: {
    title: string;
    workoutType: string;
    description: string;
    ruleId: string;
  };
  trainingDecision?: {
    recommendation: string;
    status: string;
    ruleVersion: string;
    calculationVersion: string;
    decisionDate: string;
  } | null;
  shareText: string;
  provenance: ProvenanceSnapshot;
  persisted: boolean;
  snapshotId: string | null;
  evaluatedAt: string;
};

export async function getWeeklyReport(options?: {
  persist?: boolean;
  forceRefresh?: boolean;
}): Promise<WeeklyReportPayload> {
  await connectMongo();
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 7);
  const key = periodKey(start, end);

  if (!options?.forceRefresh) {
    const existing = await ReportSnapshot.findOne({
      reportType: "weekly_share",
      periodKey: key,
    }).lean();
    if (existing?.payload) {
      return {
        ...(existing.payload as WeeklyReportPayload),
        persisted: true,
        snapshotId: String(existing._id),
      };
    }
  }

  const runs = await Activity.find({
    activityType: "running",
    startedAt: { $gte: start, $lte: end },
  })
    .sort({ startedAt: 1 })
    .lean();

  const daily = await DailyMetrics.find({
    date: {
      $gte: start.toISOString().slice(0, 10),
      $lte: end.toISOString().slice(0, 10),
    },
  })
    .sort({ date: 1 })
    .lean();

  const [load, zones, coach, decision] = await Promise.all([
    getTrainingLoad({ days: 28 }),
    getHrZoneIntelligence({ days: 7 }),
    getDailySuggestion(),
    getTrainingDecision(),
  ]);

  const distanceKm = metersToKm(
    runs.reduce((s, r) => s + (r.distanceMeters ?? 0), 0)
  );
  const durationSeconds = runs.reduce(
    (s, r) => s + (r.durationSeconds ?? 0),
    0
  );
  const formScore = load.available ? load.impulseResponse.formScore : 0;
  const formSufficiency =
    load.impulseResponse.historySufficiency?.form ??
    (load.available ? "sufficient" : "insufficient");

  const decisionRef = decision
    ? {
        recommendation: decision.recommendation,
        status: decision.status,
        ruleVersion: decision.ruleVersion,
        calculationVersion: decision.calculationVersion,
        decisionDate: decision.decisionDate,
        generatedAt: decision.generatedAt,
      }
    : null;

  const provenance = await buildProvenanceSnapshot({
    period: {
      start: start.toISOString(),
      end: end.toISOString(),
      label: "Last 7 days",
    },
    extraMetricVersions: {
      training_decision: decision?.ruleVersion ?? DECISION_RULE_VERSION,
    },
    trainingDecision: decisionRef,
    metrics: [
      {
        metricId: "estimated_load",
        value: load.volume.last7Days.strideEstimatedLoad,
        unit: "edwards_load",
        calculationVersion: CALCULATION_VERSIONS.estimated_load,
        dataSufficiency: load.status,
      },
      {
        metricId: "form",
        value: load.available ? Number(formScore.toFixed(1)) : null,
        calculationVersion: CALCULATION_VERSIONS.form,
        dataSufficiency: formSufficiency,
      },
      {
        metricId: "hr_zones",
        value: zones.zone2?.percent ?? null,
        unit: "%",
        calculationVersion: CALCULATION_VERSIONS.hr_zones,
        dataSufficiency: zones.available ? "sufficient" : "insufficient",
      },
      {
        metricId: "weekly_distance_km",
        value: Number(distanceKm.toFixed(2)),
        unit: "km",
        calculationVersion: "1.0.0",
      },
      {
        metricId: "training_decision",
        value: decision?.recommendation ?? null,
        calculationVersion: decision?.ruleVersion ?? DECISION_RULE_VERSION,
        dataSufficiency: decision?.dataSufficiency.status,
      },
    ],
  });

  const payload: WeeklyReportPayload = {
    calculationVersion: provenance.calculationEngineVersion,
    period: {
      start: start.toISOString(),
      end: end.toISOString(),
      label: "Last 7 days",
    },
    running: {
      activityCount: runs.length,
      distanceKm: Number(distanceKm.toFixed(2)),
      durationSeconds: Number(durationSeconds.toFixed(0)),
      activities: runs.map((r) => ({
        id: String(r._id),
        name: r.activityName,
        startedAt: new Date(r.startedAt).toISOString(),
        distanceMeters: r.distanceMeters ?? null,
        averagePaceSecPerKm: r.averagePaceSecPerKm ?? null,
        averageHeartRateBpm: r.averageHeartRateBpm ?? null,
      })),
    },
    wellness: {
      days: daily.length,
      avgBodyBattery: avg(
        daily
          .map((d) => d.bodyBattery)
          .filter((v): v is number => typeof v === "number")
      ),
      avgStress: avg(
        daily
          .map((d) => d.stressLevel)
          .filter((v): v is number => typeof v === "number")
      ),
      avgSteps: avg(
        daily.map((d) => d.steps).filter((v): v is number => typeof v === "number")
      ),
    },
    performance: {
      strideLoad7d: load.volume.last7Days.strideEstimatedLoad,
      formScore: load.available ? formScore : 0,
      formAvailable: load.available,
      formSufficiency,
      zone2Percent: zones.zone2?.percent ?? null,
    },
    coach: {
      title: coach.title,
      workoutType: coach.workoutType,
      description: coach.description,
      ruleId: coach.ruleId,
    },
    trainingDecision: decisionRef
      ? {
          recommendation: decisionRef.recommendation,
          status: decisionRef.status,
          ruleVersion: decisionRef.ruleVersion,
          calculationVersion: decisionRef.calculationVersion,
          decisionDate: decisionRef.decisionDate,
        }
      : null,
    shareText: [
      `STRIDE weekly · ${distanceKm.toFixed(1)} km · ${runs.length} runs`,
      zones.zone2 ? `Zone 2 ${zones.zone2.percent}%` : null,
      load.available
        ? `Form ${load.impulseResponse.formScore.toFixed(1)}`
        : null,
      `Coach: ${coach.title}`,
    ]
      .filter(Boolean)
      .join(" · "),
    provenance,
    persisted: false,
    snapshotId: null,
    evaluatedAt: new Date().toISOString(),
  };

  if (options?.persist !== false) {
    const saved = await ReportSnapshot.findOneAndUpdate(
      { reportType: "weekly_share", periodKey: key },
      {
        $set: {
          periodStart: start,
          periodEnd: end,
          payload,
          provenance,
          calculationEngineVersion: provenance.calculationEngineVersion,
          generatedAt: new Date(),
        },
        $setOnInsert: {
          reportType: "weekly_share",
          periodKey: key,
        },
      },
      { upsert: true, new: true }
    ).lean();
    payload.persisted = true;
    payload.snapshotId = saved ? String(saved._id) : null;
  }

  return payload;
}
