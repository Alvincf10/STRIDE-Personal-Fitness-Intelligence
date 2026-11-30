import type { AIContext } from "@/modules/ai/context";

export function makeContext(overrides?: Partial<AIContext>): AIContext {
  return {
    contextVersion: "1.0.0",
    generatedAt: "2026-11-29T00:00:00.000Z",
    timezone: "Asia/Jakarta",
    dateRange: {
      start: "2026-11-23T00:00:00.000Z",
      end: "2026-11-29T23:59:59.999Z",
      label: "Selected period",
    },
    intent: "weekly_review",
    dataSufficiency: "sufficient",
    sources: ["activities", "daily_metrics"],
    limitations: ["Descriptive only."],
    evidence: [
      {
        id: "period.current.distanceKm",
        label: "Current period distance",
        value: 24.6,
        unit: "km",
        source: "weekly_performance",
      },
      {
        id: "period.previous.distanceKm",
        label: "Previous period distance",
        value: 17.6,
        unit: "km",
        source: "weekly_performance",
      },
      {
        id: "period.current.avgPaceSecPerKm",
        label: "Current period average pace",
        value: 330,
        unit: "sec/km",
        source: "weekly_performance",
      },
      {
        id: "zones.zone2Percent",
        label: "Zone 2 share",
        value: 48.2,
        unit: "%",
        source: "hr_zones",
      },
      {
        id: "load.form",
        label: "Form",
        value: -3.2,
        source: "training_load",
      },
      {
        id: "recovery.status",
        label: "Recovery status",
        value: "ok",
        source: "recovery",
      },
    ],
    data: {
      get_weekly_performance: { current: { runCount: 4 } },
      get_training_load: { formScore: -3.2 },
    },
    ...overrides,
  };
}
