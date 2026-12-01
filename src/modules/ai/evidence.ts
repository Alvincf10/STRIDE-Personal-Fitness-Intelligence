export type EvidenceSource =
  | "activity"
  | "weekly_performance"
  | "training_load"
  | "recovery"
  | "baseline"
  | "hr_zones"
  | "goal"
  | "training_plan"
  | "data_quality"
  | "deterministic_coach"
  | "training_decision";

export type EvidenceItem = {
  id: string;
  label: string;
  value: number | string | null;
  unit?: string;
  source: EvidenceSource;
  observedAt?: string;
  detail?: string;
};

export function makeEvidence(
  input: Omit<EvidenceItem, "value"> & { value: number | string | null | undefined }
): EvidenceItem | null {
  if (input.value == null) return null;
  if (typeof input.value === "number" && !Number.isFinite(input.value)) {
    return null;
  }
  return {
    id: input.id,
    label: input.label,
    value: input.value,
    unit: input.unit,
    source: input.source,
    observedAt: input.observedAt,
    detail: input.detail,
  };
}

export function compactEvidence(
  items: Array<EvidenceItem | null | undefined>
): EvidenceItem[] {
  const byId = new Map<string, EvidenceItem>();
  for (const item of items) {
    if (item) byId.set(item.id, item);
  }
  return [...byId.values()];
}

export function evidenceNumericValues(items: EvidenceItem[]): number[] {
  const values: number[] = [];
  for (const item of items) {
    if (typeof item.value === "number") values.push(item.value);
  }
  return values;
}

export function filterEvidenceIds(
  ids: string[],
  items: EvidenceItem[]
): { valid: string[]; invalid: string[] } {
  const allowed = new Set(items.map((item) => item.id));
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const id of ids) {
    if (allowed.has(id)) {
      if (!valid.includes(id)) valid.push(id);
    } else if (!invalid.includes(id)) {
      invalid.push(id);
    }
  }
  return { valid, invalid };
}

export function evidenceById(items: EvidenceItem[], id: string) {
  return items.find((item) => item.id === id) ?? null;
}
