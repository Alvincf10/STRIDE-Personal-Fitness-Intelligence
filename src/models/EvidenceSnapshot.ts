import { Schema } from "mongoose";

export const EvidenceSnapshotSchema = new Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    value: { type: Schema.Types.Mixed },
    unit: { type: String },
    source: { type: String, required: true },
    observedAt: { type: String },
    detail: { type: String },
  },
  { _id: false }
);

export type EvidenceSnapshot = {
  id: string;
  label: string;
  value: number | string | null;
  unit?: string;
  source: string;
  observedAt?: string;
  detail?: string;
};
