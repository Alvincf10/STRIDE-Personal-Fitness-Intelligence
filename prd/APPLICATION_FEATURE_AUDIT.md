# STRIDE — Application Feature & User Flow Audit

**Audit date:** 2026-12-06  
**Method:** Code inspection of routes, pages, components, modules, models, APIs, workers, and tests; live mobile viewport capture via Playwright (iPhone 13, 390×664) against the running local app.  
**Constraint:** Inspection and documentation only — no source, schema, API, or behavior changes.  
**Prior docs consulted (not trusted alone):** `prd/CURRENT_FEATURE_MAP.md`, `prd/FEATURE_DEPENDENCY_MAP.md`, `prd/IMPLEMENTATION_GAPS.md`, `prd/phase3.md`.  
**Unverified in this pass:** Live Garmin Training API write capability beyond the intentionally blocked Personal API path; physical iOS Home Screen install; DeepSeek live quality beyond presence of configured settings.

Status vocabulary used in this report:

| Status | Meaning |
|--------|---------|
| **Implemented** | UI ↔ API ↔ service ↔ persistence (or deterministic compute) connected and usable |
| **Partially implemented** | Core path works; missing UI, blocked provider step, orphan API, or incomplete contract |
| **UI only** | UI present without a real backend path |
| **Backend only** | API/module/model exists without a UI consumer |
| **Planned** | Named in PRD; not found as a working product surface |
| **Broken / Not working** | Wired path fails or is known non-functional |

---

## 1. Executive Summary

STRIDE is a single-user Next.js 15 + MongoDB fitness intelligence app centered on Garmin Personal API sync. The product spine is:

**Garmin raw data → deterministic calculation engines → Training Decision → Coach / Home → grounded AI overlays.**

Most primary surfaces are **Implemented**: Home, Activities (+ detail/compare), Performance, Recovery, Coach (Training Decision), AI Coach, Weekly Review, Goals & Races (plan + confidence), Journey (+ weekly share report), Data Quality, and Settings (Garmin, HR zones, AI).

The largest incomplete vertical is **Phase 3 workout delivery**:

- Workout **preview / save / JSON export / reconciliation** are Implemented and mounted under `/goals-races`.
- Garmin workout **write/sync is intentionally blocked** (`GARMIN_WRITE_UNSUPPORTED`).
- FIT workout generation is **not implemented** (export is `stride.workout.v1` JSON only).

Mobile shell exists (bottom tabs + More sheet + dedicated Mobile Home). Horizontal overflow is controlled (`overflow-x-hidden`). The dominant mobile problems are **excessive vertical length** on Goals (~22 screens), Performance (~14), Coach (~11), and Data Quality (~8); **dense desktop-style panels**; **Recovery buried under More**; **ID/EN mixed copy**; and **sub-40px tap targets** (AI delete ×, Coach history links, Recovery date chips).

Calculation engines and Training Decision must be preserved in any redesign — they are the source of truth AI is not allowed to invent.

---

## 2. Complete Navigation Tree

### Auth / entry

```
/  → redirect → /home
/login
```

### Desktop sidebar (`md+`, `sidebar.tsx`)

```
Beranda                 /home
Aktivitas Saya          /activities
Performa                /performance
Pemulihan               /recovery
Coach                   /coach
AI Coach                /ai-coach
Ulasan Mingguan         /weekly-review
Target & Race           /goals-races
Perjalanan Saya         /journey
Kualitas Data           /data-quality
Pengaturan & Garmin     /settings
Keluar                  POST /api/auth/logout
```

### Mobile chrome (`< md`, `mobile-nav.tsx`)

```
Sticky header: [logo → /home]  STRIDE  [Atur → /settings]

Bottom primary tabs:
  Home     /home
  Lari     /activities
  Perf     /performance
  Coach    /coach
  Lainnya  → bottom sheet dialog

Lainnya sheet:
  Pemulihan
  AI Coach
  Ulasan Mingguan
  Target & Race
  Perjalanan Saya
  Kualitas Data
  Pengaturan & Garmin
  Keluar
```

### Nested / deep-link pages (not in primary nav)

```
/activities/[id]         activity detail
/activities/compare      compare two runs
/journey/report          deterministic weekly share report
```

### Nested feature surfaces (no dedicated route)

```
/goals-races
  └─ WorkoutPreviewPanel     (plan day cell click)
  └─ ReconciliationPanel     (always at page bottom)
/settings
  └─ AISettingsPanel
  └─ HrZonesEditor
```

### Interaction patterns

| Pattern | Where |
|---------|--------|
| Shared primitives | `PageHeader`, `Panel`, `MetricCard`, `Button`, `Input`, `Select`, `EmptyState`, `ErrorState`, `LoadingState`, `Badge` in `components/shared/ui.tsx` |
| Modal / drawer | Only mobile More sheet (`role="dialog"`) |
| Accordion | `<details>` on AI Coach evidence + Weekly Review |
| Confirm | `window.confirm` for delete conversation, delete goal, AI disconnect |
| Tabs | No shared Tabs component; no tabbed page shells |
| Prefetch | `nav-prefetch.ts` warms route APIs on hover/touch |

---

## 3. Feature Inventory Matrix

| Feature | Route / surface | Purpose | User actions | I/O | Status | APIs | Models / deps |
|---------|-----------------|---------|--------------|-----|--------|------|---------------|
| Login | `/login` | Session gate | Submit username/password | In: credentials → cookie | **Implemented** | `POST /api/auth/login`, `GET /api/auth/me` | Session (no Mongo user model) |
| Home | `/home` (+ `MobileHome`) | Today decision + snapshot | Open Coach/DQ; browse recent runs | Out: decision, load, recovery, weekly goal, trends | **Implemented** | overview, weekly, decision/today, load, recovery, vo2, HR, DQ, sync, settings, me | Activity, DailyMetrics, TrainingDecision, DerivedMetricCache, UserSettings |
| Activities list | `/activities` | Running history | Open detail; compare | Out: activity cards | **Implemented** | `GET /api/v1/activities?type=running` | Activity |
| Activity detail | `/activities/[id]` | Full run view | Download FIT | Out: metrics, map, laps, samples | **Implemented** | activities/[id], fit/download | Activity, ActivityDetail, FitArtifact |
| Compare | `/activities/compare` | Side-by-side runs | Select A/B, compare | Out: deltas + decoupling | **Implemented** | activities, activities/compare | Activity, ActivityDetail |
| Activities summary API | — | Aggregate window | — | — | **Backend only** | activities/summary | Activity |
| Activity laps API | — | Laps-only | — | — | **Backend only** | activities/[id]/laps | ActivityDetail |
| Performance lab | `/performance` | Load, zones, DNA, baselines, multi-sport | Recalc derived; recalc baseline | Out: many analytics panels | **Implemented** | analytics/*, performance/*, running-dna, baseline*, multi-sport, calculations/recalculate | Activity, DailyMetrics, PersonalBaseline, DerivedMetricCache, HrZoneSettings |
| Zone-2 API | — | Alias of HR zones | — | — | **Backend only** | performance/zone-2 | — |
| Analytics zones API | — | Zone analytics | — | — | **Backend only** | analytics/zones | — |
| Recovery | `/recovery` | Recovery readiness | Sync health; pick timeline day | Out: overview, energy, movement | **Implemented** | recovery/*, movement, sync/health | DailyMetrics, PersonalBaseline |
| Coach / Training Decision | `/coach` | Authoritative daily call | Refresh; outcome feedback; history expand | Out: decision, calendar, history | **Implemented** | training-decision/*, coach/*, recommendations/evaluate | TrainingDecision, Recommendation |
| Recommendations list/dismiss | Home historically; dismiss unused | Rules queue | — | — | **Partially implemented** (evaluate used; list/dismiss **Backend only**) | recommendations, recommendations/today, dismiss | Recommendation |
| AI Coach | `/ai-coach` | Grounded chat + plan proposals | Chat, new/delete thread, approve/reject proposal | In: question; Out: answer + evidence | **Implemented** | ai/chat, conversations, plan/proposals* | AIConversation, AIMessage, AIPlanProposal, EvidenceSnapshot |
| AI usage API | — | Quota telemetry | — | — | **Backend only** | ai/usage | AIUsageLog |
| Weekly Review (AI) | `/weekly-review` | 7-day narrative | Generate / regenerate; select report | Out: AIAnalysisReport | **Implemented** | ai/reports/weekly* | AIAnalysisReport |
| Weekly share report | `/journey/report` | Deterministic share card | Copy; print | Out: ReportSnapshot | **Implemented** | reports/weekly | ReportSnapshot |
| Goals & Races | `/goals-races` | Goal CRUD + periodized plan | Create/edit/delete; pick plan day | Out: plan, confidence, prediction | **Implemented** | goals*, goals/progress | FitnessGoal, Activity |
| Workout builder | panel on `/goals-races` | Structured workout from prescription | Preview, save, sync (blocked), export JSON | Out: TrainingWorkout | **Partially implemented** | workouts*, workouts/[id]/sync, export | TrainingWorkout |
| Workout prescription API | — | Direct prescription | — | — | **Backend only** (builder uses internally) | workouts/prescription | HrZoneSettings, Activity, TrainingDecision |
| Workout GET/PATCH by id | — | Fetch/edit saved workout | — | — | **Backend only** | workouts/[id] | TrainingWorkout |
| Reconciliation | panel on `/goals-races` | Plan vs actual match | Historical scan; confirm/reject | Out: WorkoutReconciliation | **Implemented** | reconciliation* | WorkoutReconciliation, TrainingWorkout, Activity |
| Session reconciliation API | — | Per-workout reconcile | — | — | **Backend only** | training-sessions/[id]/reconciliation | TrainingWorkout |
| Journey | `/journey` | Streaks, wrapped, achievements | Open report; open activities | Out: overview/wrapped | **Implemented** | journey/* | UserAchievement, Activity |
| Data Quality | `/data-quality` | Readiness / coverage | Sync now | Out: DQ overview | **Implemented** | data-quality/overview, sync/activities\|health | FeatureCapability, SyncLog, Activity, DailyMetrics |
| DQ sub-APIs | — | coverage/capabilities/sync-health | — | — | **Backend only** (overview embeds) | data-quality/coverage\|capabilities\|sync-health | — |
| Settings | `/settings` | Prefs, Garmin, sync, FIT, AI, HR zones | Save prefs; connect/test/disconnect Garmin; sync; parse FIT; AI; HR zones | Config I/O | **Implemented** | settings*, garmin*, sync*, fit/parse, ai/settings* | UserSettings, GarminConnection, HrZoneSettings, AISettings, FitArtifact |
| Sync full / logs / FIT status | — | Ops endpoints | — | — | **Backend only** | sync/full, sync/logs, fit/status | SyncLog, FitArtifact |
| Calculations catalog | — | Metric catalog | — | — | **Backend only** | calculations/catalog | — |
| Sync worker / daily cron | workers + scripts | Background Garmin pull | — | Writes Activity/DailyMetrics | **Implemented** (ops) | runSyncBlocking | SyncLog, GarminConnection |
| AnalyticsSnapshot model | — | Period snapshot store | — | — | **Planned / unused** | — | AnalyticsSnapshot (no writers) |
| Garmin workout write | sync button | Push workout to watch | Sync | Blocked failure | **Partially implemented** (explicit block) | workouts/[id]/sync | TrainingWorkout.sync |

---

## 4. End-to-End User Flow Diagrams

### 4.1 First-time setup & Garmin connection

```
Entry: /login → /home (empty/insufficient) → /settings or /data-quality
Actions: save APP session; POST garmin/connect; POST garmin/test
Backend: encrypt API key → GarminConnection; probe FeatureCapability
Data: GarminConnection.status, last*SyncAt
Result: Settings shows connected; DQ shows readiness gaps
Errors: auth fail; Garmin test fail; empty account content (endpoint live, data empty)
```

### 4.2 Garmin synchronization

```
Entry: Settings sync buttons | DQ "Sinkronkan sekarang" | worker:sync | cron sync:daily
Actions: POST sync/activities and/or sync/health (or full API, unused by UI)
Backend: queueSyncJob → SyncLog → Garmin fetch → upsert Activity/ActivityDetail/DailyMetrics
        → invalidateDerivedMetrics → optional reconcileAfterActivitySync
Data: raw Garmin docs + watermarks + SyncLog
Result: Home/DQ freshness updates; decisions may recompute on next read
Empty/errors: SyncLog failed; auth errors; lock if same type running
```

### 4.3 Home dashboard

```
Entry: /home (post-login default)
Actions: CTA to Coach or DQ; open recent activity; shortcuts
Backend: parallel reads (overview, decision, load, recovery, vo2, HR, DQ, weekly, settings)
Result: MobileHome vs desktop dual layout
Empty: insufficient decision; no recent runs EmptyState; missing sync
```

### 4.4 Activity history & detail

```
Entry: /activities → /activities/[id] | Compare
Actions: open card; download FIT; compare A/B
Backend: activities service; fit download/parse; compare + decoupling
Data: Activity ± ActivityDetail ± FitArtifact
Empty: no activities; no route/laps/samples
```

### 4.5 Performance analysis

```
Entry: /performance (primary mobile tab)
Actions: recalculate derived; recalculate baseline
Backend: analytics + performance services via DerivedMetricCache
Result: long stacked panels (zones, load, efficiency, DNA, baselines, pace, VO2, multi-sport)
Empty: EmptyState per panel when insufficient
```

### 4.6 Recovery assessment

```
Entry: More → /recovery (not primary tab)
Actions: sync health; select energy timeline date
Backend: recovery overview (vs PersonalBaseline), energy-timeline, movement
Result: status ok/attention/easier_session/insufficient_data
Empty: timeline unavailable; no recent health rows
```

### 4.7 Coach recommendations

```
Entry: /coach or Home CTA
Actions: Perbarui (evaluate + decision recalculate); outcome buttons; expand history
Backend: Training Decision is SoT; coach calendar adapts decision; recommendations/evaluate
Result: hero recommendation + evidence + blocked options + 14-day calendar + history
Empty: INSUFFICIENT_DATA EmptyState → link DQ
```

### 4.8 AI Coach

```
Entry: More → /ai-coach
Actions: new chat; send; delete thread; create/approve/reject plan proposal
Backend: buildAIContext tools → DeepSeek (or fallback) → validateAgainstTrainingDecision
Data: AIConversation/AIMessage + evidence embeds; AIPlanProposal on approve overlays plan
Errors: AI unavailable notice; validationErrors; conflict disclosure
```

### 4.9 Workout creation & Garmin integration

```
Entry: /goals-races → click non-rest plan day → WorkoutPreviewPanel
Actions: preview; save; Sync Garmin; export JSON
Backend: prescription + builder templates → TrainingWorkout
        sync POST marks sync.status=failed, errorCode=GARMIN_WRITE_UNSUPPORTED
Result: saved local workout; JSON download; sync blocked message
Limitation: no FIT generator; no externalWorkoutId from Garmin
```

### 4.10 Training plan & automatic activity matching

```
Entry: goals progress plan (on read) + ReconciliationPanel
Actions: historical scan; confirm/reject matches
Backend: getGoalProgress builds plan; reconciler matches TrainingWorkout/plan days to Activity
Data: WorkoutReconciliation; TrainingWorkout.completionStatus/matchedActivityId
Empty: no reconciliations until scan/sync; needs_review for manual confirm
```

### 4.11 Goals & race management

```
Entry: /goals-races
Actions: create/edit/delete goal; set race date
Backend: FitnessGoal CRUD; invalidateTrainingDecisions; progress + race_prediction + plan
Result: goal cards + week grid + optional workout panels
Empty: EmptyState when no goals
```

### 4.12 Weekly review

```
Entry: /weekly-review
Actions: set dates; generate/regenerate; select saved report
Backend: ai/weekly-review + provenance freeze
Empty: no reports; empty selected state (observed live: 0 saved reviews)
```

### 4.13 Journey & reports

```
Entry: /journey → /journey/report
Actions: open wrapped; copy/print weekly share
Backend: journey overview/wrapped; reports/weekly → ReportSnapshot
Empty: no streak/heatmap/achievements copy when absent
```

### 4.14 Data quality

```
Entry: /data-quality (also Home/Settings links)
Actions: Sinkronkan sekarang
Backend: DQ snapshot readiness/coverage/capabilities
Result: feature readiness matrix + sync CTA
```

### 4.15 Settings & configuration

```
Entry: /settings or header Atur
Actions: prefs PATCH; Garmin connect/test/disconnect; sync; FIT parse; AI settings; HR zones PUT
Backend: settings/garmin/fit/ai/hr-zones services; HR zone save invalidates derived
```

---

## 5. API and Database Dependency Map

### Data classes

| Class | Models |
|-------|--------|
| **Raw Garmin** | Activity, ActivityDetail, DailyMetrics, FitArtifact |
| **Integration state** | GarminConnection, FeatureCapability, SyncLog |
| **User config** | UserSettings, HrZoneSettings, FitnessGoal, AISettings |
| **Deterministic derived** | DerivedMetricCache, PersonalBaseline, TrainingDecision, Recommendation, ReportSnapshot, UserAchievement, WorkoutReconciliation, AnalyticsSnapshot (unused) |
| **Planned workout artifact** | TrainingWorkout (prescription snapshot + sync + match state) |
| **AI-generated** | AIConversation, AIMessage, AIAnalysisReport, AIPlanProposal, AIUsageLog, EvidenceSnapshot schema |

### Critical dependency edges

```
Activity ──► Performance engines, Race plan, Journey, Reconciliation, AI tools
DailyMetrics ──► Recovery, Movement, Energy timeline, Training Decision, AI tools
HrZoneSettings ──► HR display/prescription (not rewriting Garmin historical zone summaries)
FitnessGoal ──► Race plan, AI proposals, TrainingWorkout, Reconciliation, Decision invalidation
TrainingDecision ──► Home, Coach, AI validation, Workout prescription gate, Weekly provenance
DerivedMetricCache ──► Performance, Decision inputs, AI tools
```

### API surface size

~90 route handlers under `src/app/api/` (auth + v1). UI consumes a majority; notable orphans listed in §8 and the Feature Matrix.

---

## 6. Garmin Synchronization Flow

```
┌─────────────┐     ┌──────────────────┐     ┌────────────────────┐
│ Settings UI │────►│ POST /sync/*     │────►│ synchronization/   │
│ DQ UI       │     │ (queueSyncJob)   │     │ service.runSync    │
│ worker/cron │────►│ runSyncBlocking  │────►│                    │
└─────────────┘     └──────────────────┘     └─────────┬──────────┘
                                                       │
                         ┌─────────────────────────────┼─────────────────────────────┐
                         ▼                             ▼                             ▼
                  Activities sync               Health sync                  (type reconciliation
                  watermark incremental         DailyMetrics                 exists; no UI/worker
                  Activity + Detail             FeatureCapability probe      schedule found)
                         │                             │
                         ▼                             ▼
                  invalidateDerived               invalidateDerived
                  ("activities")                  ("health")
                         │
                         ▼
                  reconcileAfterActivitySync()
```

**Scheduling**

| Mechanism | Entry | Cadence |
|-----------|-------|---------|
| Long-running worker | `npm run worker:sync` | env `SYNC_*_INTERVAL_MINUTES`; boot + loop every 15s check |
| Daily cron script | `npm run sync:daily` / `scripts/sync-daily.sh` | documented `0 0 * * *` Asia/Jakarta |
| On-demand | Settings / DQ buttons | activities + health separately |

**Post-sync:** derived metric invalidation by scope; Training Decision rows invalidated when cache scopes invalidate.

---

## 7. Workout-to-Garmin Execution Flow

```
FitnessGoal + getGoalProgress().plan
        │
        ▼
User selects plan day (non-rest)
        │
        ▼
GET /workouts?preview=1&type&date
  → workout-prescription (pace/HR/decision gate)
  → workout-builder templates/validation
        │
        ▼
POST /workouts  → TrainingWorkout persisted
        │
        ├─► POST /workouts/:id/sync
        │     → ALWAYS blocked: GARMIN_WRITE_UNSUPPORTED
        │     → sync.status = failed
        │
        └─► GET /workouts/:id/export
              → stride.workout.v1 JSON download
              → (FIT not generated)

Later: Activity sync → reconcile → WorkoutReconciliation
  Matching can use date/type/heuristics;
  Garmin workoutId / externalWorkoutId path is prepared but unused
  because write never populates external IDs.
```

**Status:** Partially implemented end-to-end through save/export/reconcile; Garmin device execution path is not available on Personal API.

---

## 8. Feature Implementation Status

### Implemented (usable E2E)

Auth, Home (desktop+mobile), Mobile nav/PWA chrome, Activities list/detail/compare, Performance, Recovery, Coach + Training Decision (+ history + outcome), AI Coach (+ proposals), Weekly Review, Journey + share report, Goals & plan/confidence, Data Quality, Settings (Garmin/HR zones/AI/FIT parse), Calculation engine + derived cache, Sync worker/cron, Reconciliation UI.

### Partially implemented

| Item | Gap |
|------|-----|
| Workout builder → Garmin | Sync intentionally fails; JSON export only |
| Recommendations product | evaluate used; list/dismiss APIs unused by UI |
| Recalculate warm set | does not warm race_prediction / pace_prescription |
| PWA offline | shell cache only; APIs never cached |
| AnalyticsSnapshot | model exported, zero writers |

### Backend only (selected)

`activities/summary`, `activities/[id]/laps`, `performance/zone-2`, `analytics/zones`, `calculations/catalog`, `sync/full`, `sync/logs`, `fit/status`, `data-quality/{coverage,capabilities,sync-health}`, `ai/usage`, `workouts/prescription`, `workouts/[id]` GET/PATCH, `training-sessions/[id]/reconciliation`, sync type `"reconciliation"`.

### Planned / not a product surface

Official Garmin Training API write; FIT workout file generation; auto-apply AI plans (explicit non-goal); multi-user; second decision engine.

### Broken / type risk

`workout-reconciliation/service.ts` has known TypeScript mismatches between completion statuses (`partial`/`completed` vs `matched`/`missed`/…) observed in recent `tsc` runs — treat as a technical defect in the Phase 3 layer even though runtime UI paths exist.

---

## 9. Mobile UX Issues

**Method:** Playwright iPhone 13 (390×664) against live authenticated app, 2026-12-06. No horizontal overflow detected on audited pages (`main` uses `overflow-x-hidden`).

### Excessive scrolling (viewport screens)

| Page | Screens |
|------|---------|
| `/goals-races` | **22.5** |
| `/performance` | **13.6** |
| `/coach` | **10.7** |
| `/data-quality` | **8.0** |
| `/settings` | **6.4** |
| `/recovery` | **6.1** |
| `/activities` | **4.9** |
| `/home` | **3.7** |

### Observed problems (actual, not redesign proposals)

1. **Desktop analytics dump on phone** — Performance stacks every lab panel with no section prioritization or progressive disclosure.
2. **Goals page is a mega-form + multi-week plan grid + workout panels + reconciliation** — first viewport cuts mid-form (“Tanggal lomba”); plan day cells use dense 2-col grid (7-day week not visible as a week).
3. **Coach page length** — decision hero + evidence + calendar + secondary insights + history ≈ 11 screens; history “Tampilkan detail” links ~20px tall.
4. **Recovery discoverability** — critical to Training Decision but only under More; Home surfaces recovery via decision text, not a Recovery primary tab.
5. **AI Coach layout** — conversation list stacks above chat; delete `×` targets ~18×24; duplicate empty conversation titles clutter list.
6. **Mixed ID/EN copy** — chrome Indonesian; many engine strings English (`Keep it easy today`, `BLOCKING:`, Garmin methodology notes, Journey streak explanation).
7. **Information hierarchy** — Home Today card packs multiple BLOCKING/WARNING lines before metrics carousel; first viewport is text-heavy.
8. **Admin actions in primary Performance header** — “Perbarui metrik turunan” / “Hitung ulang baseline” compete with athlete-facing content.
9. **Inconsistent mobile specialization** — only Home has a dedicated mobile layout; other pages are responsive desktop pages.
10. **Hidden desktop nav still in DOM** — aside links remain in accessibility tree below `md` (CSS `hidden`), contributing noise for AT and measured “tiny” link heights.
11. **Weekly Review empty state is clear** (good); Performance/Coach empty states exist per panel but overall pages still feel dense when data is present.
12. **Bottom nav label truncation** — short labels (`Perf`, `Lari`) vs desktop full names; Recovery/AI absent from primary set increases More dependency.

### What works on mobile

- Bottom nav + More sheet with safe-area padding.
- Dedicated Mobile Home with next-action CTA.
- No measured horizontal overflow on audited routes.
- Loading/Error/Empty shared components used widely.

---

## 10. Known Technical Limitations

1. **Garmin Personal API cannot write workouts** — sync endpoint documents and enforces block.
2. **No FIT workout exporter** — export is JSON `stride.workout.v1`.
3. **Single-user auth** — env username/password; no multi-user model.
4. **Training load ignores non-running sports** for Edwards/Banister math; multi-sport inventory is separate.
5. **HR zone intelligence uses Garmin device zone summaries**, with STRIDE `HrZoneSettings` as configured boundaries/display — not a full re-bin of historical samples.
6. **Race plan is computed on read**, not a separately persisted plan document (overlay via approved AI proposals).
7. **Derived recalculate warm set incomplete** vs catalog.
8. **Orphan APIs / unused AnalyticsSnapshot** increase maintenance surface.
9. **PWA offline is shell-only**.
10. **Phase 3 TypeScript status mismatches** in reconciliation service.
11. **Sync worker requires correct Mongo auth**; prior terminal shows auth failures when misconfigured.
12. **AI quality depends on external provider**; deterministic fallbacks exist but weekly review can be empty until generated.

---

## 11. Recommended Redesign Scope

Scope for a **mobile UI redesign only** (preserve engines, APIs, models, decision authority):

### In scope

1. **Information architecture for phone** — rethink primary tabs vs More (especially Recovery vs Performance depth).
2. **Page hierarchy** — progressive disclosure for Performance, Coach, Goals, Data Quality, Settings; athlete-first, admin/recalc secondary.
3. **Goals → Workout → Reconciliation** as a clearer mobile flow without 20+ screen scroll.
4. **Home first viewport** — decision + one CTA + key signals; defer long reason lists.
5. **AI Coach mobile chat pattern** — conversation management vs active thread.
6. **Localization consistency** for user-visible strings (engine reason localization strategy).
7. **Touch targets** ≥ 44px for destructive and history controls.
8. **Empty/loading/error parity** retained or improved — do not remove existing state handling.

### Explicitly out of scope for redesign

- Changing Training Decision / calculation formulas / versions.
- Enabling Garmin write without a new integration project.
- Auto-apply AI plan proposals.
- Database migrations or API contract breaks.
- Building parallel recommendation engines.

### Suggested redesign phases (planning only)

| Phase | Focus |
|-------|--------|
| A | Shell + Home + Coach mobile hierarchy |
| B | Activities + Recovery mobile |
| C | Performance progressive disclosure |
| D | Goals / workout / reconciliation mobile flow |
| E | AI Coach + Weekly Review + Settings polish |

---

## Appendix A — Route map (pages)

| Path | File |
|------|------|
| `/login` | `src/app/(auth)/login/page.tsx` |
| `/home` | `src/app/(dashboard)/home/page.tsx` |
| `/activities` | `…/activities/page.tsx` |
| `/activities/[id]` | `…/activities/[id]/page.tsx` |
| `/activities/compare` | `…/activities/compare/page.tsx` |
| `/performance` | `…/performance/page.tsx` |
| `/recovery` | `…/recovery/page.tsx` |
| `/coach` | `…/coach/page.tsx` |
| `/ai-coach` | `…/ai-coach/page.tsx` |
| `/weekly-review` | `…/weekly-review/page.tsx` |
| `/goals-races` | `…/goals-races/page.tsx` |
| `/journey` | `…/journey/page.tsx` |
| `/journey/report` | `…/journey/report/page.tsx` |
| `/data-quality` | `…/data-quality/page.tsx` |
| `/settings` | `…/settings/page.tsx` |

## Appendix B — Modules (`src/modules/`)

activities, aerobic-decoupling, aerobic-efficiency, ai, analytics, calculation-engine, daily-movement, data-quality, energy-timeline, fit, fitness-core, garmin, hr-zones, journey, multi-sport, personal-intelligence, provenance, race-goals, recommendations, recovery, reports, running-coach, settings, synchronization, training-decision, training-load, workout-builder, workout-prescription, workout-reconciliation.

## Appendix C — Audit limitations

- Browser MCP `127.0.0.1:3000` did not resolve to this host’s STRIDE process; mobile evidence used local Playwright instead.
- `/security-research-lab/ai_agent_instructions` was not present on this machine.
- Status “Implemented” means connected code paths, not that every Garmin account has sufficient data.
