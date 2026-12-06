export {
  computeTrainingDecision,
  ensureTrainingDecisionIndexes,
  getTrainingDecision,
  invalidateTrainingDecisions,
  listTrainingDecisionHistory,
  recalculateTrainingDecision,
  recordDecisionOutcome,
  type DecisionOutcomeStatus,
} from "./service";
export { resolveTrainingDecision, mapWorkoutToRecommendation } from "./resolve";
export { DECISION_RULE_VERSION, DECISION_THRESHOLDS } from "./thresholds";
export {
  DECISION_SCENARIOS,
  listDecisionScenarioIds,
} from "./scenarios";
export type {
  TrainingDecision,
  TrainingRecommendation,
  DecisionStatus,
  DecisionReason,
  DecisionEvidence,
} from "./types";
