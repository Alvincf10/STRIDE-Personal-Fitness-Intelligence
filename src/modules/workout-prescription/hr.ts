import { validateZones, type HrZoneBoundary } from "@/modules/settings/hr-zone-validation";
import { WORKOUT_HR_ZONE_POLICY } from "./policy";
import type { HrPrescription, PrescriptionWorkoutType } from "./types";

export function prescribeHeartRate(
  workoutType: PrescriptionWorkoutType,
  zones: HrZoneBoundary[] | null | undefined
): HrPrescription {
  const policy = WORKOUT_HR_ZONE_POLICY[workoutType];
  const unavailable = (
    reasoningCode: string,
    limitations: string[]
  ): HrPrescription => ({
    available: false,
    zone: null,
    zoneLabel: null,
    minBpm: null,
    maxBpm: null,
    priority: policy.priority,
    source: null,
    reasoningCode,
    limitations,
  });

  if (!zones?.length) {
    return unavailable("hr_zones_missing", [
      "HR zones are not configured.",
      "Pace targets may still be available.",
    ]);
  }

  const validationError = validateZones(zones);
  if (validationError) {
    return unavailable("hr_zones_invalid", [
      validationError,
      "HR target unavailable until zones are valid.",
    ]);
  }

  const zone = zones.find((z) => z.zone === policy.zone);
  if (!zone) {
    return unavailable("hr_zone_not_found", [
      `Configured zones do not include Zone ${policy.zone}.`,
    ]);
  }

  // Recovery may span Z1–Z2 when both exist
  if (workoutType === "recovery") {
    const z1 = zones.find((z) => z.zone === 1);
    const z2 = zones.find((z) => z.zone === 2);
    if (z1 && z2) {
      return {
        available: true,
        zone: 1,
        zoneLabel: `${z1.label}–${z2.label}`,
        minBpm: z1.minBpm,
        maxBpm: z2.maxBpm,
        priority: policy.priority,
        source: "hr_zone_settings",
        reasoningCode: "recovery_z1_z2",
        limitations: [],
      };
    }
  }

  return {
    available: true,
    zone: zone.zone,
    zoneLabel: zone.label,
    minBpm: zone.minBpm,
    maxBpm: zone.maxBpm,
    priority: policy.priority,
    source: "hr_zone_settings",
    reasoningCode: `policy_zone_${zone.zone}`,
    limitations: [],
  };
}
