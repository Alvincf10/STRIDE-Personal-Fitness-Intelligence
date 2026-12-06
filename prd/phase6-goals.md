# Phase 6 — Goals Race Horizon Redesign

**Date:** 2026-12-06  
**Status:** Implemented — awaiting acceptance before AI Coach / Weekly / Settings polish  
**Direction:** A — Race Horizon (approved)

---

## 1. Audit (before)

| Viewport | Screens | First fold |
|---|---|---|
| Desktop 1280 | ~7.8 | Create form |
| Tablet 768 | ~8.5 | Create form |
| Mobile 390 | **17.5** | Create form + cut-off goal |

Issues: form-first hierarchy, nested card stack, every plan week expanded, reconciliation duplicated from Coach.

---

## 2. Design

Primary: countdown + finish estimate  
Secondary: prediction factor strip  
Tertiary: this-week day strip + compact week spine  
CRUD: create sheet; edit/delete demoted  
Reconciliation: Coach only (link in secondary hint)

---

## 3. After metrics

| Viewport | Screens | Overflow-X |
|---|---|---|
| Desktop 1280 | **1.64** | none |
| Tablet 1024 | 1.96 | none |
| Tablet 768 | 1.61 | none |
| Mobile 390 | **2.48** | none |
| Mobile 375 | 2.60 | none |

Mobile scroll **17.5 → 2.5 screens**.

---

## 4. Files

| Path | Change |
|---|---|
| `src/components/goals/*` | New dashboard, types, helpers |
| `src/app/(dashboard)/goals-races/page.tsx` | Wire `GoalsDashboard` |
| `src/lib/i18n/goals.ts` | ID/EN |
| `src/lib/i18n/locale-context.tsx` / `index.ts` | Expose goals messages |
| `tests/e2e/dashboard.spec.ts` | Heading assertion |
| `scripts/capture-phase6-*.mjs` | Audit + after shots |
| `docs/prototypes/phase6-goals/race-horizon.html` | Approved prototype |
| `docs/images/phase6-goals/{before,prototype,after}/` | Screenshots |

**Not modified:** race-goals engines, Mongo schemas, APIs, Garmin, Coach reconciliation matcher.

---

## 5. Tests

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Playwright e2e | **6/6** |
| Overflow | **none** |

---

## 6. Known notes

- Engine estimate `note` / factor labels may remain English until engine localization.
- Plan day → `WorkoutPreviewPanel` retained on Goals for future sessions; Coach owns today + reconciliation.
- Multi-goal: nearest active race is primary; others listed compactly.
