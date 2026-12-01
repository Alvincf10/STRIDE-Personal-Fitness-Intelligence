/**
 * Volume guardrails (FR-039).
 *
 * - REVIEW threshold: flags a rapid weekly jump for Coach / recommendations.
 * - PROPOSAL cap: hard limit for AI / plan adjustments requiring approval.
 *
 * These are product guardrails, not medical safety guarantees.
 */
export const VOLUME_REVIEW_THRESHOLD_PERCENT = 20;
export const VOLUME_PROPOSAL_CAP_PERCENT = 10;

export const VOLUME_GUARDRAIL_NOTE =
  "Weekly volume review triggers at +20% vs prior week. Adaptive plan proposals are capped at +10% and still need user approval.";
