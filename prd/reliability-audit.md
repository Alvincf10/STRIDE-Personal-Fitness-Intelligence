# STRIDE Training Intelligence — Reliability Audit

Status: Milestone closed (2026-12-02) — audit + fixes + regression suite green (152 tests)  
PRD: Training Intelligence Reliability  
Evidence: code under `src/modules/**`; findings G1–G5/G7 fixed; G6/G8/G9 accepted

## Source-of-truth inventory

| Concern | Owner (SoT) | Cache / snapshot | Consumers |
|---|---|---|---|
| Raw activities / health | Garmin → `Activity`, `DailyMetrics` | n/a (upsert) | All calc services |
| Estimated load / ATL / CTL / form | `training-load/service.ts` | `DerivedMetricCache` `load:{days}d` | Performance, Decision, AI, reports |
| HR zones | `hr-zones/service.ts` | `zones:{days}d` | Performance, Coach/Decision, AI |
| Decoupling | `aerobic-decoupling/service.ts` | `decoupling:{days}d` | Performance, race confidence |
| Aerobic efficiency | `aerobic-efficiency/service.ts` | `efficiency:…` | Performance |
| Recovery | `recovery/service.ts` | `recovery:current` | Coach/Decision, Home, AI |
| Running DNA / baselines | `personal-intelligence/baselines.ts` | `dna:current` + `PersonalBaseline` | Performance, Decision volume baseline |
| Race plan / estimate | `race-goals/` | plan computed on read | Goals UI, Decision plan hint |
| Data Quality | `data-quality/snapshot.ts` | ephemeral snapshot | DQ UI, Decision, AI context |
| Training Decision | `training-decision/service.ts` | `training_decisions` (latest per day) | Home, Coach, AI, daily-suggestion adapter |
| Weekly share report | `reports/weekly.ts` | `ReportSnapshot` frozen | Journey report |
| Weekly AI review | `ai/weekly-review.ts` | `AIAnalysisReport` + provenance | Weekly Review UI |

Garmin raw payloads are never rewritten by STRIDE formulas. Cache is a performance layer: miss/stale/version mismatch recomputes from domain services.

## Dependency map — Training Decision inputs

| Input | Service | Version | Invalidation trigger | If missing |
|---|---|---|---|---|
| Recovery status | `getRecoveryOverview` | `CALCULATION_VERSIONS.recovery` | health sync, baseline recalc | `insufficient_data` → PARTIAL/INSUFFICIENT |
| Form / load | `getTrainingLoad` | estimated_load family | activities sync, hr_zones, baseline | form null / thin history → coach load rule insufficient |
| Zone 2 share | `getHrZoneIntelligence` | hr_zones | activities, hr_zones | zone rule insufficient_data |
| Volume WoW | activities distance | n/a (on-read) | activities | volume rule insufficient |
| Ran today / gap | activities | n/a | activities | defaults (no run / large gap) |
| Plan workout today | `getGoalProgress` → plan | plan generated on read | **was missing** (gap G1) | plan null → no PLAN conflict |
| DQ readiness | `getDataQualitySnapshot` | engine version on snapshot | sync freshness | blocker → INSUFFICIENT/PARTIAL |
| Coach rules | `rules-registry` | per-rule `ruleVersion` 2.0.0 | via decision recompute | always has default easy fallback |

Decision rule version: `DECISION_RULE_VERSION` (`thresholds.ts`).  
Decision invalidation today: piggybacks `invalidateDerivedMetrics` (activities/health/fit/hr_zones/all).

## Invalidation matrix (actual)

| Trigger | Derived scope | Training decisions |
|---|---|---|
| Activity sync success | `activities` (or `all` on reconciliation) | yes (via derived invalidate) |
| Health sync success | `health` | yes |
| FIT parse success | `fit` | yes |
| HR zones save | `hr_zones` | yes |
| Baseline recalculate | `all` | yes |
| Manual `POST /calculations/recalculate` | `all` + warm | yes |
| Goal/plan create/update/delete | none (plan is on-read) | **yes** — `invalidateTrainingDecisions` on goal CRUD |
| Calculation version bump | miss on next getOrCompute | decisions archived on recompute / invalidate |

## Audit findings

| ID | Severity | Finding | Evidence | Disposition |
|---|---|---|---|---|
| G1 | High | Goal/plan changes do not invalidate Training Decision | `race-goals/service.ts` | **Fixed** — invalidate on create/update/delete |
| G2 | Medium | Recompute upserts overwrite same-day row; history not retained | `TrainingDecision` model | **Fixed** — archive + partial unique latest |
| G3 | Medium | No user outcome feedback on decisions | model/API | **Fixed** — outcome API + Coach buttons |
| G4 | Medium | AI validation does not hard-check `blockedOptions` / INSUFFICIENT certainty | `validation.ts` | **Fixed** — `validateAgainstTrainingDecision` |
| G5 | Medium | Scenario registry incomplete vs PRD §FR-IR-005 (14 scenarios) | tests | **Fixed** — `scenarios.ts` + registry tests |
| G6 | Low | Weekly ReportSnapshot can regenerate with `?refresh=1` (intentional escape) | `reports/weekly.ts` | Documented; keep — refresh is explicit |
| G7 | Low | Home soft-shows recommendation under INSUFFICIENT | Home UI | **Fixed** — explicit no-recommendation + DQ link |
| G8 | Info | Stale recovery is PARTIAL via DQ, not a dedicated “stale” decision status | `status.ts` STALE_AFTER_HOURS=48 | Accept; covered in TD-06 |
| G9 | Info | No duplicate Decision Engine | single `training-decision/` | OK |

## Deferred (explicit)

- Live Mongo integration e2e in CI (no memory-server) — keep pure/mocked regression.
- Changing Edwards/Banister formulas — out of scope unless separate calc PRD.
- Auto-apply plan proposals — non-goal.

## Phase exit criteria for this audit

Dependency map and SoT written from code. High/medium findings G1–G5, G7 scheduled for Phase 2–5 fixes in the same milestone.
