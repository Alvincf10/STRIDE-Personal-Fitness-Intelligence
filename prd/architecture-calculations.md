# STRIDE Architecture — Calculations, Quality & Provenance

Status: living doc for the Training Intelligence improvement (PRD v1.0)  
Last updated: 2026-12-01

## Principles

1. Garmin is the only editable source of truth for raw fitness data.
2. Core metrics are computed by deterministic services, not by the LLM.
3. AI interprets validated evidence and may propose changes; it never silently mutates plans.
4. Missing data stays missing (or labeled insufficient) — never silently estimated.
5. Historical reviews/reports freeze provenance at generation time.

## Calculation engine

Canonical catalog: `src/modules/calculation-engine/`

| Metric ID | Service | Version key |
|---|---|---|
| estimated_load | `training-load/service.ts` | `CALCULATION_VERSIONS.estimated_load` |
| acute_load / chronic_load / form | Banister EWMA in training-load | same family |
| hr_zones | `hr-zones/service.ts` | `hr_zones` |
| aerobic_efficiency | `aerobic-efficiency/service.ts` | `aerobic_efficiency` |
| decoupling | `aerobic-decoupling/service.ts` | `decoupling` |
| recovery | `recovery/service.ts` | `recovery` |
| race_prediction | `race-goals/` + confidence table | `race_prediction` |
| running_dna | `personal-intelligence/baselines.ts` | `running_dna` |

UI pages call domain services directly. `getCalculation(metricId)` is the shared facade for tooling/AI.

Bump a version in `CALCULATION_VERSIONS` when a formula or eligibility rule changes. Do not rewrite stored snapshots that recorded an older version.

### Derived metric cache (FR-005 / FR-012 / FR-013)

- Model: `DerivedMetricCache` (`metricId` + `periodKey` unique)
- Service: `calculation-engine/derived-cache.ts` — `getOrComputeDerived`, `invalidateDerivedMetrics(scope)`, `recalculateDerivedMetrics`
- Invalidation scopes: `activities` | `health` | `fit` | `hr_zones` | `all` (wired from sync success, FIT parse, HR zone save, baseline recalculate)
- Version or engine mismatch, or `invalidatedAt != null`, forces recompute
- Current-window snapshots only (e.g. `load:42d`, `zones:28d`); frozen `ReportSnapshot` / AI weekly reports stay append-only
- Manual warm: `POST /api/v1/calculations/recalculate`

### Load history sufficiency

- ATL: ≥7 days with zone-weighted load
- CTL / Form: ≥28 days with zone-weighted load  
See `training-load/history.ts`.

## Data quality

- Feature requirements: `data-quality/registry.ts`
- Canonical statuses: `ready | partial | insufficient | unavailable | stale | invalid`
- Shared snapshot: `getDataQualitySnapshot()` used by DQ overview and AI context
- Actionable next steps: `data-quality/actions.ts` (observation only, not coaching)

## Deterministic Coach

Rule registry: `running-coach/rules-registry.ts`

- One primary recommendation by priority
- Supporting insights separately
- Safety rules suppress intensity advice
- Volume **review** alert: +20% week-over-week  
- AI / plan **proposal** cap: +10% (`recommendations/volume-guards.ts`)

## Training Decision Engine

Orchestration: `src/modules/training-decision/` (does **not** recompute load/recovery).

- Contract: `TrainingDecision` (`types.ts`) — one primary recommendation + status
- Conflict order: safety → data sufficiency → recovery/load (coach rules) → plan → preferences
- Thresholds versioned in `thresholds.ts` (`DECISION_RULE_VERSION`)
- Persist: `training_decisions` — latest row has `invalidatedAt: null`; recompute archives prior rows
- Invalidation: derived-metric scopes **and** goal create/update/delete
- Outcome feedback (observational): `POST /api/v1/training-decision/outcome`
- History: `GET /api/v1/training-decision/history`
- Scenario registry: `training-decision/scenarios.ts` (TD-01…TD-14)
- API: `GET /today`, `GET /[date]`, `POST /recalculate`
- AI: `get_training_decision` + `validateAgainstTrainingDecision` on chat answers
- Reliability audit: `prd/reliability-audit.md`

## AI Coach

- Evidence only via analytics tools (`ai/tools.ts`), including `get_coach_recommendation`
- Validation: Zod schema, evidence IDs, numeric grounding, safety scan
- Conflict disclosure: `ai/conflict.ts` + AI Coach UI
- Plan proposals: `pending_approval` → approve/reject/expire; revalidated on approve
- Eval harness: `ai/eval/` — required before promoting prompt/model changes

## Provenance

- Type: `provenance/types.ts`
- Builder: `provenance/build.ts`
- Weekly Review stores `provenance` + `calculationEngineVersion` on `AIAnalysisReport`
- Weekly share report persists `ReportSnapshot` per UTC day period key (use `?refresh=1` to regenerate)

## Graceful degradation

If DeepSeek is unavailable or validation fails, deterministic dashboard, Coach, and fallback summaries keep working.
