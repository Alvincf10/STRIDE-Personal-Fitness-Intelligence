# Phase 3.1 — Activities Responsive Refinement & Detail Verification

**Date:** 2026-12-06  
**Status:** Implemented — awaiting acceptance before Phase 4  
**Scope:** Activity card metric layout + verification screenshots (detail + compare results)

---

## Changes

### Activity card metrics → fixed 2×2

| Before | After |
|---|---|
| Multi-column metric row (`2 / 3 / 5`) that crushed at tablet widths | Always **2×2**: Distance · Pace · Duration · Avg HR |
| Desktop used dense table rows | Desktop uses **two card columns** (`xl:grid-cols-2`) |
| 768/1024 could squeeze 4+ metric columns | **One activity column** below `xl` so metrics stay readable |
| Labels/values could wrap awkwardly | `whitespace-nowrap` on labels and values |

Elevation gain (when present) stays as a compact meta line under location (`↑Nm`), not a fifth metric column.

CTA copy: **Buka aktivitas** / **Open activity**.

### Verification

- Opened real `/activities/{ObjectId}` (not compare) — map, summary, charts, laps retained.
- Ran **Bandingkan** on two Garmin activities — distance / pace / HR / decoupling (or unavailable) from API.

---

## Files changed

| Path | Change |
|---|---|
| `src/components/activities/activity-card.tsx` | 2×2 metrics; removed dense `ActivityRow` |
| `src/components/activities/activities-dashboard.tsx` | Card grid `grid-cols-1 xl:grid-cols-2` |
| `src/lib/i18n/activities.ts` | CTA “Buka aktivitas” / “Open activity” |
| `scripts/capture-activities-phase31.mjs` | Overview / detail / compare-result captures |
| `prd/phase3.1-activities.md` | This note |
| `docs/images/phase3-activities/after/*` | Updated screenshots |

No API, Mongo, Garmin sync, or calculation-engine changes.

---

## Screenshots (`docs/images/phase3-activities/after/`)

| Deliverable | File |
|---|---|
| Overview desktop 1280 | `overview-desktop-1280.png` |
| Overview tablet 1024 | `overview-tablet-1024.png` |
| Overview tablet 768 | `overview-tablet-768.png` |
| Overview mobile 390 / 375 | `overview-mobile-390.png`, `overview-mobile-375.png` |
| Activity Detail desktop | `detail-desktop-1280.png` |
| Activity Detail mobile | `detail-mobile-390.png` |
| Compare **result** desktop | `compare-result-desktop-1280.png` |
| Compare **result** mobile | `compare-result-mobile-390.png` |

Overflow: `overflow-report-phase31.json` — **none**.

---

## Test results

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Unit (`activities-helpers`, `activity-detail-metrics`) | **6/6** |
| Playwright `dashboard.spec.ts` | **6/6** |
| Overflow 1280 / 1024 / 768 / 390 / 375 | **none** |

---

## Known limitations

- Search / distance / sort still apply to the loaded page only (API unchanged).
- Compare page chrome not redesigned — only verified execution + result capture.
- `bestPaceSecPerKm` / elevation loss often unavailable in stored Activity docs.
- Decoupling shown only when samples support it (e.g. one side may be “tidak tersedia”).
- Shared `formatPace` may still emit English `"Unavailable"` in some cells.

Do **not** proceed to Phase 4 until this refinement is accepted.
