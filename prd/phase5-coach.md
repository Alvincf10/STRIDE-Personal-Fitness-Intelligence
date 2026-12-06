# Phase 5 — Coach Experience Redesign

**Date:** 2026-12-06  
**Status:** Implemented — awaiting acceptance before Phase 6

---

## 1. Audit report

### Coach / Training Decision

| Asset | Notes |
|---|---|
| Today decision | `GET /api/v1/training-decision/today` |
| Recalculate | `POST /api/v1/training-decision/recalculate` |
| Outcome | `POST /api/v1/training-decision/outcome` |
| History | `GET /api/v1/training-decision/history` |
| Calendar | `GET /api/v1/coach/calendar?days=14` |
| Safety states | READY / MODIFIED / BLOCKED / INSUFFICIENT_DATA |

### Prescription & structured workout

| Asset | Notes |
|---|---|
| Prescription | `GET /api/v1/workouts/prescription?type=today` |
| Preview / save | `GET/POST /api/v1/workouts` |
| UI | `WorkoutPreviewPanel` (warm-up / main / cooldown) — now on Coach |

### Reconciliation

| Asset | Notes |
|---|---|
| Matcher | Never completes on date alone; auto ≥0.72, review ≥0.45 |
| API | reconciliation list / confirm / reject / historical |
| UI | `ReconciliationPanel` — now on Coach |

### Garmin structured workout write

| Status | Detail |
|---|---|
| **Blocked** | `POST /api/v1/workouts/[id]/sync` → `GARMIN_WRITE_UNSUPPORTED` |
| Export | JSON via `/export` for manual import |
| UI | Explicit sync button still available; **never claims success**; banner documents blocker |

---

## 2. Structural redesign

1. Garmin capability honesty banner  
2. **Today's Training** hero — status, title, distance/duration/zone, **Target Pace / Target HR**, evidence accordion, outcomes  
3. Workout detail via existing `WorkoutPreviewPanel`  
4. Weekly overview (adherence, matched, missed, rest, planned/completed counts)  
5. Training calendar with status chips  
6. Activity reconciliation panel  
7. Secondary notes + decision history  
8. Full Coach ID/EN i18n  

No new training engines. No duplicate recommendation logic.

---

## 3. Garmin integration status

**Write/push structured workouts to Garmin Personal API is not supported.**  
Endpoint returns blocked sync state. Coach shows `GARMIN_WRITE_UNSUPPORTED` and explains export/manual import. Activity sync (read) remains unchanged.

---

## 4. Activity reconciliation evidence

Unit tests (`tests/unit/workout-reconciliation.test.ts`): **9 passed** covering matcher thresholds, date-alone rejection, and scoring.  
UI surfaces existing confirm/reject + historical scan without changing matcher logic.

---

## 5. Files changed

| Path | Change |
|---|---|
| `src/app/(dashboard)/coach/page.tsx` | Wire `CoachDashboard` |
| `src/components/coach/*` | **New** dashboard, types, labels |
| `src/lib/i18n/coach.ts` | **New** ID/EN |
| `src/lib/i18n/locale-context.tsx` / `index.ts` | Expose coach messages |
| `tests/e2e/dashboard.spec.ts` | Coach heading assertions |
| `scripts/capture-phase5-coach.mjs` | Screenshots |
| `prd/phase5-coach.md` | This doc |
| `docs/images/phase5-coach/{before,after}/` | Screenshots |

**Not modified:** Training Decision engine, reconciliation matcher thresholds, Garmin sync architecture, Mongo schemas.

---

## 6. Screenshots (`docs/images/phase5-coach/after/`)

| Deliverable | File |
|---|---|
| Coach desktop | `coach-desktop-1280.png` |
| Coach mobile | `coach-mobile-390.png` (+ 375) |
| Calendar desktop | `calendar-desktop-1280.png` |
| Calendar mobile | `calendar-mobile-390.png` |
| Workout detail desktop | `workout-detail-desktop-1280.png` |
| Workout detail mobile | `workout-detail-mobile-390.png` |
| Tablet | `coach-tablet-768.png`, `coach-tablet-1024.png`, calendar variants |

Overflow: **none**.

---

## 7. Test results

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Unit (reconciliation + prescription + training-decision) | **31/31** |
| Playwright e2e | **6/6** |
| Overflow 1280 / 1024 / 768 / 390 / 375 | **none** |

---

## 8. Known limitations

- Garmin Personal API workout write remains unsupported (documented in UI).  
- Engine title/reason strings may remain English until engine localization.  
- Full plan create/edit UX remains on Goals & Races; Coach surfaces calendar + reconciliation + prescription.  
- Weekly distance totals for “planned vs actual km” are not a separate API field — overview uses calendar evaluation counts.  
- Workout preview for REST maps to recovery template (existing builder types).

Do **not** proceed to Phase 6 until this phase is accepted.
