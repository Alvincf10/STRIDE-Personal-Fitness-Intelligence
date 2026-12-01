import { connectMongo } from "@/lib/database/mongoose";
import { AIAnalysisReport } from "@/models";
import type { EvidenceSnapshot } from "@/models/EvidenceSnapshot";
import { getCalculationEngineVersion } from "@/modules/calculation-engine";
import { buildAIContext, type AIContext } from "@/modules/ai/context";
import { generateValidated } from "@/modules/ai/ai-call";
import { buildDeterministicWeeklyReview } from "@/modules/ai/fallback";
import {
  buildWeeklyReviewMessages,
  WEEKLY_REVIEW_PROMPT,
  WEEKLY_REVIEW_SCHEMA_TEXT,
} from "@/modules/ai/prompts";
import { getResolvedProviderConfig, getAISettingsView } from "@/modules/ai/settings";
import { AIError, toAIError, type AILanguage } from "@/modules/ai/types";
import {
  validateWeeklyReview,
  type WeeklyReviewContent,
} from "@/modules/ai/validation";
import { buildProvenanceSnapshot } from "@/modules/provenance/build";
import type { ProvenanceSnapshot } from "@/modules/provenance/types";
import { CALCULATION_VERSIONS } from "@/modules/calculation-engine/versions";

export type WeeklyReviewResult = {
  report: SerializedReport;
  cached: boolean;
  fallback: boolean;
  validationErrors: string[];
};

type ReportLike = {
  _id: unknown;
  reportType: string;
  periodStart: Date | string;
  periodEnd: Date | string;
  content: unknown;
  evidenceIds?: string[];
  evidence?: EvidenceSnapshot[];
  contextVersion: string;
  promptVersion: string;
  model: string;
  provider: string;
  language: string;
  status: string;
  validationErrors?: string[];
  calculationEngineVersion?: string | null;
  provenance?: ProvenanceSnapshot | null;
  createdAt?: Date;
};

export type SerializedReport = {
  id: string;
  reportType: string;
  periodStart: string;
  periodEnd: string;
  content: unknown;
  evidenceIds: string[];
  evidence: EvidenceSnapshot[];
  contextVersion: string;
  promptVersion: string;
  model: string;
  provider: string;
  language: string;
  status: string;
  validationErrors: string[];
  calculationEngineVersion: string | null;
  provenance: ProvenanceSnapshot | null;
  createdAt: string | null;
};

export function serializeReport(report: ReportLike): SerializedReport {
  return {
    id: String(report._id),
    reportType: report.reportType,
    periodStart: new Date(report.periodStart).toISOString(),
    periodEnd: new Date(report.periodEnd).toISOString(),
    content: report.content,
    evidenceIds: report.evidenceIds ?? [],
    evidence: report.evidence ?? [],
    contextVersion: report.contextVersion,
    promptVersion: report.promptVersion,
    model: report.model,
    provider: report.provider,
    language: report.language,
    status: report.status,
    validationErrors: report.validationErrors ?? [],
    calculationEngineVersion: report.calculationEngineVersion ?? null,
    provenance: report.provenance ?? null,
    createdAt: report.createdAt ? new Date(report.createdAt).toISOString() : null,
  };
}

function startOfUtcDay(date: Date) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function endOfUtcDay(date: Date) {
  const d = new Date(date);
  d.setUTCHours(23, 59, 59, 999);
  return d;
}

export type WeeklyPeriod = { start: Date; end: Date };

export function normalizeWeeklyPeriod(input?: {
  start?: string | Date;
  end?: string | Date;
  now?: Date;
}): WeeklyPeriod {
  const now = input?.now ?? new Date();
  const endDate = input?.end ? new Date(input.end) : now;
  if (Number.isNaN(endDate.getTime())) {
    throw new AIError("AI_INVALID_RESPONSE", "Invalid period end.", {
      status: 400,
    });
  }
  const startDate = input?.start
    ? new Date(input.start)
    : new Date(endDate.getTime() - 6 * 86400000);
  if (Number.isNaN(startDate.getTime())) {
    throw new AIError("AI_INVALID_RESPONSE", "Invalid period start.", {
      status: 400,
    });
  }

  let start = startOfUtcDay(startDate);
  const end = endOfUtcDay(endDate);

  if (start.getTime() > end.getTime()) {
    throw new AIError(
      "AI_INVALID_RESPONSE",
      "Period start must be before period end.",
      { status: 400 }
    );
  }
  const maxStart = startOfUtcDay(new Date(end.getTime() - 13 * 86400000));
  if (start.getTime() < maxStart.getTime()) {
    start = maxStart;
  }
  return { start, end };
}

const WEEKLY_REVIEW_TOOLS = [
  "get_weekly_performance",
  "get_training_load",
  "get_recovery_status",
  "get_personal_baseline",
  "get_coach_recommendation",
  "get_training_decision",
] as const;

export async function generateWeeklyReview(input?: {
  start?: string | Date;
  end?: string | Date;
  force?: boolean;
  language?: AILanguage;
}): Promise<WeeklyReviewResult> {
  await connectMongo();
  const period = normalizeWeeklyPeriod({
    start: input?.start,
    end: input?.end,
  });

  if (!input?.force) {
    const existing = await AIAnalysisReport.findOne({
      reportType: "weekly_review",
      periodStart: period.start,
      periodEnd: period.end,
      status: { $in: ["ready", "fallback"] },
    })
      .sort({ createdAt: -1 })
      .lean();
    if (existing) {
      return {
        report: serializeReport(existing as ReportLike),
        cached: true,
        fallback: existing.status === "fallback",
        validationErrors: existing.validationErrors ?? [],
      };
    }
  }

  const aiSettings = await getAISettingsView();
  const language = input?.language ?? aiSettings.language;
  const context = await buildAIContext({
    intent: "weekly_review",
    tools: [...WEEKLY_REVIEW_TOOLS],
    periodStart: period.start,
    periodEnd: period.end,
  });

  const recovery = context.data.get_recovery_status as
    | { latestDate?: string | null }
    | undefined;
  if (recovery?.latestDate) {
    const latest = new Date(recovery.latestDate);
    if (latest < period.start || latest > period.end) {
      context.limitations.push(
        "Recovery status reflects the latest available health day, which is outside the selected period."
      );
    }
  }

  let content: WeeklyReviewContent | null = null;
  let status: "ready" | "fallback" = "fallback";
  let model = "deterministic-fallback";
  let provider = "none";
  let validationErrors: string[] = [];

  if (context.evidence.length === 0) {
    validationErrors = [
      "No STRIDE evidence was available for the selected period.",
    ];
  } else {
    try {
      const config = await getResolvedProviderConfig();
      model = config.model;
      provider = config.provider;
      const generation = await generateValidated<WeeklyReviewContent>({
        config,
        requestType: "weekly_review",
        language,
        messages: buildWeeklyReviewMessages(context, language),
        schemaText: WEEKLY_REVIEW_SCHEMA_TEXT,
        validate: (text) => validateWeeklyReview(text, context),
        maxTokens: 1800,
        temperature: 0.25,
      });
      if (generation.ok) {
        content = generation.data;
        status = "ready";
        model = generation.response.model;
        provider = generation.response.provider;
      } else {
        validationErrors = generation.errors;
        if (generation.lastResponse) {
          model = generation.lastResponse.model;
        }
      }
    } catch (error) {
      const aiError = toAIError(error);
      validationErrors = [aiError.message];
    }
  }

  if (!content) {
    content = buildDeterministicWeeklyReview(context, language);
    status = "fallback";
  }

  const citedEvidence = content.evidenceIds
    .map((id) => context.evidence.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => item != null)
    .map((item) => ({
      id: item.id,
      label: item.label,
      value: item.value,
      unit: item.unit,
      source: item.source,
      observedAt: item.observedAt,
      detail: item.detail,
    }));

  const load = context.data.get_training_load as
    | {
        formScore?: number | null;
        load7d?: number | null;
        available?: boolean;
      }
    | undefined;
  const performance = context.data.get_weekly_performance as
    | {
        current?: {
          distanceKm?: number | null;
          runCount?: number | null;
        };
      }
    | undefined;

  const provenance = await buildProvenanceSnapshot({
    period: {
      start: period.start.toISOString(),
      end: period.end.toISOString(),
      label: context.dateRange.label,
    },
    metrics: [
      {
        metricId: "form",
        value: load?.formScore ?? null,
        calculationVersion: CALCULATION_VERSIONS.form,
        dataSufficiency: load?.available ? "sufficient" : "insufficient",
      },
      {
        metricId: "estimated_load",
        value: load?.load7d ?? null,
        unit: "edwards_load",
        calculationVersion: CALCULATION_VERSIONS.estimated_load,
      },
      {
        metricId: "weekly_distance_km",
        value: performance?.current?.distanceKm ?? null,
        unit: "km",
        calculationVersion: getCalculationEngineVersion(),
      },
      {
        metricId: "weekly_run_count",
        value: performance?.current?.runCount ?? null,
        calculationVersion: getCalculationEngineVersion(),
      },
    ],
  });

  const created = await AIAnalysisReport.create({
    reportType: "weekly_review",
    periodStart: period.start,
    periodEnd: period.end,
    content,
    evidenceIds: content.evidenceIds,
    evidence: citedEvidence,
    contextVersion: context.contextVersion,
    promptVersion: WEEKLY_REVIEW_PROMPT.promptVersion,
    model,
    provider,
    language,
    status,
    validationErrors,
    calculationEngineVersion: provenance.calculationEngineVersion,
    provenance,
  });

  return {
    report: serializeReport(created.toObject() as ReportLike),
    cached: false,
    fallback: status === "fallback",
    validationErrors,
  };
}

export async function listWeeklyReviews(limit = 20): Promise<SerializedReport[]> {
  await connectMongo();
  const reports = await AIAnalysisReport.find({ reportType: "weekly_review" })
    .sort({ periodEnd: -1, createdAt: -1 })
    .limit(Math.min(100, Math.max(1, limit)))
    .lean();
  return reports.map((report) => serializeReport(report as ReportLike));
}

export async function getWeeklyReview(id: string): Promise<SerializedReport | null> {
  await connectMongo();
  const report = await AIAnalysisReport.findById(id).lean();
  if (!report) return null;
  return serializeReport(report as ReportLike);
}

export async function deleteWeeklyReview(id: string) {
  await connectMongo();
  return AIAnalysisReport.findByIdAndDelete(id).lean();
}

export type { AIContext };
