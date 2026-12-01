export {
  computeTrainingDecision,
  getTrainingDecision,
  invalidateTrainingDecisions,
  recalculateTrainingDecision,
} from "./service";
export { resolveTrainingDecision, mapWorkoutToRecommendation } from "./resolve";
export { DECISION_RULE_VERSION, DECISION_THRESHOLDS } from "./thresholds";
export type {
  TrainingDecision,
  TrainingRecommendation,
  DecisionStatus,
  DecisionReason,
  DecisionEvidence,
} from "./types";
