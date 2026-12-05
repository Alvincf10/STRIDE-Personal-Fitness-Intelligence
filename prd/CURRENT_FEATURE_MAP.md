# STRIDE — Current Feature Map

**Audit date:** 2026-12-02  
**Method:** Code verification against routes, modules, APIs, models, workers, and tests. `prd/FEATURES.md` and `prd/architecture-calculations.md` used as starting inventory only.  
**Scope:** Application under `src/`, `workers/`, `tests/`, `public/`.  
**Unverified in this pass:** Live Garmin Connect API behaviour with a real key; Playwright e2e against a seeded Mongo; physical iPhone Home Screen install (manifest/SW inspected in repo only).

Status legend:

| Status | Meaning |
|--------|---------|
| **shipped** | UI ↔ API ↔ service ↔ persistence (or deterministic compute) connected and usable |
| **partial** | Core path works; missing UI, orphan API, incomplete contract, or thin tests |
| **placeholder** | Route/model/file exists without a usable end-to-end flow |
| **planned** | Named in PRD/docs; not found as a working product surface |

---

## 1. Home & mobile shell

### Home dashboard
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** (desktop + mobile layouts) |
| **Description** | Running snapshot: Training Decision / coach, load, recovery signals, weekly trend, recent runs |
| **UI** | `/home` → `src/app/(dashboard)/home/page.tsx`; mobile: `src/components/home/mobile-home.tsx`, `metric-carousel.tsx`, `next-action.ts` |
| **API** | `GET /api/v1/analytics/overview`, `training-decision/today`, `coach/today`, `recommendations/today`, `performance/training-load`, `recovery/overview`, `analytics/vo2max`, `analytics/heart-rate`, `data-quality/overview`, `sync/status`, `auth/me` |
| **SoT** | Decisions from Training Decision Engine; metrics from domain services / Garmin-backed collections |
| **Versions** | Decision `ruleVersion` shown; load uses `CALCULATION_VERSIONS` via service |
| **Deps** | Training Decision, Coach adapter, Recovery, Training Load, DQ, Sync, Analytics |
| **Tests** | `tests/unit/home-next-action.test.ts`; e2e lands on Home (`tests/e2e/dashboard.spec.ts`) |
| **Gaps** | Desktop still shows rule alerts / milestones / shortcuts; mobile does **not** read `weeklyDistanceGoalKm` from Settings (always “no weekly target”). Decision history not on Home. |

### Mobile navigation / PWA chrome
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **Description** | Bottom tabs + More sheet below `md`; desktop sidebar retained |
| **UI** | `src/components/dashboard/mobile-nav.tsx`, `sidebar.tsx`, `(dashboard)/layout.tsx` |
| **PWA** | `public/manifest.webmanifest`, `src/app/layout.tsx` (`appleWebApp`, `viewportFit: cover`), `public/sw.js`, `RegisterServiceWorker` |
| **Tests** | e2e nav helpers know More sheet; **not** updated for Perf-as-primary / Journey-in-More on mobile Primary-only clicks |
| **Gaps** | Shell SW caches pages only (no API offline). e2e `openNavLink(…Journey…)` expects Journey on Primary — fails if run at mobile width. |

---

## 2. Activities

### Activity list
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/activities` → `activities/page.tsx` |
| **API** | `GET /api/v1/activities?type=running&limit=50` |
| **Service / SoT** | `modules/activities/service.ts` → `Activity` |
| **Tests** | e2e navigates to Activities; no dedicated unit suite for list |

### Activity detail (+ FIT download, route, laps)
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/activities/[id]` — map via `RouteMap`, laps from detail, FIT download button |
| **API** | `GET /api/v1/activities/[id]`, `POST /api/v1/fit/download` |
| **Service** | `activities/service.ts`, `fit/service.ts`, `activities/route-geo.ts`, `detail-metrics.ts` |
| **SoT** | `Activity` + `ActivityDetail` (+ FIT artifacts) |
| **Tests** | `activity-detail-metrics.test.ts`, `route-geo.test.ts` |
| **Gaps** | `GET /api/v1/activities/[id]/laps` exists; UI uses detail payload, not this route. |

### Compare runs
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/activities/compare` |
| **API** | `GET /api/v1/activities/compare?a=&b=` |
| **Service** | `activities/compare.ts` + decoupling on samples |
| **Tests** | decoupling unit tests; no compare-specific UI test |

### Orphan / thin activity APIs
| Item | Status | Evidence |
|------|--------|----------|
| `GET /api/v1/activities/summary` | **partial** (API only; no page consumer found) | `src/app/api/v1/activities/summary/route.ts` |
| `GET /api/v1/activities/[id]/laps` | **partial** (API only) | `…/laps/route.ts` |

---

## 3. Performance

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/performance` — weekly/monthly, pace, VO₂, Running DNA, baselines, HR zones, aerobic efficiency, training load, decoupling, multi-sport; recalculate baseline / derived cache |
| **API** | `analytics/weekly|monthly|pace|vo2max`, `running-dna`, `baseline`, `baseline/history`, `baseline/recalculate`, `performance/hr-zones|aerobic-efficiency|training-load|decoupling`, `multi-sport/overview`, `calculations/recalculate` |
| **Services** | `analytics`, `personal-intelligence`, `hr-zones`, `aerobic-*`, `training-load`, `multi-sport` |
| **Versions** | `CALCULATION_VERSIONS.*` surfaced as badges where wired |
| **Cache** | Domain services call `getOrComputeDerived` |
| **Tests** | `training-load*.test.ts`, `hr-zones.test.ts`, `aerobic-decoupling.test.ts`, `calculation-engine.test.ts`, `derived-cache.test.ts` |
| **Gaps** | `GET /api/v1/performance/zone-2` duplicates subset of hr-zones; **no frontend caller**. |

---

## 4. Recovery

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/recovery` — overview, energy timeline, movement; health sync CTA |
| **API** | `GET /api/v1/recovery/overview`, `recovery/energy-timeline`, `movement/overview`, `POST /api/v1/sync/health` |
| **Services** | `recovery/service.ts`, `energy-timeline/service.ts`, `daily-movement/service.ts` |
| **SoT** | `DailyMetrics` (+ derived recovery cache) |
| **Version** | `CALCULATION_VERSIONS.recovery` |
| **Tests** | No dedicated recovery unit file; covered indirectly via decision/DQ |

---

## 5. Coach & recommendations

### Deterministic Coach + calendar
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/coach` — today suggestion, calendar, refresh, outcome buttons |
| **API** | `GET /api/v1/coach/today`, `coach/calendar`, `POST recommendations/evaluate`, `training-decision/recalculate`, `training-decision/outcome` |
| **Service** | `running-coach/daily-suggestion.ts` **adapts Training Decision** (`getDailySuggestion` → adapter); legacy path `getDailySuggestionLegacy` retained |
| **Rules** | `running-coach/rules-registry.ts` (per-rule `ruleVersion`) |
| **Tests** | `coach-rules.test.ts`, training-decision tests |
| **Gaps** | Coach UI still shows coach badges alongside decision; dual surface needs care for consistency. |

### Recommendations store
| Field | Evidence |
|-------|----------|
| **Status** | **partial** |
| **API** | `GET /api/v1/recommendations`, `recommendations/today`, `POST …/evaluate`, `POST …/[id]/dismiss` |
| **Service** | `recommendations/service.ts`, `rules.ts`, volume guards |
| **UI** | Home desktop shows today’s items; **no dismiss UI** found |
| **Tests** | `rules.test.ts` (volume/rules) |

---

## 6. Training Decision Engine

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **Description** | Orchestrates coach rules + DQ + plan into one recommendation/status; does not recompute physiology |
| **UI** | Home, Coach (primary); no dedicated page |
| **API** | `GET …/today`, `GET …/[date]`, `POST …/recalculate`, `GET …/history`, `POST …/outcome` |
| **Service** | `training-decision/service.ts`, `resolve.ts`, `thresholds.ts` (`DECISION_RULE_VERSION = 1.0.0`) |
| **Model** | `TrainingDecision` — archive on recompute; `userOutcome`; partial unique latest |
| **Invalidation** | Via derived-metric scopes + goal CRUD (`race-goals/service.ts`) |
| **Scenarios** | `scenarios.ts` TD-01…14 |
| **Tests** | `training-decision.test.ts`, `training-decision-scenarios.test.ts` |
| **Gaps** | **History API has no UI**. Outcome feedback is Coach-only. `prd/reliability-audit.md` invalidation matrix table still lists G1 as “none” (stale wording; findings say Fixed). |

---

## 7. AI Coach

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** (requires DeepSeek key / settings) |
| **UI** | `/ai-coach` — chat, conversations, plan proposals approve/reject |
| **API** | `POST /api/v1/ai/chat`, conversations CRUD, `ai/plan/proposals` + approve/reject, `ai/settings`, `ai/usage`, `ai/test`, `ai/disconnect` |
| **Modules** | `ai/chat.ts`, `tools.ts`, `context.ts`, `validation.ts` (`validateAgainstTrainingDecision`), `conflict.ts`, `adaptive.ts`, `prompts.ts`, provider |
| **SoT** | Tools read Decision / Coach / load / recovery / plan — LLM must not invent metrics |
| **Tests** | Large AI unit suite + `ai-decision-contract`, `ai-eval-harness`, `ai-plan-application` |
| **Gaps** | Behaviour depends on external DeepSeek; offline/unavailable paths have fallbacks but not fully e2e’d here. |

### AI plan approval flow
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **Flow** | Create proposal → pending → approve revalidates constraints → reject/expire; approved adjustments applied when plan is read via `applyApprovedAdjustment` in `race-goals/service.ts` |
| **Volume cap** | `VOLUME_PROPOSAL_CAP_PERCENT = 10` in `volume-guards.ts` / `adaptive.ts` |
| **Tests** | `ai-adaptive`, `ai-revalidate`, `ai-plan-application` |

---

## 8. Weekly Review & reports

### AI Weekly Review
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/weekly-review` |
| **API** | `GET /api/v1/ai/reports/weekly`, `POST …/generate`, `GET …/ai/reports/[id]` |
| **Service** | `ai/weekly-review.ts` + provenance |
| **Model** | `AIAnalysisReport` + embedded evidence snapshots |
| **Tests** | `ai-weekly-period`, validation/prompts; provenance contract test thin |

### Weekly share report (Journey)
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/journey/report` |
| **API** | `GET /api/v1/reports/weekly` (`?refresh=1` forces rebuild) |
| **Service** | `reports/weekly.ts` — freezes `ReportSnapshot` + `trainingDecision` provenance |
| **Gaps** | Explicit refresh can rewrite same `periodKey` (documented intentional). |

---

## 9. Goals & Races

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/goals-races` — CRUD goals, confidence, periodized plan, long-run ramp display |
| **API** | `GET/POST /api/v1/goals`, `PATCH/DELETE /api/v1/goals/[id]`, `GET /api/v1/goals/progress` |
| **Service** | `race-goals/service.ts`, `plan.ts`, `confidence.ts` |
| **Version** | `CALCULATION_VERSIONS.race_prediction` |
| **Deps** | Activities volume, load/form, decoupling, AI proposals |
| **Tests** | `race-plan.test.ts`, `race-confidence.test.ts` |
| **Gaps** | Plan generated on read (not a separate persisted plan document beyond goal + approved proposal overlay). |

---

## 10. Journey & achievements

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/journey` — overview, monthly/annual wrapped, achievements |
| **API** | `journey/overview`, `journey/wrapped`, `journey/wrapped/annual` |
| **Service** | `journey/service.ts` (`evaluateAchievements`), `journey/wrapped.ts` |
| **Model** | `UserAchievement` |
| **Tests** | e2e reaches Journey; no dedicated achievement unit tests |

---

## 11. Data Quality

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/data-quality` — coverage, readiness, capabilities, sync actions |
| **API** | `data-quality/overview` (aggregates); also `coverage`, `capabilities`, `sync-health` routes |
| **Modules** | `registry`, `snapshot`, `status`, `actions`, `readiness`, `coverage`, `capabilities` |
| **Statuses** | `ready \| partial \| insufficient \| unavailable \| stale \| invalid` |
| **Tests** | `data-quality-*.test.ts` |
| **Gaps** | Standalone coverage/capabilities/sync-health routes may be redundant with overview payload (overview embeds them). |

---

## 12. Settings, Garmin, sync, FIT

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/settings` — prefs, Garmin, FIT, AI settings, **HR zone editor** (`HrZonesEditor`) |
| **API** | `settings`, `settings/hr-zones` GET/PUT, `garmin/*`, `sync/*`, `fit/parse`, AI settings |
| **Worker** | `workers/sync-worker.ts` (`npm run worker:sync`) — interval activities + health via `runSyncBlocking` |
| **Models** | `UserSettings`, `GarminConnection`, `SyncLog`, `FitArtifact`, `HrZoneSettings` |
| **Gaps** | `POST /api/v1/sync/full` and `GET /api/v1/fit/status` — **no UI callers found**. |

---

## 13. Platform: Calculation Engine & Derived Cache

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **API** | `GET /api/v1/calculations/catalog`, `POST /api/v1/calculations/recalculate` |
| **Modules** | `calculation-engine/{registry,versions,derived-cache,index}.ts` |
| **Model** | `DerivedMetricCache` |
| **Engine version** | `CALCULATION_ENGINE_VERSION = 1.0.0`; metric versions all `1.0.0` in `versions.ts` |
| **Tests** | `calculation-engine.test.ts`, `derived-cache.test.ts` |

### Provenance
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** (wired into weekly report + AI weekly review) |
| **Modules** | `provenance/build.ts`, `types.ts` (`PROVENANCE_SNAPSHOT_VERSION = 1.0.0`, optional `trainingDecision`) |
| **Tests** | `provenance.test.ts` (version pins only — no immutability integration test) |

### Volume guards
| Field | Evidence |
|-------|----------|
| **Status** | **shipped** (library used by coach/rules/AI) |
| **Module** | `recommendations/volume-guards.ts` — review +20%, proposal +10% |
| **Consumers** | `recommendations/rules.ts`, `running-coach/daily-suggestion.ts`, `training-decision/service.ts`, `ai/adaptive.ts` |
| **Tests** | `rules.test.ts`, AI adaptive/proposal tests |

---

## 14. Auth & entry

| Field | Evidence |
|-------|----------|
| **Status** | **shipped** |
| **UI** | `/login`, `/` redirect |
| **API** | `POST /api/auth/login`, `logout`, `GET /api/auth/me` |
| **Tests** | e2e login + unauthorized redirect |

---

## 15. Models without active writers (placeholder / legacy)

| Model | Status | Evidence |
|-------|--------|----------|
| `AnalyticsSnapshot` | **placeholder** | Exported from `models/index.ts`; **no `.find`/create usage** under `src/` |
| Dedicated zone-2 product surface | **partial** | API only (`performance/zone-2`) |

---

## 16. Test inventory (regression)

| Suite | Count (approx) | Notes |
|-------|----------------|-------|
| Vitest unit | 34 files / 156 tests (last green run in session) | Decision, AI, calc, DQ, race plan, home next-action, etc. |
| Playwright e2e | `tests/e2e/dashboard.spec.ts` | Smoke nav; desktop-oriented Primary nav assumptions |

**Missing dedicated unit coverage (notable):** recovery service, journey achievements, activities compare service, settings/Garmin sync, reports weekly immutability, training-decision history/outcome persistence (Mongo).

---

## Quick status rollup

See also `IMPLEMENTATION_GAPS.md` for prioritized gaps and non-duplicative improvement ideas.
