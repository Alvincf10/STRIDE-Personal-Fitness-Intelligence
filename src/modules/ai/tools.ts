import { connectMongo } from "@/lib/database/mongoose";
import { metersToKm } from "@/lib/utils/units";
import { Activity, DailyMetrics } from "@/models";
import { getGoalProgress } from "@/modules/race-goals/service";
import { getRecoveryOverview } from "@/modules/recovery/service";
import { getLatestBaselines } from "@/modules/personal-intelligence/baselines";
import { getDailySuggestion } from "@/modules/running-coach/daily-suggestion";
import { getTrainingLoad } from "@/modules/training-load/service";
import { getHrZoneIntelligence } from "@/modules/hr-zones/service";
import type { EvidenceItem } from "@/modules/ai/evidence";
import type { AnalyticsToolName } from "@/modules/ai/intent";

export type ToolStatus = "ready" | "limited" | "insufficient_data";

export type AnalyticsToolResult = {
  name: AnalyticsToolName;
  label: string;
  available: boolean;
  status: ToolStatus;
  data: unknown;
  evidence: EvidenceItem[];
  limitations: string[];
  sources: string[];
};

export type AnalyticsToolOptions = {
  now?: Date;
  weeksBack?: number;
  periodStart?: Date;
  periodEnd?: Date;
  cache?: Map<string, Promise<unknown>>;
};

const TOOL_LABELS: Record<AnalyticsToolName, string> = {
  get_weekly_performance: "Weekly performance",
  get_training_load: "Training load",
  get_recovery_status: "Recovery status",
  get_personal_baseline: "Personal baselines",
  get_race_prediction: "Race prediction",
  get_training_plan: "Training plan",
  get_coach_recommendation: "Deterministic Coach",
  get_training_decision: "Training Decision Engine",
};

function cached<T>(
  cache: Map<string, Promise<unknown>> | undefined,
  key: string,
  factory: () => Promise<T>
): Promise<T> {
  if (!cache) return factory();
  const existing = cache.get(key);
  if (existing) return existing as Promise<T>;
  const promise = factory();
  cache.set(key, promise);
  return promise;
}

function round(value: number, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function avg(values: Array<number | null | undefined>): number | null {
  const usable = values.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  if (!usable.length) return null;
  return round(usable.reduce((a, b) => a + b, 0) / usable.length, 1);
}

function dayKey(date: Date | string) {
  return new Date(date).toISOString().slice(0, 10);
}

type RunLike = {
  _id: unknown;
  activityName?: string | null;
  startedAt: Date | string;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  averagePaceSecPerKm?: number | null;
  averageHeartRateBpm?: number | null;
  elevationGainMeters?: number | null;
};

function summarizeRuns(runs: RunLike[]) {
  const distanceMeters = runs.reduce(
    (sum, run) => sum + (run.distanceMeters ?? 0),
    0
  );
  const durationSeconds = runs.reduce(
    (sum, run) => sum + (run.durationSeconds ?? 0),
    0
  );
  const distanceKm = metersToKm(distanceMeters);
  const avgPace =
    distanceKm > 0 && durationSeconds > 0
      ? round(durationSeconds / distanceKm, 0)
      : null;
  return {
    runCount: runs.length,
    distanceKm: round(distanceKm),
    durationSeconds: round(durationSeconds, 0),
    avgPaceSecPerKm: avgPace,
    avgHeartRateBpm: avg(runs.map((run) => run.averageHeartRateBpm)),
    longestKm: round(
      runs.reduce((max, run) => Math.max(max, metersToKm(run.distanceMeters ?? 0)), 0)
    ),
    runDays: new Set(runs.map((run) => dayKey(run.startedAt))).size,
  };
}

async function weeklyPerformance(
  options: AnalyticsToolOptions
): Promise<AnalyticsToolResult> {
  await connectMongo();
  const now = options.now ?? new Date();
  const weeksBack = Math.max(0, options.weeksBack ?? 0);

  const currentEnd =
    options.periodEnd ?? new Date(now.getTime() - weeksBack * 7 * 86400000);
  const currentStart =
    options.periodStart ??
    new Date(currentEnd.getTime() - 7 * 86400000);
  const windowMs = Math.max(
    86400000,
    currentEnd.getTime() - currentStart.getTime()
  );
  const previousStart = new Date(currentStart.getTime() - windowMs);
  const previousEnd = currentStart;
  // Garmin zone summaries are queried relative to now, so they only align
  // with the most recent window. Never cite them for older custom periods.
  const zonesAligned =
    Math.abs(now.getTime() - currentEnd.getTime()) <= 1.5 * 86400000;

  const [currentRuns, previousRuns, currentDaily, zones] = await Promise.all([
    Activity.find({
      activityType: "running",
      startedAt: { $gte: currentStart, $lte: currentEnd },
    })
      .sort({ startedAt: 1 })
      .lean(),
    Activity.find({
      activityType: "running",
      startedAt: { $gte: previousStart, $lt: previousEnd },
    })
      .sort({ startedAt: 1 })
      .lean(),
    DailyMetrics.find({
      date: { $gte: dayKey(currentStart), $lte: dayKey(currentEnd) },
    }).lean(),
    getHrZoneIntelligence({ days: Math.max(7, 7 + weeksBack * 7) }),
  ]);

  const current = summarizeRuns(currentRuns as RunLike[]);
  const previous = summarizeRuns(previousRuns as RunLike[]);
  const zonesUsable = zones.available && zonesAligned;
  const wellness = {
    days: currentDaily.length,
    avgBodyBattery: avg(currentDaily.map((d) => d.bodyBattery)),
    avgStress: avg(currentDaily.map((d) => d.stressLevel)),
    avgSleepHours: avg(
      currentDaily.map((d) =>
        typeof d.sleepDurationSeconds === "number"
          ? round(d.sleepDurationSeconds / 3600, 1)
          : null
      )
    ),
    avgRestingHeartRateBpm: avg(
      currentDaily.map((d) => d.restingHeartRateBpm)
    ),
    avgHrvMs: avg(currentDaily.map((d) => d.hrvMs)),
  };

  const distanceChangePct =
    previous.distanceKm > 0
      ? round(
          ((current.distanceKm - previous.distanceKm) / previous.distanceKm) * 100,
          1
        )
      : null;
  const paceChangePct =
    current.avgPaceSecPerKm != null && previous.avgPaceSecPerKm != null
      ? round(
          ((current.avgPaceSecPerKm - previous.avgPaceSecPerKm) /
            previous.avgPaceSecPerKm) *
            100,
          1
        )
      : null;

  const evidence: EvidenceItem[] = [];
  const push = (item: EvidenceItem | null) => {
    if (item) evidence.push(item);
  };

  push({
    id: "period.current.distanceKm",
    label: "Current period distance",
    value: current.distanceKm,
    unit: "km",
    source: "weekly_performance",
  });
  push({
    id: "period.current.runCount",
    label: "Current period runs",
    value: current.runCount,
    source: "weekly_performance",
  });
  push({
    id: "period.current.durationSeconds",
    label: "Current period duration",
    value: current.durationSeconds,
    unit: "s",
    source: "weekly_performance",
  });
  push({
    id: "period.current.avgPaceSecPerKm",
    label: "Current period average pace",
    value: current.avgPaceSecPerKm,
    unit: "sec/km",
    source: "weekly_performance",
  });
  push({
    id: "period.current.avgHeartRateBpm",
    label: "Current period average HR",
    value: current.avgHeartRateBpm,
    unit: "bpm",
    source: "weekly_performance",
  });
  push({
    id: "period.current.runDays",
    label: "Current period run days",
    value: current.runDays,
    source: "weekly_performance",
  });
  push({
    id: "period.previous.distanceKm",
    label: "Previous period distance",
    value: previous.distanceKm,
    unit: "km",
    source: "weekly_performance",
  });
  push({
    id: "period.previous.runCount",
    label: "Previous period runs",
    value: previous.runCount,
    source: "weekly_performance",
  });
  push({
    id: "period.previous.avgPaceSecPerKm",
    label: "Previous period average pace",
    value: previous.avgPaceSecPerKm,
    unit: "sec/km",
    source: "weekly_performance",
  });
  push({
    id: "period.change.distancePct",
    label: "Distance change vs previous period",
    value: distanceChangePct,
    unit: "%",
    source: "weekly_performance",
  });
  push({
    id: "period.change.pacePct",
    label: "Pace change vs previous period",
    value: paceChangePct,
    unit: "%",
    source: "weekly_performance",
  });
  push({
    id: "wellness.current.avgBodyBattery",
    label: "Average Body Battery",
    value: wellness.avgBodyBattery,
    source: "weekly_performance",
  });
  push({
    id: "wellness.current.avgStress",
    label: "Average stress",
    value: wellness.avgStress,
    source: "weekly_performance",
  });
  push({
    id: "wellness.current.avgSleepHours",
    label: "Average sleep",
    value: wellness.avgSleepHours,
    unit: "h",
    source: "weekly_performance",
  });
  push({
    id: "wellness.current.avgRestingHeartRateBpm",
    label: "Average resting HR",
    value: wellness.avgRestingHeartRateBpm,
    unit: "bpm",
    source: "weekly_performance",
  });
  push({
    id: "wellness.current.avgHrvMs",
    label: "Average HRV",
    value: wellness.avgHrvMs,
    unit: "ms",
    source: "weekly_performance",
  });

  if (zonesUsable && zones.zone2) {
    push({
      id: "zones.zone2Percent",
      label: "Zone 2 share",
      value: zones.zone2.percent,
      unit: "%",
      source: "hr_zones",
    });
    push({
      id: "zones.totalSeconds",
      label: "Zone-classified time",
      value: zones.distribution?.totalSeconds ?? zones.zone2.seconds,
      unit: "s",
      source: "hr_zones",
    });
    push({
      id: "zones.eligibleActivityCount",
      label: "Runs with Garmin zone summaries",
      value: zones.eligibleActivityCount,
      source: "hr_zones",
    });
    if (zones.distribution) {
      for (const zone of ["z1", "z2", "z3", "z4", "z5"] as const) {
        push({
          id: `zones.${zone}.percent`,
          label: `${zone.toUpperCase()} share`,
          value: zones.distribution.percents[zone],
          unit: "%",
          source: "hr_zones",
        });
      }
    }
  }

  const recentRuns = [...(currentRuns as RunLike[])].reverse().slice(0, 8);
  for (const run of recentRuns) {
    const id = String(run._id);
    push({
      id: `activity.${id}.date`,
      label: "Run date",
      value: dayKey(run.startedAt),
      source: "activity",
      observedAt: new Date(run.startedAt).toISOString(),
    });
    push({
      id: `activity.${id}.distanceKm`,
      label: "Run distance",
      value:
        typeof run.distanceMeters === "number"
          ? round(metersToKm(run.distanceMeters))
          : null,
      unit: "km",
      source: "activity",
      observedAt: new Date(run.startedAt).toISOString(),
      detail: run.activityName ?? undefined,
    });
    push({
      id: `activity.${id}.paceSecPerKm`,
      label: "Run average pace",
      value:
        typeof run.averagePaceSecPerKm === "number"
          ? round(run.averagePaceSecPerKm, 0)
          : null,
      unit: "sec/km",
      source: "activity",
      observedAt: new Date(run.startedAt).toISOString(),
    });
    push({
      id: `activity.${id}.avgHeartRateBpm`,
      label: "Run average HR",
      value:
        typeof run.averageHeartRateBpm === "number"
          ? round(run.averageHeartRateBpm, 0)
          : null,
      unit: "bpm",
      source: "activity",
      observedAt: new Date(run.startedAt).toISOString(),
    });
    if (run.elevationGainMeters != null) {
      push({
        id: `activity.${id}.elevationGainMeters`,
        label: "Run elevation gain",
        value: round(run.elevationGainMeters, 0),
        unit: "m",
        source: "activity",
        observedAt: new Date(run.startedAt).toISOString(),
      });
    }
  }

  const limitations: string[] = [];
  if (current.runCount === 0) {
    limitations.push(
      "No running activities in the selected period; progress cannot be claimed."
    );
  }
  if (wellness.days === 0) {
    limitations.push(
      "No daily health metrics in the period; recovery context is missing."
    );
  }
  if (!zones.available) {
    limitations.push(
      "No Garmin hrTimeInZone_* summaries in the period; zone distribution is unavailable."
    );
  } else if (!zonesAligned) {
    limitations.push(
      "Zone distribution is only available for the most recent 7 days; it is excluded for this older selected period."
    );
  }
  limitations.push(
    "Period-over-period pace is descriptive; terrain, weather, and effort can explain differences."
  );

  const status: ToolStatus =
    current.runCount >= 3 ? "ready" : current.runCount >= 1 ? "limited" : "insufficient_data";

  return {
    name: "get_weekly_performance",
    label: TOOL_LABELS.get_weekly_performance,
    available: current.runCount > 0,
    status,
    data: {
      period: {
        start: currentStart.toISOString(),
        end: currentEnd.toISOString(),
        weeksBack,
      },
      current,
      previous,
      change: { distancePct: distanceChangePct, pacePct: paceChangePct },
      wellness,
      zones: zonesUsable
        ? {
            available: true,
            aligned: true,
            zone2Percent: zones.zone2?.percent ?? null,
            distribution: zones.distribution,
            eligibleActivityCount: zones.eligibleActivityCount,
          }
        : {
            available: false,
            aligned: zonesAligned,
            zone2Percent: null,
            distribution: null,
            eligibleActivityCount: zones.eligibleActivityCount,
          },
      activities: recentRuns.map((run) => ({
        id: String(run._id),
        name: run.activityName ?? null,
        startedAt: new Date(run.startedAt).toISOString(),
        distanceKm:
          typeof run.distanceMeters === "number"
            ? round(metersToKm(run.distanceMeters))
            : null,
        paceSecPerKm: run.averagePaceSecPerKm ?? null,
        avgHeartRateBpm: run.averageHeartRateBpm ?? null,
      })),
    },
    evidence,
    limitations,
    sources: ["activities", "daily_metrics"],
  };
}

async function trainingLoad(): Promise<AnalyticsToolResult> {
  const load = await getTrainingLoad({ days: 42 });
  const evidence: EvidenceItem[] = [];
  const push = (item: EvidenceItem | null) => {
    if (item) evidence.push(item);
  };

  if (load.available) {
    push({
      id: "load.stride7d",
      label: "STRIDE Estimated Load (7d)",
      value: load.volume.last7Days.strideEstimatedLoad,
      source: "training_load",
    });
    push({
      id: "load.stride28d",
      label: "STRIDE Estimated Load (28d)",
      value: load.volume.last28Days.strideEstimatedLoad,
      source: "training_load",
    });
    push({
      id: "load.form",
      label: "Form (CTL − ATL)",
      value: round(load.impulseResponse.formScore, 1),
      source: "training_load",
    });
    push({
      id: "load.acute",
      label: "Acute load (ATL)",
      value: round(load.impulseResponse.acuteLoad, 1),
      source: "training_load",
    });
    push({
      id: "load.chronic",
      label: "Chronic load (CTL)",
      value: round(load.impulseResponse.chronicLoad, 1),
      source: "training_load",
    });
  }
  push({
    id: "load.previous7d",
    label: "Previous 7-day STRIDE load",
    value: load.volume.previous7Days.strideEstimatedLoad,
    source: "training_load",
  });

  return {
    name: "get_training_load",
    label: TOOL_LABELS.get_training_load,
    available: load.available,
    status: load.status as ToolStatus,
    data: {
      available: load.available,
      status: load.status,
      method: load.method,
      formScore: load.available ? round(load.impulseResponse.formScore, 1) : null,
      acuteLoad: load.available ? round(load.impulseResponse.acuteLoad, 1) : null,
      chronicLoad: load.available ? round(load.impulseResponse.chronicLoad, 1) : null,
      acuteChronicRatio: load.impulseResponse.acuteChronicRatio,
      load7d: load.volume.last7Days.strideEstimatedLoad,
      load28d: load.volume.last28Days.strideEstimatedLoad,
      previous7d: load.volume.previous7Days.strideEstimatedLoad,
      rapidChange: load.rapidChange,
      coverage: load.coverage,
      explanation: load.explanation,
    },
    evidence,
    limitations: load.limitations,
    sources: ["activities"],
  };
}

async function recoveryStatus(): Promise<AnalyticsToolResult> {
  const recovery = await getRecoveryOverview();
  const evidence: EvidenceItem[] = [
    {
      id: "recovery.status",
      label: "Recovery status",
      value: recovery.status,
      source: "recovery",
    },
  ];
  for (const factor of recovery.factors) {
    if (factor.value != null) {
      evidence.push({
        id: `recovery.${factor.metric}`,
        label: `Recovery signal: ${factor.metric.replaceAll("_", " ")}`,
        value: factor.value,
        source: "recovery",
        detail: factor.note,
      });
    }
  }

  const limitations = [
    recovery.disclaimer ??
      "Informational only. Not a medical diagnosis or readiness determination.",
  ];
  for (const factor of recovery.factors) {
    if (factor.status === "insufficient") {
      limitations.push(factor.note);
    }
  }

  return {
    name: "get_recovery_status",
    label: TOOL_LABELS.get_recovery_status,
    available: recovery.status !== "insufficient_data",
    status:
      recovery.status === "insufficient_data"
        ? "insufficient_data"
        : "ready",
    data: {
      status: recovery.status,
      label: recovery.label,
      latestDate: recovery.latestDate ?? null,
      factors: recovery.factors,
    },
    evidence,
    limitations: [...new Set(limitations)],
    sources: ["daily_metrics", "personal_baselines"],
  };
}

async function personalBaseline(): Promise<AnalyticsToolResult> {
  const baselines = await getLatestBaselines();
  const evidence: EvidenceItem[] = baselines.map((baseline) => ({
    id: `baseline.${baseline.metric}`,
    label: `Personal baseline: ${baseline.metric.replaceAll("_", " ")}`,
    value:
      typeof baseline.value === "number" ? round(baseline.value, 1) : baseline.value,
    unit: baseline.unit ?? undefined,
    source: "baseline",
    observedAt: baseline.generatedAt
      ? new Date(baseline.generatedAt).toISOString()
      : undefined,
    detail: `${baseline.sampleCount} samples · method ${baseline.method}`,
  }));

  return {
    name: "get_personal_baseline",
    label: TOOL_LABELS.get_personal_baseline,
    available: baselines.length > 0,
    status: baselines.length > 0 ? "ready" : "insufficient_data",
    data: {
      baselines: baselines.map((baseline) => ({
        metric: baseline.metric,
        value: baseline.value,
        dispersion: baseline.dispersion,
        unit: baseline.unit,
        sampleCount: baseline.sampleCount,
        method: baseline.method,
        generatedAt: baseline.generatedAt,
      })),
    },
    evidence,
    limitations:
      baselines.length > 0
        ? [
            "Baselines use your own history (median + MAD), not generic benchmarks.",
          ]
        : ["No personal baselines yet; need ≥7 days of comparable samples."],
    sources: ["personal_baselines", "daily_metrics", "activities"],
  };
}

async function racePrediction(
  options: AnalyticsToolOptions
): Promise<AnalyticsToolResult> {
  const goals = await cached(options.cache, "goal_progress", getGoalProgress);
  const active = goals.filter(
    (item) => item.goal.status === "active" && item.goal.targetDistanceMeters
  );
  const evidence: EvidenceItem[] = [];
  const push = (item: EvidenceItem | null) => {
    if (item) evidence.push(item);
  };

  for (const item of active) {
    const goalId = String(item.goal._id);
    const progress = item.progress;
    push({
      id: `goal.${goalId}.estimateSeconds`,
      label: `Race estimate: ${item.goal.title}`,
      value: progress.estimateSeconds ?? null,
      unit: "s",
      source: "goal",
      detail: progress.method,
    });
    push({
      id: `goal.${goalId}.confidence`,
      label: `Race estimate confidence: ${item.goal.title}`,
      value: progress.confidence,
      source: "goal",
    });
    push({
      id: `goal.${goalId}.volume28dKm`,
      label: "28-day run volume",
      value: progress.evidence.volume28dKm,
      unit: "km",
      source: "goal",
    });
    push({
      id: `goal.${goalId}.comparableRuns`,
      label: "Comparable evidence runs",
      value: progress.evidence.comparableRuns,
      source: "goal",
    });
    if (progress.plan?.daysToRace != null) {
      push({
        id: `goal.${goalId}.daysToRace`,
        label: "Days to race",
        value: progress.plan.daysToRace,
        source: "goal",
      });
    }
  }

  const withEstimate = active.filter(
    (item) => item.progress.estimateSeconds != null
  );
  const strong = active.filter(
    (item) =>
      item.progress.confidence === "high" ||
      item.progress.confidence === "medium"
  );

  return {
    name: "get_race_prediction",
    label: TOOL_LABELS.get_race_prediction,
    available: active.length > 0,
    status:
      strong.length > 0
        ? "ready"
        : withEstimate.length > 0
          ? "limited"
          : "insufficient_data",
    data: {
      goals: active.map((item) => ({
        goalId: String(item.goal._id),
        title: item.goal.title,
        type: item.goal.type,
        targetDistanceMeters: item.goal.targetDistanceMeters,
        targetDate: item.goal.targetDate ?? null,
        estimateSeconds: item.progress.estimateSeconds ?? null,
        estimateRangeSeconds: item.progress.estimateRangeSeconds ?? null,
        confidence: item.progress.confidence,
        note: item.progress.note,
        factors: item.progress.factors,
        evidence: item.progress.evidence,
        daysToRace: item.progress.plan?.daysToRace ?? null,
      })),
    },
    evidence,
    limitations: [
      "Race estimates are statistical (Riegel) and not guaranteed outcomes.",
      ...(active.length === 0
        ? ["No active goal with a target distance is set."]
        : []),
    ],
    sources: ["fitness_goals", "activities", "training_load"],
  };
}

async function trainingPlan(
  options: AnalyticsToolOptions
): Promise<AnalyticsToolResult> {
  const goals = await cached(options.cache, "goal_progress", getGoalProgress);
  const withPlan = goals.filter((item) => item.progress.plan);
  const now = options.now ?? new Date();
  const today = dayKey(now);
  const horizon = dayKey(new Date(now.getTime() + 7 * 86400000));
  const evidence: EvidenceItem[] = [];
  const push = (item: EvidenceItem | null) => {
    if (item) evidence.push(item);
  };

  const plans = withPlan.map((item) => {
    const goalId = String(item.goal._id);
    const plan = item.progress.plan!;
    push({
      id: `plan.${goalId}.daysToRace`,
      label: "Days to race",
      value: plan.daysToRace,
      source: "training_plan",
      detail: item.goal.title,
    });
    push({
      id: `plan.${goalId}.weeksToRace`,
      label: "Weeks to race",
      value: plan.weeksToRace,
      source: "training_plan",
    });
    push({
      id: `plan.${goalId}.currentWeeklyKm`,
      label: "Current weekly volume",
      value: plan.currentWeeklyKm,
      unit: "km",
      source: "training_plan",
    });
    push({
      id: `plan.${goalId}.peakWeeklyKm`,
      label: "Planned peak weekly volume",
      value: plan.peakWeeklyKm,
      unit: "km",
      source: "training_plan",
    });
    push({
      id: `plan.${goalId}.peakLongRunKm`,
      label: "Planned peak long run",
      value: plan.peakLongRunKm,
      unit: "km",
      source: "training_plan",
    });
    push({
      id: `plan.${goalId}.dataSufficiency`,
      label: "Plan data sufficiency",
      value: plan.dataBasis.dataSufficiency,
      source: "training_plan",
    });

    const nextWorkouts = plan.weeks
      .flatMap((week) =>
        week.workouts.map((workout) => ({
          ...workout,
          phase: week.phase,
          weekIndex: week.index,
        }))
      )
      .filter((workout) => workout.date >= today && workout.date <= horizon)
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      goalId,
      title: item.goal.title,
      targetDate: item.goal.targetDate ?? null,
      available: plan.available,
      reason: plan.reason ?? null,
      daysToRace: plan.daysToRace,
      weeksToRace: plan.weeksToRace,
      currentWeeklyKm: plan.currentWeeklyKm,
      peakWeeklyKm: plan.peakWeeklyKm,
      peakLongRunKm: plan.peakLongRunKm,
      dataBasis: plan.dataBasis,
      notes: plan.notes,
      nextWorkouts,
      currentWeek: plan.weeks[0] ?? null,
    };
  });

  return {
    name: "get_training_plan",
    label: TOOL_LABELS.get_training_plan,
    available: plans.some((plan) => plan.available),
    status:
      plans.some((plan) => plan.available && plan.dataBasis.dataSufficiency === "sufficient")
        ? "ready"
        : plans.some((plan) => plan.available)
          ? "limited"
          : "insufficient_data",
    data: { plans },
    evidence,
    limitations:
      plans.length > 0
        ? ["Plan is guidance only, not medical advice."]
        : ["No goal with a race date yet, so no training plan exists."],
    sources: ["fitness_goals", "activities"],
  };
}

async function coachRecommendation(): Promise<AnalyticsToolResult> {
  const suggestion = await getDailySuggestion();
  const evidence: EvidenceItem[] = [
    {
      id: "coach.ruleId",
      label: "Deterministic Coach rule",
      value: suggestion.ruleId,
      source: "deterministic_coach",
      detail: suggestion.title,
    },
    {
      id: "coach.workoutType",
      label: "Coach workout type",
      value: suggestion.workoutType,
      source: "deterministic_coach",
    },
    {
      id: "coach.title",
      label: "Coach primary recommendation",
      value: suggestion.title,
      source: "deterministic_coach",
      detail: suggestion.description,
    },
  ];
  if (suggestion.suggestedZone) {
    evidence.push({
      id: "coach.zone",
      label: "Coach suggested zone",
      value: suggestion.suggestedZone,
      source: "deterministic_coach",
    });
  }

  return {
    name: "get_coach_recommendation",
    label: TOOL_LABELS.get_coach_recommendation,
    available: true,
    status:
      suggestion.dataSufficiency === "sufficient" ? "ready" : "limited",
    data: {
      ruleId: suggestion.ruleId,
      ruleVersion: suggestion.ruleVersion,
      priority: suggestion.priority,
      safety: suggestion.safety,
      workoutType: suggestion.workoutType,
      title: suggestion.title,
      description: suggestion.description,
      suggestedDistanceKm: suggestion.suggestedDistanceKm ?? null,
      suggestedDurationMinutes: suggestion.suggestedDurationMinutes ?? null,
      suggestedZone: suggestion.suggestedZone ?? null,
      confidence: suggestion.confidence,
      dataSufficiency: suggestion.dataSufficiency,
      supportingInsights: suggestion.supportingInsights,
      authority:
        "Deterministic Coach is the primary training recommendation. AI may explain or propose alternatives but cannot override safety constraints.",
    },
    evidence,
    limitations: [
      "Deterministic Coach output is authoritative for today's session safety.",
      "AI explanations must not override Coach safety rules.",
    ],
    sources: ["deterministic_coach", "recovery", "training_load", "hr_zones"],
  };
}

async function trainingDecisionTool(): Promise<AnalyticsToolResult> {
  const { getTrainingDecision } = await import(
    "@/modules/training-decision/service"
  );
  const decision = await getTrainingDecision();
  const evidence: EvidenceItem[] = [
    {
      id: "decision.recommendation",
      label: "Training decision",
      value: decision.recommendation,
      source: "training_decision",
      detail: decision.summary,
    },
    {
      id: "decision.status",
      label: "Decision status",
      value: decision.status,
      source: "training_decision",
    },
    {
      id: "decision.ruleVersion",
      label: "Decision rule version",
      value: decision.ruleVersion,
      source: "training_decision",
    },
  ];
  for (const reason of decision.reasons.slice(0, 4)) {
    evidence.push({
      id: `decision.reason.${reason.code}`,
      label: reason.code,
      value: reason.message,
      source: "training_decision",
    });
  }

  return {
    name: "get_training_decision",
    label: TOOL_LABELS.get_training_decision,
    available: decision.recommendation !== "NO_RECOMMENDATION",
    status:
      decision.status === "INSUFFICIENT_DATA"
        ? "insufficient_data"
        : decision.dataSufficiency.status === "SUFFICIENT"
          ? "ready"
          : "limited",
    data: {
      ...decision,
      authority:
        "Training Decision Engine is authoritative. AI may explain evidence and suggest only allowedAlternatives. Never recommend blockedOptions or override safety.",
    },
    evidence,
    limitations: [
      "AI must preserve recommendation and status from the decision payload.",
      "AI must not invent thresholds or suggest blockedOptions.",
      ...(decision.dataSufficiency.missingInputs.length
        ? [
            `Missing inputs: ${decision.dataSufficiency.missingInputs.join(", ")}`,
          ]
        : []),
    ],
    sources: [
      "training_decision",
      "deterministic_coach",
      "recovery",
      "training_load",
      "data_quality",
    ],
  };
}

export async function runAnalyticsTool(
  name: AnalyticsToolName,
  options: AnalyticsToolOptions = {}
): Promise<AnalyticsToolResult> {
  switch (name) {
    case "get_weekly_performance":
      return weeklyPerformance(options);
    case "get_training_load":
      return trainingLoad();
    case "get_recovery_status":
      return recoveryStatus();
    case "get_personal_baseline":
      return personalBaseline();
    case "get_race_prediction":
      return racePrediction(options);
    case "get_training_plan":
      return trainingPlan(options);
    case "get_coach_recommendation":
      return coachRecommendation();
    case "get_training_decision":
      return trainingDecisionTool();
    default:
      throw new Error(`Unknown analytics tool: ${name}`);
  }
}

export async function runAnalyticsTools(
  names: AnalyticsToolName[],
  options: AnalyticsToolOptions = {}
) {
  const cache = options.cache ?? new Map<string, Promise<unknown>>();
  const results: AnalyticsToolResult[] = [];
  for (const name of [...new Set(names)]) {
    results.push(await runAnalyticsTool(name, { ...options, cache }));
  }
  return results;
}
