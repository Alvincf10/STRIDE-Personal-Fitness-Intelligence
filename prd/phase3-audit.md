# Phase 0 Audit — Adaptive Workout & Garmin Integration

**Product:** STRIDE  
**Source PRD:** [`prd/phase3.md`](./phase3.md)  
**Date:** 2026-12-05  
**Status:** Complete  
**Exit criteria:** Technical evidence for workout delivery path — **met** (Personal API write blocked; local builder + export fallback; optional future official Training API).

---

## 1. Executive verdict

| Capability | Verdict |
|---|---|
| Adaptive pace/HR prescription foundations | **Reusable** (analytics + HR zones + Training Decision exist; prescription engine absent) |
| Persisted Training Plan / Training Session | **Absent** — race plan is ephemeral; coach calendar is computed |
| Structured workout steps | **Absent** |
| Garmin workout create / schedule / push via Personal API | **Blocked** — official Personal API is pull-only; live probes returned non-2xx |
| Activity reconciliation to plan sessions | **Absent** (calendar uses same-day heuristic only) |
| Planned vs actual evaluation | **Absent** as first-class feature |

**Core principle remains:** STRIDE plans → Garmin executes → STRIDE evaluates.  
Until an official write path is verified, STRIDE must ship the planner locally and treat Garmin push as `blocked`, with FIT/manual export as the interim delivery path.

---

## 2. Repository foundations (what exists)

### 2.1 Training Plan / sessions

| Asset | Path | Persisted? | Notes |
|---|---|---|---|
| Race plan types | `src/modules/race-goals/plan.ts` | No | `PlanWorkout`: `type`, `title`, `distanceKm?`, `zone?` — no steps, pace, sync, activity ref |
| Goal model | `src/models/FitnessGoal.ts` | Yes | Race/goal CRUD only |
| Coach calendar | `src/modules/running-coach/calendar.ts` | No | Same-day activity match; template for non-today |
| Training Decision | `src/models/TrainingDecision.ts` + `src/modules/training-decision/` | Yes | Intensity authority; soft distance/duration/zone suggestions |
| AI plan proposals | `src/models/AIPlanProposal.ts` | Yes | Adjustments to race plan; approval required |

**Gap:** No `TrainingPlan` / `TrainingSession` / `TrainingWorkout` collections. Goals & Races and Coach calendar are **two unsynced views**. Decision engine peeks at race-plan type for today (`planWorkoutForDate`) but calendar does not schedule race-plan workouts.

### 2.2 Activity model & Garmin identifiers

| Field / asset | Path | Role |
|---|---|---|
| `garminActivityId` (unique string) | `src/models/Activity.ts` | Primary Garmin activity key |
| Metrics | same | distance, duration, paces, HR, cadence, elevation |
| `rawPayload` | same | Garmin summary (includes zone seconds when present) |
| Detail / samples / laps / route | `src/models/ActivityDetail.ts` | FIT/enrichment |
| FIT artifact | `src/models/FitArtifact.ts` | Downloaded ZIP + hash |
| Sync watermark | `src/models/GarminConnection.ts` | Inbound sync cursor |

**Missing for Phase 3:** `externalWorkoutId`, workout sync status, session↔activity FK, reconciliation confidence.

### 2.3 HR zones & pace

| Concern | Entry point | Reuse for prescription |
|---|---|---|
| HR zone settings | `getOrCreateHrZones()` / `validateZones()` | BPM bounds for targets; unavailable if invalid |
| Garmin zone distribution | `getHrZoneIntelligence()` | Evidence only (Garmin `hrTimeInZone_*`) |
| Pace progression | `getPaceProgression()` | Recent eligible runs |
| Pace-at-HR bands | `getAerobicEfficiency()` | Supporting evidence |
| Race estimate | `getGoalProgress()` / Riegel | Race-pace context when evidence qualifies |
| Formula | `paceFromDistanceDuration()` | sec/km |

**Absent:** evidence-ranked pace prescription, confidence envelopes, workout step targets with provenance.

### 2.4 Training Decision (safety authority)

Consume before emitting workouts:

1. `getTrainingDecision()` / `GET /api/v1/training-decision/today`
2. Map workout → `TrainingRecommendation` via `mapWorkoutToRecommendation()`
3. Respect `blockedOptions`, `INSUFFICIENT_DATA`, safety-triggered coach rules
4. Use `suggestedDistanceKm` / `suggestedDurationMinutes` / `suggestedZone` as soft hints only — **not** fabricated pace/HR numbers

### 2.5 Calculation / provenance patterns to reuse

- `CALCULATION_VERSIONS` + `getCalculation()` — `src/modules/calculation-engine/`
- Derived cache + invalidation scopes — `derived-cache.ts`
- `buildProvenanceSnapshot()` — `src/modules/provenance/`
- Data sufficiency statuses — data-quality snapshot

**Constraint:** add `pace_prescription` (and related) as catalog metrics; do **not** fork a second calculation engine.

### 2.6 Garmin Personal API (current)

| Item | Evidence |
|---|---|
| Host | `https://personal.connectapi.garmin.com` |
| Auth | Personal API key → JWT bearer (`adapter.obtainToken`) |
| App traffic | Token POST + **GET-only** activities / wellness / FIT download |
| Adapter | `src/modules/garmin/adapter.ts` |
| FIT | Download + parse only (`src/modules/fit/`) — no upload |

Official Garmin docs: Personal tier delivery is **Pull only**. Business Starter includes **Training API** (separate program application; push-oriented).

---

## 3. Live workout capability probe

Script: `scripts/probe-workout-capability.ts`  
Run: 2026-12-05 against connected Personal API account.

| Path | Status | Interpretation |
|---|---:|---|
| `/workout-service/workout` | 404 | Not exposed on Personal host |
| `/workout-service/workouts` | 404 | Same |
| `/workout-service/workout/list` | 404 | Same |
| `/training-service/trainingPlan` | 404 | Same |
| `/schedule-service/schedule` | 404 | Same |
| `/activity-service/activity/workout` | 500 | Not a usable workout API |

**Conclusion:** Workout create / list / schedule is **not available** on the Personal API host used by STRIDE. Mark Garmin push **`blocked`**.

Unofficial Connect web-session clients can create/schedule workouts (community evidence). Per PRD §6.2, scraping / undocumented automation must **not** be a production dependency without explicit risk acceptance — **out of default strategy**.

---

## 4. Forerunner 165 compatibility

| Path | Compatible? | Notes |
|---|---|---|
| Structured running workout on device | Yes (device capability) | Watch runs workouts synced via Garmin Connect / Garmin Express |
| Personal API → watch push | No | No official write path from current STRIDE auth |
| Manual / FIT import into Connect → device sync | Yes (standard Garmin flow) | User imports or adds workout in Connect; next device sync |
| Official Training API → Connect → device | Likely (Business program) | Requires Starter/Enterprise access; not configured in STRIDE |

Device support is not the blocker — **API write access** is.

---

## 5. Integration strategy (approved for implementation)

### 5.1 Adapter boundary

```
STRIDE Workout Engine (prescription + steps + validation)
        │
        ▼
WorkoutDeliveryPort (interface)
        ├── LocalStoreAdapter          (always on)
        ├── FitWorkoutExportAdapter    (Phase 3 interim)
        ├── GarminPersonalWriteAdapter (blocked — capability flag false)
        └── GarminTrainingApiAdapter   (future — when Business Training API available)
```

Core engine never calls Garmin HTTP write paths directly.

### 5.2 Delivery decision matrix

| Provider | Status | When usable |
|---|---|---|
| Local structured workout | **Ship** | Phase 1–2 |
| FIT workout export / download | **Ship as fallback** | Phase 3; user imports to Connect or transfers |
| Personal API workout write | **Blocked** | Remains blocked until Garmin exposes write on Personal tier **and** live probe returns success |
| Official Training API | **Deferred** | After program enrollment + verified adapter tests |
| Unofficial session scrape | **Rejected for default prod** | Only if product owner explicitly accepts ToS/risk |

### 5.3 Sync status semantics (even while blocked)

Use PRD statuses. When provider unsupported:

- `Ready` = valid local workout
- Sync action → `Failed` with stable `errorCode: GARMIN_WRITE_UNSUPPORTED` (or keep push CTA disabled with `blocked` capability)
- Never claim `Synced` without external workout id from a verified adapter

### 5.4 Reconciliation without workout push

Phases 4–5 proceed without push:

1. Match by date + sport + distance/duration/pace confidence
2. Prefer future Garmin workout reference when present
3. Ambiguous → `Needs Review` + manual confirm
4. Never mutate Garmin activity documents

### 5.5 Training Plan integration approach

Do **not** invent a parallel calendar.

1. Persist sessions attached to existing Goals & race-plan dates (promote `PlanWorkout` → durable session + optional `TrainingWorkout`)
2. Unify coach calendar to prefer race-plan / session workouts when present; fall back to weekly template
3. Training Decision remains the daily intensity gate before hard workouts are generated or synced

---

## 6. Blocked / deferred capabilities

| ID | Capability | Status | Unblock condition |
|---|---|---|---|
| B1 | Personal API workout create | Blocked | Official docs + successful live write probe |
| B2 | Personal API workout schedule | Blocked | Same |
| B3 | Personal API device push | Blocked | Same |
| B4 | Silent completion from date+distance only | Forbidden by design | N/A |
| B5 | AI-invented pace/HR | Forbidden by design | N/A |
| D1 | Official Training API adapter | Deferred | Garmin Business Starter enrollment + secrets + verified E2E to FR165 |
| D2 | Native watch app | Out of scope | N/A |

---

## 7. Data model direction (post-audit)

Follow PRD §10 conceptually; match existing naming (`activities`, `fitness_goals`, snake collections).

Proposed additions (implement in later phases, after types land):

1. **`training_sessions`** — durable day/session from race plan or coach, with completion + activity refs  
2. **`training_workouts`** — structured steps + prescription provenance + sync block  
3. **`workout_reconciliations`** — match status, confidence, plannedVsActual, evaluation  

Extend `FitnessGoal` / race plan generation to emit session ids rather than anonymous workouts.  
Do not duplicate HR zones, load, form, or decision engines inside workout documents — store **references + versions**.

---

## 8. API direction (audit before create)

Existing to reuse:

- `/api/v1/training-decision/*`
- `/api/v1/settings/hr-zones`
- `/api/v1/analytics/pace`
- `/api/v1/performance/{hr-zones,aerobic-efficiency,training-load}`
- `/api/v1/goals/progress`
- `/api/v1/coach/{today,calendar}`
- `/api/v1/activities*`
- `/api/v1/calculations/*`

New logical contracts (Phase 1+ only when needed):

- Workout CRUD + prescription preview
- Sync + sync-status (returns blocked/error until adapter enabled)
- Reconciliation confirm/reject + historical scan

---

## 9. Implementation order (confirmed)

| Phase | Focus | Depends on |
|---|---|---|
| **0** | This audit | — |
| **1** | Adaptive pace + HR prescription + sufficiency + Decision gate | Existing calc/HR/decision |
| **2** | Structured workout builder + Training Plan persistence + UI | Phase 1 |
| **3** | Delivery adapters: FIT export first; Personal write stays blocked | Phase 2 |
| **4** | Activity reconciliation (incl. historical) | Sessions + activities |
| **5** | Planned vs actual evaluation | Phase 4 |

Phase 3 must **not** be marked done solely because local workouts exist.

---

## 10. Phase 0 exit checklist

- [x] Audit Training Plan / session shapes and gaps  
- [x] Audit Activity model + Garmin identifiers  
- [x] Audit HR zones + pace analytics + Decision gate  
- [x] Audit Garmin Personal API auth + call surface  
- [x] Verify workout write support (docs + live GET probes) → **unsupported**  
- [x] Forerunner 165 path clarified (device OK; API write blocked)  
- [x] Integration strategy defined (local + FIT export; push blocked; Training API deferred)  
- [x] Blocked capabilities documented  

**Next:** Phase 1 — Adaptive Workout Prescription.

---

## 11. Phase 1 progress (2026-12-05)

Shipped Adaptive Workout Prescription foundation:

| Deliverable | Location |
|---|---|
| Pace prescription (evidence-ranked, no fabrication) | `src/modules/workout-prescription/` |
| HR prescription from personal zones | `hr.ts` + Settings zones |
| Training Decision gate | `service.ts` (`blockedOptions` / insufficient hard sessions) |
| Calculation catalog metric | `pace_prescription` in `CALCULATION_VERSIONS` |
| API | `GET /api/v1/workouts/prescription?type=easy\|today` |
| Unit tests | `tests/unit/workout-prescription.test.ts` |

Phase 1 exit criteria (targets from actual data + testable): **met for prescription engine**. Structured builder / persistence remains Phase 2.

---

## 12. Phase 2 progress (2026-12-05)

| Deliverable | Location |
|---|---|
| `training_workouts` model | `src/models/TrainingWorkout.ts` |
| Step engine + repeat blocks + validation | `src/modules/workout-builder/` |
| Templates with pace/HR targets from prescription | `templates.ts` |
| API preview / CRUD / sync stub | `/api/v1/workouts*` |
| Goals & Races UI preview | `WorkoutPreviewPanel` on plan day click |
| Sync to Garmin | Explicitly returns `GARMIN_WRITE_UNSUPPORTED` |

Phase 2 exit criteria (create/store/display structured workouts): **met**. Full builder editor UI can deepen later; Garmin push remains Phase 3 blocked.

---

## 13. Phase 3–5 progress (2026-12-05)

### Phase 3 (partial — push blocked by design)
| Item | Status |
|---|---|
| Garmin Personal write | **Blocked** (`GARMIN_WRITE_UNSUPPORTED`) |
| Sync stub + status | Done |
| Structured export (`stride.workout.v1` JSON) | `GET /api/v1/workouts/:id/export` |
| FIT binary export | Deferred |
| Forerunner E2E via API push | Blocked until official write path |

### Phase 4 — Activity reconciliation
| Item | Location |
|---|---|
| Model | `workout_reconciliations` |
| Matcher (no date-only completion) | `workout-reconciliation/matcher.ts` |
| Historical + sync hooks | `runHistoricalReconciliation`, post-activity-sync |
| Confirm / reject | `/api/v1/reconciliation/:id/confirm\|reject` |
| UI | Goals & Races → Reconciliation panel |

### Phase 5 — Planned vs actual
| Item | Location |
|---|---|
| Metric compare + evaluation | `evaluate.ts` |
| Stored on reconciliation | `plannedVsActual`, `evaluation.insight` |
| Interval-level FIT evaluation | Deferred (needs lap structure when present) |
