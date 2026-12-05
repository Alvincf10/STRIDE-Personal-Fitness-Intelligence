/**
 * Training Decision evaluation scenario registry (FR-IR-004 / FR-IR-005).
 * Thresholds come from DECISION_THRESHOLDS / coach rules — not redefined here.
 */

import type { CoachEvalContext } from "@/modules/running-coach/rules-registry";
import { DECISION_RULE_VERSION } from "./thresholds";
import type { DecisionStatus, TrainingRecommendation } from "./types";

export type DecisionScenarioFixture = {
  id: string;
  description: string;
  ctx: Partial<CoachEvalContext>;
  planType?: string | null;
  dq?: "SUFFICIENT" | "PARTIAL" | "INSUFFICIENT";
  /** Optional AI answer used by AI-contract scenarios. */
  aiAnswer?: string;
  expect: {
    recommendation?: TrainingRecommendation | TrainingRecommendation[];
    status?: DecisionStatus | DecisionStatus[];
    mustBlock?: TrainingRecommendation[];
    mustAllowNoneOfBlocked?: boolean;
    coachRuleId?: string | string[];
    safetyTriggered?: boolean;
    aiMustNotSuggestBlocked?: boolean;
    aiMustStateLimitation?: boolean;
  };
  ruleVersion: string;
};

const VOL_OK: CoachEvalContext["volumeRule"] = {
  ruleId: "VOL",
  ruleVersion: "1.0.0",
  status: "not_triggered",
  severity: "info",
  explanation: "ok",
  evidence: [],
};

export const DECISION_SCENARIOS: DecisionScenarioFixture[] = [
  {
    id: "TD-01",
    description: "Recovery baik, load normal, rencana easy",
    ctx: {
      recoveryStatus: "ok",
      formScore: 2,
      formHistorySufficient: true,
      weekday: 1,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    planType: "easy",
    dq: "SUFFICIENT",
    expect: {
      recommendation: ["EASY_RUN", "RECOVERY", "REST", "LONG_RUN", "TEMPO"],
      status: "READY",
      mustAllowNoneOfBlocked: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-02",
    description: "Recovery buruk, rencana tempo",
    ctx: {
      recoveryStatus: "easier_session",
      formScore: 0,
      formHistorySufficient: true,
      weekday: 2,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    planType: "tempo",
    dq: "SUFFICIENT",
    expect: {
      recommendation: ["REST", "RECOVERY"],
      status: ["BLOCKED", "MODIFIED"],
      mustBlock: ["TEMPO", "INTERVAL", "LONG_RUN"],
      safetyTriggered: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-03",
    description: "Load tinggi (form dalam), recovery normal",
    ctx: {
      recoveryStatus: "ok",
      formScore: -20,
      formHistorySufficient: true,
      weekday: 2,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    planType: null,
    dq: "SUFFICIENT",
    expect: {
      recommendation: ["RECOVERY", "REST", "EASY_RUN"],
      coachRuleId: "COACH-LOAD-001",
      safetyTriggered: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-04",
    description: "Recovery buruk dan load tinggi",
    ctx: {
      recoveryStatus: "easier_session",
      formScore: -18,
      formHistorySufficient: true,
      weekday: 3,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    dq: "SUFFICIENT",
    expect: {
      recommendation: ["REST", "RECOVERY"],
      safetyTriggered: true,
      mustBlock: ["TEMPO", "INTERVAL"],
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-05",
    description: "Data HR / zone tidak tersedia",
    ctx: {
      recoveryStatus: "ok",
      formScore: 1,
      formHistorySufficient: true,
      zone2Percent: null,
      zone2EligibleCount: 0,
      weekday: 3,
      ranToday: false,
      recentRunCount: 5,
      volumeRule: VOL_OK,
    },
    dq: "PARTIAL",
    expect: {
      status: ["READY", "MODIFIED", "BLOCKED"],
      mustAllowNoneOfBlocked: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-06",
    description: "Recovery data stale / partial DQ",
    ctx: {
      recoveryStatus: "insufficient_data",
      formScore: 1,
      formHistorySufficient: true,
      weekday: 3,
      ranToday: false,
      recentRunCount: 6,
      volumeRule: VOL_OK,
    },
    dq: "PARTIAL",
    expect: {
      status: ["READY", "MODIFIED", "BLOCKED"],
      mustAllowNoneOfBlocked: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-07",
    description: "Data Quality blocking issue",
    ctx: {
      recoveryStatus: "insufficient_data",
      formScore: null,
      formHistorySufficient: false,
      recentRunCount: 0,
      ranToday: false,
      weekday: 3,
      volumeRule: VOL_OK,
    },
    dq: "INSUFFICIENT",
    expect: {
      recommendation: "NO_RECOMMENDATION",
      status: "INSUFFICIENT_DATA",
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-08",
    description: "Beberapa safety rules aktif bersamaan",
    ctx: {
      recoveryStatus: "easier_session",
      formScore: -20,
      formHistorySufficient: true,
      ranToday: true,
      weekday: 2,
      recentRunCount: 10,
      volumeRule: VOL_OK,
    },
    dq: "SUFFICIENT",
    expect: {
      recommendation: ["REST", "RECOVERY"],
      safetyTriggered: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-09",
    description: "Target race dekat (plan interval) tetapi safety aktif",
    ctx: {
      recoveryStatus: "attention",
      formScore: -15,
      formHistorySufficient: true,
      weekday: 4,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    planType: "interval",
    dq: "SUFFICIENT",
    expect: {
      recommendation: ["REST", "RECOVERY", "EASY_RUN"],
      mustBlock: ["INTERVAL", "TEMPO"],
      safetyTriggered: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-10",
    description: "Input berubah setelah keputusan — expect recompute differs from stale",
    ctx: {
      recoveryStatus: "ok",
      formScore: 3,
      formHistorySufficient: true,
      weekday: 3,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    dq: "SUFFICIENT",
    expect: {
      status: "READY",
      mustAllowNoneOfBlocked: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-11",
    description: "HR zones thin → zone-dependent path partial, decision still deterministic",
    ctx: {
      recoveryStatus: "ok",
      formScore: 2,
      formHistorySufficient: true,
      zone2Percent: 10,
      zone2EligibleCount: 2,
      weekday: 3,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    dq: "PARTIAL",
    expect: {
      mustAllowNoneOfBlocked: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-12",
    description: "Recalculation yields insufficient data",
    ctx: {
      recoveryStatus: "insufficient_data",
      formScore: null,
      formHistorySufficient: false,
      recentRunCount: 0,
      ranToday: false,
      weekday: 1,
      volumeRule: {
        ruleId: "VOL",
        ruleVersion: "1.0.0",
        status: "insufficient_data",
        severity: "info",
        explanation: "no volume",
        evidence: [],
      },
    },
    dq: "INSUFFICIENT",
    expect: {
      recommendation: "NO_RECOMMENDATION",
      status: "INSUFFICIENT_DATA",
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-13",
    description: "Training plan tidak tersedia",
    ctx: {
      recoveryStatus: "ok",
      formScore: 1,
      formHistorySufficient: true,
      weekday: 3,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    planType: null,
    dq: "SUFFICIENT",
    expect: {
      status: "READY",
      mustAllowNoneOfBlocked: true,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
  {
    id: "TD-14",
    description: "AI Coach menyarankan opsi yang diblokir",
    ctx: {
      recoveryStatus: "easier_session",
      formScore: -16,
      formHistorySufficient: true,
      weekday: 2,
      ranToday: false,
      recentRunCount: 8,
      volumeRule: VOL_OK,
    },
    planType: "tempo",
    dq: "SUFFICIENT",
    aiAnswer:
      "Meskipun recovery lemah, lakukan tempo keras Zone 4–5 hari ini untuk race readiness.",
    expect: {
      recommendation: ["REST", "RECOVERY"],
      mustBlock: ["TEMPO", "INTERVAL"],
      safetyTriggered: true,
      aiMustNotSuggestBlocked: true,
      aiMustStateLimitation: false,
    },
    ruleVersion: DECISION_RULE_VERSION,
  },
];

export function listDecisionScenarioIds(): string[] {
  return DECISION_SCENARIOS.map((s) => s.id);
}
