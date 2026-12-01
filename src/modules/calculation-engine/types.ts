import type { CalculationMetricId } from "./versions";

export type DataSufficiency = "sufficient" | "limited" | "insufficient";

export type CalculationEvidenceRef = {
  id: string;
  kind: string;
  label?: string;
};

export type CalculationInputPeriod = {
  start: string;
  end: string;
  label?: string;
};

/** Shared envelope for every canonical derived metric (FR-011). */
export type CalculationMetadata = {
  metricId: CalculationMetricId;
  calculationVersion: string;
  method: string;
  unit?: string;
  inputPeriod?: CalculationInputPeriod;
  calculatedAt: string;
  dataSufficiency: DataSufficiency;
  evidenceRefs: CalculationEvidenceRef[];
};

export type CalculationResult<T = unknown> = CalculationMetadata & {
  available: boolean;
  value: T;
  limitations: string[];
  label: string;
  sourceLabel?: string;
};
