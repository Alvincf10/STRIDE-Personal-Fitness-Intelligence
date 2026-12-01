import { z } from "zod";
import { connectMongo } from "@/lib/database/mongoose";
import { Activity, AIPlanProposal } from "@/models";
import { generateValidated } from "@/modules/ai/ai-call";
import { buildAIContext } from "@/modules/ai/context";
import {
  buildPlanRationaleMessages,
  PLAN_NARRATIVE_SCHEMA_TEXT,
  PLAN_PROPOSAL_PROMPT,
} from "@/modules/ai/prompts";
import { getAISettingsView, getResolvedProviderConfig } from "@/modules/ai/settings";
import { AIError, type AILanguage } from "@/modules/ai/types";
import { parseAIJson, scanSafety } from "@/modules/ai/validation";
import { getGoalProgress } from "@/modules/race-goals/service";
import { VOLUME_PROPOSAL_CAP_PERCENT } from "@/modules/recommendations/volume-guards";
import { getRecoveryOverview } from "@/modules/recovery/service";
import { getTrainingLoad } from "@/modules/training-load/service";

export type PlanWorkout = {
  date: string;
  weekday: number;
  type: string;
  title: string;
  distanceKm?: number;
  zone?: string;
};

export type PlanWeek = {
  index: number;
  phase: string;
  weekStart: string;
  weekEnd: string;
  targetVolumeKm: number;
  longRunKm: number;
  workouts: PlanWorkout[];
};

export type PlanChange = {
  date?: string;
  weekIndex?: number;
  field: string;
  from?: string;
  to?: string;
  reason: string;
};

export type SafetyCheck = {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail?: string;
};

export type AdjustmentConstraints = {
  recoveryStatus: string;
  formScore: number | null;
  missedSessions: number;
};

export type PlanAdjustment = {
  plannedWeeklyKm: number;
  proposedWeeklyKm: number;
  changes: PlanChange[];
  proposedWorkouts: Array<
    PlanWorkout & { proposedDistanceKm?: number; proposedType: string; proposedZone?: string }
  >;
  safetyChecks: SafetyCheck[];
  constraints: AdjustmentConstraints;
};

function round(value: number, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

const QUALITY_TYPES = new Set(["tempo", "interval"]);

function volumeMultiplier(constraints: AdjustmentConstraints) {
  if (constraints.recoveryStatus === "easier_session") return 0.7;
  if (constraints.recoveryStatus === "attention") return 0.85;
  if (constraints.formScore != null && constraints.formScore < -12) return 0.75;
  if (constraints.formScore != null && constraints.formScore < -5) return 0.9;
  if (constraints.missedSessions >= 2) return 0.9;
  return 1;
}

export function adjustPlanWeek(
  week: PlanWeek,
  constraints: AdjustmentConstraints
): PlanAdjustment {
  const multiplier = volumeMultiplier(constraints);
  const noIntensity =
    constraints.recoveryStatus === "easier_session" ||
    (constraints.formScore != null && constraints.formScore < -12);

  const reasons: string[] = [];
  if (constraints.recoveryStatus === "easier_session") {
    reasons.push("Recovery status requires an easier session.");
  } else if (constraints.recoveryStatus === "attention") {
    reasons.push("Recovery signals need attention.");
  }
  if (constraints.formScore != null && constraints.formScore < -12) {
    reasons.push(`Form is deeply negative (${constraints.formScore}).`);
  } else if (constraints.formScore != null && constraints.formScore < -5) {
    reasons.push(`Form is slightly negative (${constraints.formScore}).`);
  }
  if (constraints.missedSessions >= 2) {
    reasons.push(`${constraints.missedSessions} planned sessions were missed recently.`);
  }
  const reason = reasons.join(" ") || "Plan already matches current condition.";

  const proposedWorkouts = week.workouts.map((workout) => {
    let proposedDistanceKm = workout.distanceKm;
    let proposedType = workout.type;
    let proposedZone = workout.zone;

    if (multiplier !== 1 && typeof proposedDistanceKm === "number") {
      proposedDistanceKm = round(proposedDistanceKm * multiplier, 1);
    }
    if (noIntensity && QUALITY_TYPES.has(proposedType)) {
      proposedType = "easy";
      proposedZone = "Zone 2";
      if (typeof proposedDistanceKm === "number") {
        proposedDistanceKm = round(proposedDistanceKm * 0.85, 1);
      }
    }
    if (noIntensity && proposedType === "long_run" && typeof proposedDistanceKm === "number") {
      proposedDistanceKm = round(proposedDistanceKm * 0.8, 1);
    }

    return {
      ...workout,
      proposedType,
      proposedZone,
      proposedDistanceKm,
    };
  });

  // No back-to-back quality sessions.
  for (let i = 1; i < proposedWorkouts.length; i++) {
    const prev = proposedWorkouts[i - 1];
    const current = proposedWorkouts[i];
    if (
      QUALITY_TYPES.has(prev.proposedType) &&
      QUALITY_TYPES.has(current.proposedType)
    ) {
      current.proposedType = "easy";
      current.proposedZone = "Zone 2";
      if (typeof current.proposedDistanceKm === "number") {
        current.proposedDistanceKm = round(current.proposedDistanceKm * 0.9, 1);
      }
    }
  }

  const plannedWeeklyKm = round(
    week.workouts.reduce((sum, workout) => sum + (workout.distanceKm ?? 0), 0),
    1
  );
  const proposedWeeklyKm = round(
    proposedWorkouts.reduce(
      (sum, workout) => sum + (workout.proposedDistanceKm ?? 0),
      0
    ),
    1
  );

  const changes: PlanChange[] = [];
  for (let i = 0; i < proposedWorkouts.length; i++) {
    const original = week.workouts[i];
    const proposed = proposedWorkouts[i];
    if (
      typeof original.distanceKm === "number" &&
      typeof proposed.proposedDistanceKm === "number" &&
      original.distanceKm !== proposed.proposedDistanceKm
    ) {
      changes.push({
        date: original.date,
        weekIndex: week.index,
        field: "distanceKm",
        from: String(original.distanceKm),
        to: String(proposed.proposedDistanceKm),
        reason,
      });
    }
    if (original.type !== proposed.proposedType) {
      changes.push({
        date: original.date,
        weekIndex: week.index,
        field: "type",
        from: original.type,
        to: proposed.proposedType,
        reason,
      });
    }
    if (
      (original.zone ?? "") !== (proposed.proposedZone ?? "") &&
      proposed.proposedZone
    ) {
      changes.push({
        date: original.date,
        weekIndex: week.index,
        field: "zone",
        from: original.zone ?? "",
        to: proposed.proposedZone,
        reason,
      });
    }
  }

  return {
    plannedWeeklyKm,
    proposedWeeklyKm,
    changes,
    proposedWorkouts,
    safetyChecks: validateAdjustment({
      plannedWeeklyKm,
      proposedWeeklyKm,
      proposedWorkouts,
      constraints,
    }),
    constraints,
  };
}

export function validateAdjustment(params: {
  plannedWeeklyKm: number;
  proposedWeeklyKm: number;
  proposedWorkouts: Array<{ type: string; proposedType: string; proposedDistanceKm?: number }>;
  constraints: AdjustmentConstraints;
}): SafetyCheck[] {
  const checks: SafetyCheck[] = [];

  const increasePct =
    params.plannedWeeklyKm > 0
      ? ((params.proposedWeeklyKm - params.plannedWeeklyKm) /
          params.plannedWeeklyKm) *
        100
      : 0;
  checks.push({
    id: "volume_increase_cap",
    label: `Weekly volume increase ≤ ${VOLUME_PROPOSAL_CAP_PERCENT}%`,
    status: increasePct <= VOLUME_PROPOSAL_CAP_PERCENT + 0.01 ? "pass" : "fail",
    detail: `${increasePct.toFixed(1)}%`,
  });

  const hasQuality = params.proposedWorkouts.some((workout) =>
    QUALITY_TYPES.has(workout.proposedType)
  );
  if (params.constraints.recoveryStatus === "easier_session") {
    checks.push({
      id: "recovery_no_intensity",
      label: "No intensity while recovery needs easier sessions",
      status: hasQuality ? "fail" : "pass",
    });
  }
  if (params.constraints.formScore != null && params.constraints.formScore < -12) {
    checks.push({
      id: "fatigue_no_intensity",
      label: "No intensity while form is deeply negative",
      status: hasQuality ? "fail" : "pass",
    });
  }

  const longRun = Math.max(
    0,
    ...params.proposedWorkouts.map((workout) =>
      workout.type === "long_run" || workout.proposedType === "long_run"
        ? (workout.proposedDistanceKm ?? 0)
        : 0
    )
  );
  const longRunShare =
    params.proposedWeeklyKm > 0 ? longRun / params.proposedWeeklyKm : 0;
  checks.push({
    id: "long_run_share",
    label: "Long run stays ≤ 45% of weekly volume",
    status: longRunShare <= 0.451 ? "pass" : "warn",
    detail: `${Math.round(longRunShare * 100)}%`,
  });

  const negativeDistance = params.proposedWorkouts.some(
    (workout) =>
      typeof workout.proposedDistanceKm === "number" &&
      workout.proposedDistanceKm < 0.5
  );
  checks.push({
    id: "positive_distance",
    label: "All proposed run distances are valid",
    status: negativeDistance ? "fail" : "pass",
  });

  checks.push({
    id: "user_approval_required",
    label: "Changes require explicit user approval",
    status: "pass",
    detail: "Approval is recorded with an audit trail.",
  });

  return checks;
}

const narrativeSchema = z.object({
  summary: z.string().min(5),
  rationale: z.string().min(10),
});

function deterministicNarrative(adjustment: PlanAdjustment, language: AILanguage) {
  const id =
    adjustment.changes.length > 0
      ? `${adjustment.changes.length} penyesuaian diusulkan untuk minggu target.`
      : "Rencana sudah sesuai dengan kondisi saat ini.";
  const en =
    adjustment.changes.length > 0
      ? `${adjustment.changes.length} adjustment(s) proposed for the target week.`
      : "The plan already matches current condition.";
  return {
    summary: language === "en" ? en : id,
    rationale: [
      language === "en"
        ? `Planned volume ${adjustment.plannedWeeklyKm} km → proposed ${adjustment.proposedWeeklyKm} km.`
        : `Volume rencana ${adjustment.plannedWeeklyKm} km → usulan ${adjustment.proposedWeeklyKm} km.`,
      adjustment.changes.length
        ? language === "en"
          ? "Every change respects recovery and load safety limits and needs your approval."
          : "Setiap perubahan mengikuti batas aman recovery dan beban, serta menunggu persetujuan Anda."
        : language === "en"
          ? "No change is needed right now."
          : "Tidak ada perubahan yang diperlukan saat ini.",
    ].join(" "),
  };
}

/** Proposals older than this are expired before approval (FR-053/055). */
export const PROPOSAL_TTL_HOURS = 48;

export type AdjustmentSnapshot = {
  plannedWeeklyKm: number;
  proposedWeeklyKm: number;
  proposedWorkouts: Array<{
    type: string;
    proposedType: string;
    proposedDistanceKm?: number;
  }>;
  constraints: AdjustmentConstraints;
};

export type SerializedProposal = {
  id: string;
  goalId: string;
  goalTitle: string;
  proposalType: string;
  status: string;
  summary: string;
  rationale: string;
  changes: PlanChange[];
  safetyChecks: SafetyCheck[];
  evidenceIds: string[];
  contextVersion: string;
  promptVersion: string;
  model: string;
  validationErrors: string[];
  expiresAt: string | null;
  generatedAt: string | null;
  decidedAt: string | null;
  createdAt: string | null;
  revalidation?: {
    ok: boolean;
    errors: string[];
    safetyChecks: SafetyCheck[];
  };
};

type ProposalLike = {
  _id: unknown;
  goalId: unknown;
  goalTitle: string;
  proposalType: string;
  status: string;
  summary: string;
  rationale: string;
  changes?: PlanChange[];
  safetyChecks?: SafetyCheck[];
  evidenceIds?: string[];
  contextVersion: string;
  promptVersion: string;
  model: string;
  validationErrors?: string[];
  expiresAt?: Date | null;
  generatedAt?: Date | null;
  decidedAt?: Date | null;
  createdAt?: Date | null;
  adjustmentSnapshot?: AdjustmentSnapshot | null;
};

export function isPendingProposalStatus(status: string): boolean {
  return status === "pending_approval" || status === "proposed";
}

export function serializeProposal(
  proposal: ProposalLike,
  extras?: Partial<Pick<SerializedProposal, "revalidation">>
): SerializedProposal {
  return {
    id: String(proposal._id),
    goalId: String(proposal.goalId),
    goalTitle: proposal.goalTitle,
    proposalType: proposal.proposalType,
    status: proposal.status === "proposed" ? "pending_approval" : proposal.status,
    summary: proposal.summary,
    rationale: proposal.rationale,
    changes: proposal.changes ?? [],
    safetyChecks: proposal.safetyChecks ?? [],
    evidenceIds: proposal.evidenceIds ?? [],
    contextVersion: proposal.contextVersion,
    promptVersion: proposal.promptVersion,
    model: proposal.model,
    validationErrors: proposal.validationErrors ?? [],
    expiresAt: proposal.expiresAt
      ? new Date(proposal.expiresAt).toISOString()
      : null,
    generatedAt: proposal.generatedAt
      ? new Date(proposal.generatedAt).toISOString()
      : null,
    decidedAt: proposal.decidedAt
      ? new Date(proposal.decidedAt).toISOString()
      : null,
    createdAt: proposal.createdAt
      ? new Date(proposal.createdAt).toISOString()
      : null,
    ...extras,
  };
}

/**
 * Re-run deterministic safety checks against current recovery/load (FR-055).
 */
export function revalidateProposalAgainstConstraints(input: {
  snapshot: AdjustmentSnapshot;
  currentConstraints: AdjustmentConstraints;
}): { ok: boolean; errors: string[]; safetyChecks: SafetyCheck[] } {
  const safetyChecks = validateAdjustment({
    plannedWeeklyKm: input.snapshot.plannedWeeklyKm,
    proposedWeeklyKm: input.snapshot.proposedWeeklyKm,
    proposedWorkouts: input.snapshot.proposedWorkouts,
    constraints: input.currentConstraints,
  });
  const failures = safetyChecks.filter((check) => check.status === "fail");
  const errors = failures.map(
    (check) => `${check.label}${check.detail ? ` (${check.detail})` : ""}`
  );

  const recoveryWorsened =
    input.currentConstraints.recoveryStatus === "easier_session" &&
    input.snapshot.constraints.recoveryStatus !== "easier_session";
  if (recoveryWorsened) {
    errors.push(
      "Recovery worsened to easier_session since the proposal was created."
    );
  }

  const formWorsened =
    input.currentConstraints.formScore != null &&
    input.currentConstraints.formScore < -12 &&
    (input.snapshot.constraints.formScore == null ||
      input.snapshot.constraints.formScore >= -12);
  if (formWorsened) {
    errors.push("Form became deeply negative since the proposal was created.");
  }

  return {
    ok: errors.length === 0,
    errors,
    safetyChecks,
  };
}

function dayKey(date: Date | string) {
  return new Date(date).toISOString().slice(0, 10);
}

async function missedSessionsFor(plan: {
  weeks: PlanWeek[];
}): Promise<number> {
  const now = new Date();
  const today = dayKey(now);
  const weekAgo = dayKey(new Date(now.getTime() - 7 * 86400000));
  const plannedPast = plan.weeks
    .flatMap((week) => week.workouts)
    .filter(
      (workout) =>
        workout.date >= weekAgo &&
        workout.date < today &&
        workout.type !== "rest"
    );
  if (!plannedPast.length) return 0;

  const runs = await Activity.find({
    activityType: "running",
    startedAt: { $gte: new Date(now.getTime() - 7 * 86400000) },
  }).lean();
  const runDays = new Set(runs.map((run) => dayKey(run.startedAt)));
  return plannedPast.filter((workout) => !runDays.has(workout.date)).length;
}

export async function createPlanProposal(input: {
  goalId: string;
  language?: AILanguage;
}) {
  await connectMongo();
  const items = await getGoalProgress();
  const item = items.find((row) => String(row.goal._id) === input.goalId);
  if (!item) {
    throw AIErrorNotFound("Goal not found.");
  }
  const plan = item.progress.plan;
  if (!plan || !plan.available) {
    throw AIErrorNotFound(
      "This goal has no active training plan. Add a future race date first.",
      400
    );
  }

  const aiSettings = await getAISettingsView();
  const language = input.language ?? aiSettings.language;
  const now = new Date();
  const today = dayKey(now);
  const targetWeek =
    plan.weeks.find((week) => week.weekEnd >= today) ?? plan.weeks[0];
  if (!targetWeek) {
    throw AIErrorNotFound("No plan week is available to adjust.", 400);
  }

  const [recovery, load, missedSessions] = await Promise.all([
    getRecoveryOverview(),
    getTrainingLoad({ days: 28 }),
    missedSessionsFor(plan as { weeks: PlanWeek[] }),
  ]);

  const adjustment = adjustPlanWeek(targetWeek as PlanWeek, {
    recoveryStatus: recovery.status,
    formScore: load.available ? load.impulseResponse.formScore : null,
    missedSessions,
  });

  const context = await buildAIContext({
    intent: "race_readiness",
    tools: [
      "get_training_plan",
      "get_recovery_status",
      "get_training_load",
      "get_coach_recommendation",
      "get_training_decision",
    ],
  });

  let narrative = deterministicNarrative(adjustment, language);
  let model = "deterministic-fallback";
  try {
    const config = await getResolvedProviderConfig();
    model = config.model;
    const generation = await generateValidated({
      config,
      requestType: "plan_proposal",
      language,
      messages: buildPlanRationaleMessages({
        context,
        constraints: adjustment.safetyChecks.map(
          (check) => `${check.label}: ${check.status}`
        ),
        proposedChanges: adjustment.changes,
        language,
      }),
      schemaText: PLAN_NARRATIVE_SCHEMA_TEXT,
      validate: (text) => {
        const parsed = parseAIJson(text);
        if (!parsed.ok) {
          return { ok: false, data: null, errors: [parsed.error], warnings: [] };
        }
        const result = narrativeSchema.safeParse(parsed.value);
        if (!result.success) {
          return {
            ok: false,
            data: null,
            errors: result.error.issues.map((issue) => issue.message),
            warnings: [],
          };
        }
        const violations = scanSafety(
          `${result.data.summary}\n${result.data.rationale}`
        );
        return {
          ok: violations.length === 0,
          data: result.data,
          errors: violations,
          warnings: [],
        };
      },
      maxTokens: 500,
      temperature: 0.2,
    });
    if (generation.ok) {
      narrative = generation.data;
      model = generation.response.model;
    }
  } catch {
    // Deterministic narrative is the safe fallback.
  }

  const failedChecks = adjustment.safetyChecks.filter(
    (check) => check.status === "fail"
  );
  if (failedChecks.length) {
    throw AIErrorNotFound(
      "The proposed adjustment failed STRIDE safety checks and was not saved.",
      422
    );
  }

  const evidenceIds = context.evidence
    .filter(
      (evidence) =>
        evidence.id.startsWith("plan.") ||
        evidence.id === "recovery.status" ||
        evidence.id === "load.form"
    )
    .map((evidence) => evidence.id)
    .slice(0, 8);

  const expiresAt = new Date(now.getTime() + PROPOSAL_TTL_HOURS * 3600_000);
  const created = await AIPlanProposal.create({
    goalId: item.goal._id,
    goalTitle: item.goal.title,
    proposalType: "adjust_next_week",
    status: "pending_approval",
    summary: narrative.summary,
    rationale: narrative.rationale,
    changes: adjustment.changes,
    safetyChecks: adjustment.safetyChecks,
    evidenceIds,
    contextVersion: context.contextVersion,
    promptVersion: PLAN_PROPOSAL_PROMPT.promptVersion,
    model,
    adjustmentSnapshot: {
      plannedWeeklyKm: adjustment.plannedWeeklyKm,
      proposedWeeklyKm: adjustment.proposedWeeklyKm,
      proposedWorkouts: adjustment.proposedWorkouts.map((workout) => ({
        type: workout.type,
        proposedType: workout.proposedType,
        proposedDistanceKm: workout.proposedDistanceKm,
      })),
      constraints: adjustment.constraints,
    },
    validationErrors: [],
    expiresAt,
    generatedAt: now,
  });

  return serializeProposal(created.toObject() as ProposalLike);
}

function AIErrorNotFound(message: string, status = 404) {
  return new AIError("AI_INVALID_RESPONSE", message, { status });
}

export async function expireStaleProposals(now = new Date()) {
  await connectMongo();
  await AIPlanProposal.updateMany(
    {
      status: { $in: ["pending_approval", "proposed"] },
      expiresAt: { $lte: now },
    },
    {
      $set: {
        status: "expired",
        validationErrors: ["Proposal expired before approval."],
      },
    }
  );
}

export async function listPlanProposals(filter?: {
  goalId?: string;
  status?: string;
}) {
  await connectMongo();
  await expireStaleProposals();
  const query: Record<string, unknown> = {};
  if (filter?.goalId) query.goalId = filter.goalId;
  if (filter?.status) {
    if (filter.status === "pending_approval") {
      query.status = { $in: ["pending_approval", "proposed"] };
    } else {
      query.status = filter.status;
    }
  }
  const proposals = await AIPlanProposal.find(query)
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return proposals.map((proposal) => serializeProposal(proposal as ProposalLike));
}

export async function decidePlanProposal(
  id: string,
  decision: "approved" | "rejected"
) {
  await connectMongo();
  await expireStaleProposals();
  const proposal = await AIPlanProposal.findById(id).lean();
  if (!proposal) return null;

  if (!isPendingProposalStatus(proposal.status)) {
    return serializeProposal(proposal as ProposalLike);
  }

  if (
    proposal.expiresAt &&
    new Date(proposal.expiresAt).getTime() <= Date.now()
  ) {
    const expired = await AIPlanProposal.findByIdAndUpdate(
      id,
      {
        $set: {
          status: "expired",
          validationErrors: ["Proposal expired before approval."],
        },
      },
      { new: true }
    ).lean();
    return expired ? serializeProposal(expired as ProposalLike) : null;
  }

  if (decision === "rejected") {
    const updated = await AIPlanProposal.findByIdAndUpdate(
      id,
      { $set: { status: "rejected", decidedAt: new Date() } },
      { new: true }
    ).lean();
    return updated ? serializeProposal(updated as ProposalLike) : null;
  }

  // FR-055: revalidate against current recovery/load before approval.
  const snapshot = proposal.adjustmentSnapshot as AdjustmentSnapshot | undefined;
  if (!snapshot) {
    const expired = await AIPlanProposal.findByIdAndUpdate(
      id,
      {
        $set: {
          status: "expired",
          validationErrors: [
            "Proposal is missing an adjustment snapshot and cannot be revalidated.",
          ],
        },
      },
      { new: true }
    ).lean();
    return expired
      ? serializeProposal(expired as ProposalLike, {
          revalidation: {
            ok: false,
            errors: [
              "Proposal is missing an adjustment snapshot and cannot be revalidated.",
            ],
            safetyChecks: [],
          },
        })
      : null;
  }

  const [recovery, load, items] = await Promise.all([
    getRecoveryOverview(),
    getTrainingLoad({ days: 28 }),
    getGoalProgress(),
  ]);
  const item = items.find(
    (row) => String(row.goal._id) === String(proposal.goalId)
  );
  const plan = item?.progress.plan;
  const missedSessions = plan
    ? await missedSessionsFor(plan as { weeks: PlanWeek[] })
    : snapshot.constraints.missedSessions;

  const currentConstraints: AdjustmentConstraints = {
    recoveryStatus: recovery.status,
    formScore: load.available ? load.impulseResponse.formScore : null,
    missedSessions,
  };
  const revalidation = revalidateProposalAgainstConstraints({
    snapshot,
    currentConstraints,
  });

  if (!revalidation.ok) {
    await AIPlanProposal.findByIdAndUpdate(id, {
      $set: {
        status: "expired",
        validationErrors: revalidation.errors,
        safetyChecks: revalidation.safetyChecks,
      },
    });
    throw new AIError(
      "AI_INVALID_RESPONSE",
      `Proposal failed revalidation and was expired: ${revalidation.errors.join("; ")}`,
      { status: 409 }
    );
  }

  const updated = await AIPlanProposal.findByIdAndUpdate(
    id,
    {
      $set: {
        status: "approved",
        decidedAt: new Date(),
        safetyChecks: revalidation.safetyChecks,
        validationErrors: [],
      },
    },
    { new: true }
  ).lean();
  return updated
    ? serializeProposal(updated as ProposalLike, { revalidation })
    : null;
}
