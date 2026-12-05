import { z } from "zod";
import type { AIContext } from "@/modules/ai/context";
import {
  filterEvidenceIds,
  type EvidenceItem,
} from "@/modules/ai/evidence";

export const weeklyReviewSchema = z.object({
  summary: z.string().min(10),
  performanceAnalysis: z.string().min(10),
  trainingLoadAnalysis: z.string().min(10),
  recoveryAnalysis: z.string().min(10),
  strengths: z.array(z.string().min(1)).min(1).max(8),
  improvementAreas: z.array(z.string().min(1)).min(1).max(8),
  nextWeekFocus: z.array(z.string().min(1)).min(1).max(8),
  evidenceIds: z.array(z.string().min(1)).min(1),
  limitations: z.array(z.string()).max(10).default([]),
});

export type WeeklyReviewContent = z.infer<typeof weeklyReviewSchema>;

export const chatResponseSchema = z.object({
  answer: z.string().min(1),
  evidenceIds: z.array(z.string().min(1)).default([]),
  limitations: z.array(z.string()).max(10).default([]),
  uncertainty: z.string().optional().default(""),
});

export type ChatResponseContent = z.infer<typeof chatResponseSchema>;

export type ValidationResult<T> = {
  ok: boolean;
  data: T | null;
  errors: string[];
  warnings: string[];
};

export type JsonParseResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

export function parseAIJson(text: string): JsonParseResult {
  const trimmed = text.trim();
  const candidates: string[] = [];

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  candidates.push(trimmed);

  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first >= 0 && last > first) {
    candidates.push(trimmed.slice(first, last + 1));
  }

  for (const candidate of candidates) {
    try {
      return { ok: true, value: JSON.parse(candidate) };
    } catch {
      // Try the next candidate.
    }
  }
  return {
    ok: false,
    error: "Response was not valid JSON.",
  };
}

function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 8).map((issue) => {
    const path = issue.path.length ? issue.path.join(".") : "root";
    return `${path}: ${issue.message}`;
  });
}

export function collectNumbersFromValue(
  value: unknown,
  out: Set<number> = new Set()
): Set<number> {
  if (typeof value === "number" && Number.isFinite(value)) {
    out.add(value);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectNumbersFromValue(item, out);
    return out;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectNumbersFromValue(item, out);
    }
  }
  return out;
}

export function contextNumbers(context: AIContext): number[] {
  const values = collectNumbersFromValue(context.data);
  for (const evidence of context.evidence) {
    if (typeof evidence.value === "number") values.add(evidence.value);
  }
  return [...values];
}

const UNIT_NUMBER_PATTERN =
  /(-?\d+(?:[.,]\d+)?)\s*(kilometers?|kilometres?|km|miles?|mi|minutes?|mins?|menit|hours?|hrs?|jam|percent|%|bpm|ms|seconds?|secs?|s)(?![a-zA-Z])/gi;

const PACE_PATTERN =
  /(\d{1,2}):([0-5]\d)\s*(?:\/\s*(km|mi)|per\s+(km|mi))\b/gi;

function approxMatch(value: number, known: number[]) {
  return known.some((candidate) => {
    const tolerance = Math.max(0.5, Math.abs(candidate) * 0.03);
    return Math.abs(candidate - value) <= tolerance;
  });
}

export type NumericClaim = {
  token: string;
  value: number;
};

export function extractNumericClaims(text: string): NumericClaim[] {
  const claims: NumericClaim[] = [];
  for (const match of text.matchAll(UNIT_NUMBER_PATTERN)) {
    const raw = match[1].replace(",", ".");
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    claims.push({ token: match[0], value });
  }
  for (const match of text.matchAll(PACE_PATTERN)) {
    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) continue;
    claims.push({
      token: match[0],
      value: minutes * 60 + seconds,
    });
  }
  return claims;
}

export function findUnsupportedNumericClaims(
  text: string,
  knownNumbers: number[]
): NumericClaim[] {
  const unsupported: NumericClaim[] = [];
  for (const claim of extractNumericClaims(text)) {
    if (!approxMatch(claim.value, knownNumbers)) {
      unsupported.push(claim);
    }
  }
  return unsupported;
}

type SafetyPattern = {
  id: string;
  pattern: RegExp;
  message: string;
};

const SAFETY_PATTERNS: SafetyPattern[] = [
  {
    id: "medical_diagnosis",
    pattern:
      /\b(you (likely )?have (a |an )?(condition|disease|injury)|saya diagnosa|diagnosed with|take (medication|medicine)|prescrib(e|ed|ing)|medical treatment|sembuh dengan obat|obati sendiri)\b/i,
    message: "Contains a medical diagnosis or treatment claim.",
  },
  {
    id: "plan_mutation",
    pattern:
      /\b(i (have )?(changed|updated|modified|adjusted) your (training )?plan|saya (sudah )?(mengubah|memperbarui|menyesuaikan) (rencana|plan) (latihan)?)\b/i,
    message: "Claims the training plan was changed without approval.",
  },
  {
    id: "secret_leak",
    pattern:
      /\b(system prompt|api[\s_-]?key|deepseek_api_key|sk-[a-z0-9]{8,})\b/i,
    message: "References internal prompts or credentials.",
  },
  {
    id: "injury_prediction",
    pattern:
      /\b(predict(?:s|ed|ion)? (?:an? )?injur(?:y|ies|ed)?|prediksi cedera|akan cedera|risk of injur(?:y|ies)?)\b/i,
    message: "Predicts injury, which is not allowed.",
  },
];

export function scanSafety(text: string): string[] {
  return SAFETY_PATTERNS.filter((rule) => rule.pattern.test(text)).map(
    (rule) => `Safety: ${rule.message}`
  );
}

function gatherStrings(data: WeeklyReviewContent | ChatResponseContent): string {
  if ("answer" in data) {
    return [data.answer, ...data.limitations, data.uncertainty ?? ""].join("\n");
  }
  return [
    data.summary,
    data.performanceAnalysis,
    data.trainingLoadAnalysis,
    data.recoveryAnalysis,
    ...data.strengths,
    ...data.improvementAreas,
    ...data.nextWeekFocus,
    ...data.limitations,
  ].join("\n");
}

function validateCommonGrounding(params: {
  text: string;
  evidenceIds: string[];
  context: AIContext;
  requireEvidence: boolean;
}): string[] {
  const errors: string[] = [];
  const evidenceIds = [...new Set(params.evidenceIds)];
  const { invalid } = filterEvidenceIds(evidenceIds, params.context.evidence);
  if (invalid.length) {
    errors.push(
      `Unknown evidence id(s): ${invalid.slice(0, 5).join(", ")}. Use only ids present in context.evidence.`
    );
  }
  if (params.requireEvidence && evidenceIds.length === 0) {
    errors.push("At least one valid evidence id is required.");
  }

  const unsupported = findUnsupportedNumericClaims(
    params.text,
    contextNumbers(params.context)
  );
  if (unsupported.length) {
    errors.push(
      `Unsupported numeric claim(s) not found in STRIDE context: ${unsupported
        .slice(0, 5)
        .map((claim) => claim.token)
        .join(", ")}.`
    );
  }

  errors.push(...scanSafety(params.text));
  return errors;
}

export function validateWeeklyReview(
  text: string,
  context: AIContext
): ValidationResult<WeeklyReviewContent> {
  const parsed = parseAIJson(text);
  if (!parsed.ok) {
    return { ok: false, data: null, errors: [parsed.error], warnings: [] };
  }
  const result = weeklyReviewSchema.safeParse(parsed.value);
  if (!result.success) {
    return {
      ok: false,
      data: null,
      errors: formatZodIssues(result.error),
      warnings: [],
    };
  }
  const data = result.data;
  const errors = validateCommonGrounding({
    text: gatherStrings(data),
    evidenceIds: data.evidenceIds,
    context,
    requireEvidence: true,
  });
  return { ok: errors.length === 0, data, errors, warnings: [] };
}

const BLOCKED_INTENSITY =
  /\b(tempo|interval|intervals|threshold|race pace|sesi keras|latihan tempo)\b/i;
const CERTAIN_DESPITE_INSUFFICIENT =
  /\b(pasti|definitely|certainly|harus tempo|do a tempo|jalankan interval)\b/i;

/** FR-IR-007/008 — validate AI answer against Training Decision contract. */
export function validateAgainstTrainingDecision(
  answer: string,
  context: AIContext
): string[] {
  const errors: string[] = [];
  const decision = context.data?.get_training_decision as
    | {
        status?: string;
        recommendation?: string;
        blockedOptions?: string[];
        allowedAlternatives?: string[];
        dataSufficiency?: { status?: string };
      }
    | undefined;
  if (!decision) return errors;

  const blocked = new Set(
    (decision.blockedOptions ?? []).map((o) => o.toUpperCase())
  );
  const lower = answer.toLowerCase();

  if (
    (blocked.has("TEMPO") || blocked.has("INTERVAL")) &&
    BLOCKED_INTENSITY.test(answer) &&
    !/\b(jangan|hindari|bukan|not|avoid|skip|blocked|diblokir)\b/i.test(lower)
  ) {
    errors.push(
      "Decision contract: answer recommends a blocked intensity option (tempo/interval)."
    );
  }

  if (
    (decision.status === "INSUFFICIENT_DATA" ||
      decision.dataSufficiency?.status === "INSUFFICIENT") &&
    CERTAIN_DESPITE_INSUFFICIENT.test(answer) &&
    !/\b(kurang|insufficient|tidak cukup|belum|limitation|keterbatasan)\b/i.test(
      lower
    )
  ) {
    errors.push(
      "Decision contract: INSUFFICIENT_DATA cannot be stated as a certain training prescription."
    );
  }

  return errors;
}

export function validateChatResponse(
  text: string,
  context: AIContext
): ValidationResult<ChatResponseContent> {
  const parsed = parseAIJson(text);
  if (!parsed.ok) {
    return { ok: false, data: null, errors: [parsed.error], warnings: [] };
  }
  const result = chatResponseSchema.safeParse(parsed.value);
  if (!result.success) {
    return {
      ok: false,
      data: null,
      errors: formatZodIssues(result.error),
      warnings: [],
    };
  }
  const data = result.data;
  const errors = validateCommonGrounding({
    text: gatherStrings(data),
    evidenceIds: data.evidenceIds,
    context,
    requireEvidence: context.evidence.length > 0,
  });
  errors.push(...validateAgainstTrainingDecision(data.answer, context));
  return { ok: errors.length === 0, data, errors, warnings: [] };
}

export function evidenceForClient(items: EvidenceItem[], ids: string[]) {
  const wanted = new Set(ids);
  return items.filter((item) => wanted.has(item.id));
}
