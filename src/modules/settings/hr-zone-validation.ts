/**
 * Shared HR zone boundary validation (Settings UI + replaceHrZones).
 * Domain rules only — no physiological invention.
 */

export type HrZoneBoundary = {
  zone: number;
  minBpm: number;
  maxBpm: number;
  label: string;
};

export function validateZones(zones: HrZoneBoundary[]): string | null {
  if (zones.length === 0) return "At least one zone is required";
  const ordered = [...zones].sort((a, b) => a.zone - b.zone);
  for (let i = 0; i < ordered.length; i++) {
    const z = ordered[i];
    if (
      !Number.isFinite(z.minBpm) ||
      !Number.isFinite(z.maxBpm) ||
      !Number.isInteger(z.minBpm) ||
      !Number.isInteger(z.maxBpm)
    ) {
      return `Zone ${z.zone} needs whole-number BPM bounds`;
    }
    if (z.minBpm <= 0 || z.maxBpm <= 0) {
      return `Zone ${z.zone} BPM must be positive`;
    }
    if (!z.label?.trim()) {
      return `Zone ${z.zone} needs a label`;
    }
    if (z.minBpm >= z.maxBpm) {
      return `Zone ${z.zone} boundaries must be ordered`;
    }
    if (i > 0 && z.minBpm <= ordered[i - 1].maxBpm) {
      return "Zones must be non-overlapping";
    }
  }
  return null;
}
