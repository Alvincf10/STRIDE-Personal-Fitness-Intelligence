import type { Severity, RuleResult } from "@/types/domain";
import type { WorkoutType } from "@/modules/running-coach/types";

export type CoachEvidence = {
  metric: string;
  value: number | string;
  unit?: string;
  threshold?: number;
};

export type CoachRuleOutput = {
  workoutType: WorkoutType;
  title: string;
  description: string;
  suggestedDistanceKm?: { min: number; max: number };
  suggestedDurationMinutes?: { min: number; max: number };
  suggestedZone?: string;
  severity: Severity;
  dataSufficiency: "sufficient" | "insufficient";
  confidence: "high" | "medium" | "low";
  evidence: CoachEvidence[];
};

export type CoachRuleSpec = {
  ruleId: string;
  ruleVersion: string;
  /** Higher wins when multiple rules fire (FR-034). */
  priority: number;
  /** Safety rules cannot be overridden by lower-priority intensity advice. */
  safety: boolean;
  category: "recovery" | "load" | "volume" | "aerobic" | "schedule" | "default";
  /** Rule IDs this match suppresses when selected as primary. */
  suppressions: string[];
};

export type CoachEvalContext = {
  recoveryStatus: string;
  formScore: number | null;
  formHistorySufficient: boolean;
  zone2Percent: number | null;
  zone2EligibleCount: number;
  ranToday: boolean;
  daysSinceLast: number;
  recentRunCount: number;
  weekday: number;
  volumeRule: RuleResult;
  weeklyBaselineKm: number | null;
  evidence: CoachEvidence[];
};

export type CoachRuleEvaluation = CoachRuleSpec & {
  status: "triggered" | "not_triggered" | "insufficient_data";
  output: CoachRuleOutput | null;
  reason: string;
};

const SPECS: Record<string, CoachRuleSpec> = {
  "COACH-REC-001": {
    ruleId: "COACH-REC-001",
    ruleVersion: "2.0.0",
    priority: 100,
    safety: true,
    category: "recovery",
    suppressions: ["COACH-TEMPO-001", "COACH-LONG-001", "COACH-Z2-001"],
  },
  "COACH-LOAD-001": {
    ruleId: "COACH-LOAD-001",
    ruleVersion: "2.0.0",
    priority: 90,
    safety: true,
    category: "load",
    suppressions: ["COACH-TEMPO-001"],
  },
  "COACH-DONE-001": {
    ruleId: "COACH-DONE-001",
    ruleVersion: "2.0.0",
    priority: 85,
    safety: false,
    category: "schedule",
    suppressions: [
      "COACH-TEMPO-001",
      "COACH-LONG-001",
      "COACH-EASY-001",
      "COACH-EASY-002",
      "COACH-Z2-001",
      "COACH-VOL-001",
    ],
  },
  "COACH-VOL-001": {
    ruleId: "COACH-VOL-001",
    ruleVersion: "2.0.0",
    priority: 70,
    safety: false,
    category: "volume",
    suppressions: ["COACH-TEMPO-001"],
  },
  "COACH-Z2-001": {
    ruleId: "COACH-Z2-001",
    ruleVersion: "2.0.0",
    priority: 60,
    safety: false,
    category: "aerobic",
    suppressions: ["COACH-TEMPO-001"],
  },
  "COACH-EASY-001": {
    ruleId: "COACH-EASY-001",
    ruleVersion: "2.0.0",
    priority: 50,
    safety: false,
    category: "schedule",
    suppressions: [],
  },
  "COACH-LONG-001": {
    ruleId: "COACH-LONG-001",
    ruleVersion: "2.0.0",
    priority: 40,
    safety: false,
    category: "schedule",
    suppressions: [],
  },
  "COACH-TEMPO-001": {
    ruleId: "COACH-TEMPO-001",
    ruleVersion: "2.0.0",
    priority: 30,
    safety: false,
    category: "schedule",
    suppressions: [],
  },
  "COACH-EASY-002": {
    ruleId: "COACH-EASY-002",
    ruleVersion: "2.0.0",
    priority: 10,
    safety: false,
    category: "default",
    suppressions: [],
  },
};

export function listCoachRuleSpecs(): CoachRuleSpec[] {
  return Object.values(SPECS).sort((a, b) => b.priority - a.priority);
}

export function getCoachRuleSpec(ruleId: string): CoachRuleSpec | undefined {
  return SPECS[ruleId];
}

function withSpec(
  ruleId: string,
  status: CoachRuleEvaluation["status"],
  reason: string,
  output: CoachRuleOutput | null
): CoachRuleEvaluation {
  const spec = SPECS[ruleId];
  return { ...spec, status, reason, output };
}

export function evaluateCoachRules(
  ctx: CoachEvalContext
): CoachRuleEvaluation[] {
  const results: CoachRuleEvaluation[] = [];

  // COACH-REC-001 — recovery safety
  if (
    ctx.recoveryStatus === "easier_session" ||
    ctx.recoveryStatus === "attention"
  ) {
    results.push(
      withSpec(
        "COACH-REC-001",
        "triggered",
        "Recovery indicators need protection.",
        {
          workoutType:
            ctx.recoveryStatus === "easier_session" ? "rest" : "recovery",
          title:
            ctx.recoveryStatus === "easier_session"
              ? "Rest or very easy spin"
              : "Keep it easy today",
          description:
            "Recovery indicators need attention relative to your personal baselines. Prefer rest or an easy Zone 2 session.",
          suggestedDistanceKm:
            ctx.recoveryStatus === "easier_session"
              ? undefined
              : { min: 3, max: 6 },
          suggestedDurationMinutes:
            ctx.recoveryStatus === "easier_session"
              ? undefined
              : { min: 20, max: 40 },
          suggestedZone: "Zone 2",
          severity: "medium",
          dataSufficiency: "sufficient",
          confidence: "medium",
          evidence: ctx.evidence,
        }
      )
    );
  } else if (ctx.recoveryStatus === "insufficient_data") {
    results.push(
      withSpec(
        "COACH-REC-001",
        "insufficient_data",
        "Recovery signals incomplete.",
        null
      )
    );
  } else {
    results.push(
      withSpec("COACH-REC-001", "not_triggered", "Recovery looks stable.", null)
    );
  }

  // COACH-LOAD-001 — form fatigue
  if (ctx.formScore != null && ctx.formScore < -12) {
    results.push(
      withSpec(
        "COACH-LOAD-001",
        "triggered",
        "Form deeply negative.",
        {
          workoutType: "recovery",
          title: "Load says ease off",
          description:
            "STRIDE form (chronic − acute) is quite negative. Keep today easy or rest so fatigue can settle.",
          suggestedDistanceKm: { min: 3, max: 6 },
          suggestedDurationMinutes: { min: 20, max: 40 },
          suggestedZone: "Zone 2",
          severity: "medium",
          dataSufficiency: ctx.formHistorySufficient
            ? "sufficient"
            : "insufficient",
          confidence: ctx.formHistorySufficient ? "medium" : "low",
          evidence: ctx.evidence,
        }
      )
    );
  } else if (ctx.formScore == null || !ctx.formHistorySufficient) {
    results.push(
      withSpec(
        "COACH-LOAD-001",
        "insufficient_data",
        "Form history thin or unavailable.",
        null
      )
    );
  } else {
    results.push(
      withSpec("COACH-LOAD-001", "not_triggered", "Form not deeply negative.", null)
    );
  }

  // COACH-DONE-001
  if (ctx.ranToday) {
    results.push(
      withSpec("COACH-DONE-001", "triggered", "Already trained today.", {
        workoutType: "rest",
        title: "You already trained today",
        description:
          "A run is already logged for today. Focus on fueling and sleep unless your plan explicitly stacks sessions.",
        severity: "info",
        dataSufficiency: "sufficient",
        confidence: "high",
        evidence: ctx.evidence,
      })
    );
  } else {
    results.push(
      withSpec("COACH-DONE-001", "not_triggered", "No run logged today.", null)
    );
  }

  // COACH-VOL-001
  if (ctx.volumeRule.status === "triggered") {
    results.push(
      withSpec("COACH-VOL-001", "triggered", "Weekly volume jumped.", {
        workoutType: "easy",
        title: "Easy volume day",
        description:
          "Weekly volume rose past the review threshold versus last week. Keep intensity controlled.",
        suggestedDistanceKm: { min: 4, max: 8 },
        suggestedDurationMinutes: { min: 30, max: 50 },
        suggestedZone: "Zone 2",
        severity: "medium",
        dataSufficiency: "sufficient",
        confidence: "medium",
        evidence: [...ctx.evidence, ...ctx.volumeRule.evidence],
      })
    );
  } else if (ctx.volumeRule.status === "insufficient_data") {
    results.push(
      withSpec(
        "COACH-VOL-001",
        "insufficient_data",
        ctx.volumeRule.explanation,
        null
      )
    );
  } else {
    results.push(
      withSpec("COACH-VOL-001", "not_triggered", "Volume within review band.", null)
    );
  }

  // COACH-Z2-001
  if (
    ctx.zone2Percent != null &&
    ctx.zone2Percent < 35 &&
    ctx.zone2EligibleCount >= 1
  ) {
    results.push(
      withSpec("COACH-Z2-001", "triggered", "Zone 2 share thin.", {
        workoutType: "easy",
        title: "Rebuild Zone 2 share",
        description:
          "Recent zone summaries show limited Zone 2 time. Prioritize conversational aerobic work today.",
        suggestedDistanceKm: { min: 5, max: 9 },
        suggestedDurationMinutes: { min: 35, max: 55 },
        suggestedZone: "Zone 2",
        severity: "low",
        dataSufficiency: "sufficient",
        confidence: "medium",
        evidence: ctx.evidence,
      })
    );
  } else if (ctx.zone2Percent == null) {
    results.push(
      withSpec(
        "COACH-Z2-001",
        "insufficient_data",
        "Zone summaries unavailable.",
        null
      )
    );
  } else {
    results.push(
      withSpec("COACH-Z2-001", "not_triggered", "Zone 2 share adequate.", null)
    );
  }

  // COACH-EASY-001 — return from break
  if (!ctx.ranToday && ctx.daysSinceLast >= 3) {
    results.push(
      withSpec("COACH-EASY-001", "triggered", "Gap since last run.", {
        workoutType: "easy",
        title: "Ease back in",
        description:
          "A few days since the last run. An easy aerobic session rebuilds consistency without stacking load.",
        suggestedDistanceKm: { min: 4, max: 7 },
        suggestedDurationMinutes: { min: 25, max: 45 },
        suggestedZone: "Zone 2",
        severity: "info",
        dataSufficiency: ctx.recentRunCount ? "sufficient" : "insufficient",
        confidence: ctx.recentRunCount ? "medium" : "low",
        evidence: ctx.evidence,
      })
    );
  } else {
    results.push(
      withSpec(
        "COACH-EASY-001",
        "not_triggered",
        "Recent consistency looks fine.",
        null
      )
    );
  }

  // COACH-LONG-001
  if (!ctx.ranToday && (ctx.weekday === 0 || ctx.weekday === 6)) {
    const longTarget =
      ctx.weeklyBaselineKm != null && ctx.weeklyBaselineKm > 0
        ? {
            min: Math.max(8, Number((ctx.weeklyBaselineKm * 0.3).toFixed(1))),
            max: Math.max(10, Number((ctx.weeklyBaselineKm * 0.4).toFixed(1))),
          }
        : { min: 8, max: 12 };
    results.push(
      withSpec("COACH-LONG-001", "triggered", "Weekend long-run window.", {
        workoutType: "long_run",
        title: "Long run window",
        description:
          "Weekend slot favors aerobic endurance. Keep most of the run conversational.",
        suggestedDistanceKm: longTarget,
        suggestedZone: "Zone 2",
        severity: "info",
        dataSufficiency:
          ctx.weeklyBaselineKm != null ? "sufficient" : "insufficient",
        confidence: ctx.weeklyBaselineKm != null ? "medium" : "low",
        evidence: ctx.evidence,
      })
    );
  } else {
    results.push(
      withSpec("COACH-LONG-001", "not_triggered", "Not a weekend long slot.", null)
    );
  }

  // COACH-TEMPO-001
  if (
    !ctx.ranToday &&
    (ctx.weekday === 2 || ctx.weekday === 4) &&
    (ctx.formScore == null || ctx.formScore >= -8)
  ) {
    results.push(
      withSpec("COACH-TEMPO-001", "triggered", "Optional tempo weekday.", {
        workoutType: "tempo",
        title: "Optional tempo stimulus",
        description:
          "Recovery and STRIDE form look stable enough for a short tempo block. Optional, not required.",
        suggestedDistanceKm: { min: 5, max: 9 },
        suggestedDurationMinutes: { min: 30, max: 50 },
        suggestedZone: "Zone 3–4",
        severity: "low",
        dataSufficiency:
          ctx.recoveryStatus === "insufficient_data"
            ? "insufficient"
            : "sufficient",
        confidence: ctx.recoveryStatus === "ok" ? "medium" : "low",
        evidence: ctx.evidence,
      })
    );
  } else {
    results.push(
      withSpec(
        "COACH-TEMPO-001",
        "not_triggered",
        "Tempo preconditions not met.",
        null
      )
    );
  }

  // COACH-EASY-002 default always available as fallback candidate
  results.push(
    withSpec("COACH-EASY-002", "triggered", "Default aerobic day.", {
      workoutType: "easy",
      title: "Steady easy run",
      description:
        "Default aerobic day. Stay mostly in Zone 2 and leave room for the week ahead.",
      suggestedDistanceKm: { min: 5, max: 8 },
      suggestedDurationMinutes: { min: 30, max: 50 },
      suggestedZone: "Zone 2",
      severity: "info",
      dataSufficiency: ctx.recentRunCount >= 3 ? "sufficient" : "insufficient",
      confidence: "medium",
      evidence: ctx.evidence,
    })
  );

  return results;
}

export type ResolvedCoachRecommendation = {
  primary: CoachRuleEvaluation;
  supporting: CoachRuleEvaluation[];
  evaluated: CoachRuleEvaluation[];
};

/**
 * Pick one primary recommendation by priority, apply suppressions (FR-034/035).
 */
export function resolveCoachRecommendation(
  evaluations: CoachRuleEvaluation[]
): ResolvedCoachRecommendation {
  const triggered = evaluations
    .filter((e) => e.status === "triggered" && e.output)
    .sort((a, b) => b.priority - a.priority);

  const primary = triggered[0]!;
  const suppressed = new Set(primary.suppressions);

  const supporting = triggered
    .slice(1)
    .filter((e) => !suppressed.has(e.ruleId) && e.ruleId !== primary.ruleId)
    .slice(0, 3);

  return { primary, supporting, evaluated: evaluations };
}
