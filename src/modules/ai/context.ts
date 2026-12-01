import { getOrCreateSettings } from "@/modules/settings/service";
import {
  compactEvidence,
  type EvidenceItem,
} from "@/modules/ai/evidence";
import type {
  AIIntent,
  AnalyticsToolName,
} from "@/modules/ai/intent";
import {
  runAnalyticsTools,
  type AnalyticsToolResult,
  type ToolStatus,
} from "@/modules/ai/tools";
import {
  compactQualitySnapshot,
  getDataQualitySnapshot,
} from "@/modules/data-quality/snapshot";

export const CONTEXT_VERSION = "1.1.0";

export type ContextSufficiency = "sufficient" | "limited" | "insufficient";

export type AIContext = {
  contextVersion: string;
  generatedAt: string;
  timezone: string;
  dateRange: { start: string; end: string; label: string };
  intent: AIIntent;
  dataSufficiency: ContextSufficiency;
  sources: string[];
  limitations: string[];
  evidence: EvidenceItem[];
  data: Record<string, unknown>;
  /** Shared DQ snapshot so AI and UI agree on readiness (FR-009). */
  dataQuality?: ReturnType<typeof compactQualitySnapshot>;
};

export type MergeResult = {
  dataSufficiency: ContextSufficiency;
  sources: string[];
  limitations: string[];
  evidence: EvidenceItem[];
  data: Record<string, unknown>;
};

const SUFFICIENCY_RANK: Record<ContextSufficiency, number> = {
  sufficient: 2,
  limited: 1,
  insufficient: 0,
};

export function mergeToolResults(results: AnalyticsToolResult[]): MergeResult {
  const evidence = compactEvidence(results.flatMap((result) => result.evidence));
  const sources = [...new Set(results.flatMap((result) => result.sources))];
  const limitations = [
    ...new Set(results.flatMap((result) => result.limitations).filter(Boolean)),
  ].slice(0, 10);

  const data: Record<string, unknown> = {};
  for (const result of results) {
    data[result.name] = result.data;
  }

  const statuses = results.map((result) => result.status as ToolStatus);
  let dataSufficiency: ContextSufficiency;
  if (!statuses.length) {
    dataSufficiency = "insufficient";
  } else if (statuses.every((status) => status === "insufficient_data")) {
    dataSufficiency = "insufficient";
  } else if (statuses.every((status) => status === "ready")) {
    dataSufficiency = "sufficient";
  } else {
    // At least one tool has usable data, but something is thin.
    dataSufficiency = "limited";
  }

  return { dataSufficiency, sources, limitations, evidence, data };
}

export function worstSufficiency(
  a: ContextSufficiency,
  b: ContextSufficiency
): ContextSufficiency {
  return SUFFICIENCY_RANK[a] <= SUFFICIENCY_RANK[b] ? a : b;
}

function defaultRange(now: Date) {
  const end = now;
  const start = new Date(now.getTime() - 7 * 86400000);
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    label: "Last 7 days",
  };
}

export async function buildAIContext(params: {
  intent: AIIntent;
  tools: AnalyticsToolName[];
  now?: Date;
  weeksBack?: number;
  periodStart?: Date;
  periodEnd?: Date;
}): Promise<AIContext> {
  const now = params.now ?? new Date();
  const [settings, results, qualitySnapshot] = await Promise.all([
    getOrCreateSettings(),
    runAnalyticsTools(params.tools, {
      now,
      weeksBack: params.weeksBack,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
    }),
    getDataQualitySnapshot({ now }),
  ]);

  const merged = mergeToolResults(results);
  const performance = results.find(
    (result) => result.name === "get_weekly_performance"
  );
  const performanceData = performance?.data as
    | { period?: { start?: string; end?: string } }
    | undefined;

  const dateRange =
    performanceData?.period?.start && performanceData?.period?.end
      ? {
          start: performanceData.period.start,
          end: performanceData.period.end,
          label: "Selected period vs previous 7 days",
        }
      : defaultRange(now);

  const dataQuality = compactQualitySnapshot(qualitySnapshot);
  const qualityLimitations = dataQuality.features
    .filter(
      (f) =>
        f.status === "insufficient" ||
        f.status === "unavailable" ||
        f.status === "invalid" ||
        f.status === "stale"
    )
    .slice(0, 5)
    .map((f) => `${f.featureId}: ${f.explanation}`);

  return {
    contextVersion: CONTEXT_VERSION,
    generatedAt: now.toISOString(),
    timezone: (settings as { timezone?: string }).timezone ?? "Asia/Jakarta",
    dateRange,
    intent: params.intent,
    dataSufficiency: merged.dataSufficiency,
    sources: [...merged.sources, "data_quality_snapshot"],
    limitations: [...new Set([...merged.limitations, ...qualityLimitations])].slice(
      0,
      12
    ),
    evidence: merged.evidence,
    data: {
      ...merged.data,
      data_quality: dataQuality,
    },
    dataQuality,
  };
}

export function contextSummary(context: AIContext) {
  return {
    contextVersion: context.contextVersion,
    generatedAt: context.generatedAt,
    dateRange: context.dateRange,
    intent: context.intent,
    dataSufficiency: context.dataSufficiency,
    sources: context.sources,
    limitations: context.limitations,
    evidenceCount: context.evidence.length,
  };
}

/** Compact, deterministic context payload sent to the model. */
export function serializeContext(context: AIContext): string {
  return JSON.stringify(
    {
      contextVersion: context.contextVersion,
      generatedAt: context.generatedAt,
      timezone: context.timezone,
      dateRange: context.dateRange,
      intent: context.intent,
      dataSufficiency: context.dataSufficiency,
      limitations: context.limitations,
      dataQuality: context.dataQuality,
      evidence: context.evidence.map((item) => ({
        id: item.id,
        label: item.label,
        value: item.value,
        unit: item.unit,
        source: item.source,
      })),
      data: context.data,
    },
    null,
    2
  );
}
