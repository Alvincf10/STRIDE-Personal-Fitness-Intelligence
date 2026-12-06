export {
  PRESCRIPTION_WORKOUT_TYPES,
  type PrescriptionWorkoutType,
  type PacePrescription,
  type HrPrescription,
  type WorkoutPrescription,
  type PaceEvidenceBundle,
  type EligiblePaceSample,
  type PrescriptionSufficiency,
} from "./types";
export {
  WORKOUT_HR_ZONE_POLICY,
  PACE_BAND_POLICY,
  intensityClassFor,
  mapPrescriptionToRecommendation,
  parseWorkoutType,
} from "./policy";
export {
  median,
  trimOutliers,
  isEligiblePaceSample,
  buildPaceAnchors,
  prescribePace,
} from "./pace";
export { prescribeHeartRate } from "./hr";
export {
  PACE_PRESCRIPTION_VERSION,
  buildPaceEvidence,
  getWorkoutPrescription,
  getWorkoutPrescriptionForDecision,
} from "./service";
