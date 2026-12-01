/**
 * Deterministic Coach remains the training authority (FR-056–058).
 * AI may explain alternatives but must disclose differences and cannot
 * override safety constraints.
 */

export type CoachAuthorityView = {
  ruleId: string;
  ruleVersion: string;
  priority: number;
  safety: boolean;
  workoutType: string;
  title: string;
  description: string;
  suggestedZone?: string;
  confidence: string;
  dataSufficiency: string;
};

export type CoachConflictDisclosure = {
  hasConflict: boolean;
  severity: "none" | "info" | "warning";
  message: string;
  coach: CoachAuthorityView;
  aiHints: string[];
};

const INTENSITY_HINTS = [
  "tempo",
  "interval",
  "intervals",
  "speed work",
  "speedwork",
  "race pace",
  "hard run",
  "hard session",
  "threshold",
  "vo2",
  "intense",
  "intensity",
  "latihan tempo",
  "interval training",
  "sesi keras",
];

const EASY_HINTS = [
  "rest",
  "recovery",
  "easy",
  "istirahat",
  "pemulihan",
  "mudah",
  "zone 2",
  "zona 2",
];

function mapDecisionWorkout(recommendation?: string): string | null {
  if (!recommendation) return null;
  switch (recommendation) {
    case "REST":
      return "rest";
    case "RECOVERY":
      return "recovery";
    case "EASY_RUN":
      return "easy";
    case "LONG_RUN":
      return "long_run";
    case "TEMPO":
      return "tempo";
    case "INTERVAL":
      return "interval";
    case "CROSS_TRAIN":
      return "easy";
    case "NO_RECOMMENDATION":
      return "rest";
    default:
      return null;
  }
}

function extractCoachFromContextData(
  data: Record<string, unknown> | undefined
): CoachAuthorityView | null {
  const decision = data?.get_training_decision as
    | {
        recommendation?: string;
        status?: string;
        title?: string;
        summary?: string;
        description?: string;
        coachRuleId?: string;
        ruleVersion?: string;
        suggestedZone?: string;
        dataSufficiency?: { status?: string };
        triggeredRules?: Array<{
          ruleId: string;
          priority: number;
          safety: boolean;
        }>;
        blockedOptions?: string[];
      }
    | undefined;

  if (decision?.recommendation) {
    const workoutType =
      mapDecisionWorkout(decision.recommendation) ?? "easy";
    const primary = decision.triggeredRules?.[0];
    return {
      ruleId: decision.coachRuleId ?? primary?.ruleId ?? "DECISION-ENGINE",
      ruleVersion: decision.ruleVersion ?? "1.0.0",
      priority: primary?.priority ?? 0,
      safety:
        Boolean(primary?.safety) ||
        decision.status === "BLOCKED" ||
        decision.status === "INSUFFICIENT_DATA",
      workoutType,
      title: decision.title ?? decision.summary ?? decision.recommendation,
      description: decision.description ?? decision.summary ?? "",
      suggestedZone: decision.suggestedZone,
      confidence:
        decision.dataSufficiency?.status === "SUFFICIENT" ? "medium" : "low",
      dataSufficiency:
        decision.dataSufficiency?.status === "SUFFICIENT"
          ? "sufficient"
          : "insufficient",
    };
  }

  const raw = data?.get_coach_recommendation as
    | {
        ruleId?: string;
        ruleVersion?: string;
        priority?: number;
        safety?: boolean;
        workoutType?: string;
        title?: string;
        description?: string;
        suggestedZone?: string;
        confidence?: string;
        dataSufficiency?: string;
      }
    | undefined;
  if (!raw?.ruleId || !raw.title || !raw.workoutType) return null;
  return {
    ruleId: raw.ruleId,
    ruleVersion: raw.ruleVersion ?? "2.0.0",
    priority: raw.priority ?? 0,
    safety: Boolean(raw.safety),
    workoutType: raw.workoutType,
    title: raw.title,
    description: raw.description ?? "",
    suggestedZone: raw.suggestedZone,
    confidence: raw.confidence ?? "medium",
    dataSufficiency: raw.dataSufficiency ?? "sufficient",
  };
}

function mentions(text: string, keywords: string[]) {
  const lower = text.toLowerCase();
  return keywords.filter((keyword) => lower.includes(keyword));
}

export function buildCoachAuthority(
  contextData: Record<string, unknown> | undefined
): CoachAuthorityView | null {
  return extractCoachFromContextData(contextData);
}

/**
 * Detect when the AI answer appears to push harder than the deterministic Coach.
 */
export function detectCoachConflict(input: {
  coach: CoachAuthorityView | null;
  aiAnswer: string;
  language?: "id" | "en";
}): CoachConflictDisclosure | null {
  if (!input.coach) return null;

  const intensityHints = mentions(input.aiAnswer, INTENSITY_HINTS);
  const easyHints = mentions(input.aiAnswer, EASY_HINTS);
  const coachIsProtective =
    input.coach.safety ||
    ["rest", "recovery", "easy"].includes(input.coach.workoutType);

  const lower = input.aiAnswer.toLowerCase();
  const intensityNegated =
    /\b(bukan|jangan|not|avoid|skip|tanpa|instead of)\b[\s\S]{0,48}\b(tempo|interval|intervals|threshold|intensity|intense|speed work)\b/i.test(
      lower
    ) ||
    /\b(tempo|interval|intervals|threshold|intensity|intense)\b[\s\S]{0,48}\b(bukan|jangan|not|avoid|skip)\b/i.test(
      lower
    );

  const followsCoach =
    /\b(ikuti|follow|respect|deterministic coach|coach safety)\b/i.test(lower);

  const pushesHarder =
    coachIsProtective &&
    intensityHints.length > 0 &&
    !intensityNegated &&
    !(followsCoach && easyHints.length > 0) &&
    (input.coach.workoutType === "rest" ||
      input.coach.workoutType === "recovery" ||
      input.coach.workoutType === "easy");

  const language = input.language ?? "id";
  if (!pushesHarder) {
    return {
      hasConflict: false,
      severity: "info",
      message:
        language === "en"
          ? `Deterministic Coach primary recommendation: ${input.coach.title} (${input.coach.workoutType}). AI may explain, but Coach remains the training authority.`
          : `Rekomendasi utama Deterministic Coach: ${input.coach.title} (${input.coach.workoutType}). AI boleh menjelaskan, tetapi Coach tetap otoritas latihan.`,
      coach: input.coach,
      aiHints: [],
    };
  }

  return {
    hasConflict: true,
    severity: "warning",
    message:
      language === "en"
        ? `AI suggests higher intensity than Deterministic Coach (${input.coach.ruleId}: ${input.coach.title}). Follow Coach safety constraints; treat the AI note as an alternative explanation only.`
        : `AI menyarankan intensitas lebih tinggi daripada Deterministic Coach (${input.coach.ruleId}: ${input.coach.title}). Ikuti batasan aman Coach; anggap catatan AI hanya penjelasan alternatif.`,
    coach: input.coach,
    aiHints: intensityHints,
  };
}
