# Phase 3 — Activities Experience Redesign

**Date:** 2026-12-06  
**Status:** Implemented (+ Phase 3.1 card/layout refinement) — awaiting acceptance before Phase 4  
**Scope:** Activities overview + activity detail only (compare page link preserved)  
**See also:** `prd/phase3.1-activities.md`

---

## 1. Implementation inventory (pre-change audit)

### Pages

| Route | File | Pre-redesign behavior |
|---|---|---|
| `/activities` | `src/app/(dashboard)/activities/page.tsx` | Simple `RunCard` grid; `type=running&limit=50`; no summary, filters, pagination UI, or sync |
| `/activities/[id]` | `src/app/(dashboard)/activities/[id]/page.tsx` | Metric cards, TE/zones/dynamics, RouteMap, HR spark bars, lap list, FIT download |
| `/activities/compare` | compare page | Preserved (not redesigned) |

### Components (pre)

| Component | Role |
|---|---|
| `src/components/running/run-card.tsx` | List card (still available; overview now uses ActivityCard/Row) |
| `src/components/activities/route-map.tsx` | Leaflet OSM map with empty fallback |

### Data model

**Activity:** name, type, startedAt, timezone, distance, duration, paces, HR, cadence, elevationGain, calories, rawPayload, garminActivityId.  
**Location:** not a schema field — shown only when `rawPayload.locationName` / `location` exists.  
**ActivityDetail:** laps, samples (HR/pace/cadence/altitude), routePoints, routeSource.

### API contracts (unchanged)

| Endpoint | Role |
|---|---|
| `GET /api/v1/activities` | `from`, `to`, `type`, `page`, `limit` |
| `GET /api/v1/activities/summary` | requires `from`+`to`; period totals |
| `GET /api/v1/activities/[id]` | activity + detail + evaluation (enrich on open) |
| `GET /api/v1/activities/[id]/laps` | laps |
| `GET /api/v1/activities/compare` | compare |
| `POST /api/v1/sync/activities` | queue sync |
| `GET /api/v1/sync/status` | last sync |
| `POST /api/v1/fit/download` | FIT download |

### Filter reality

| Capability | Backend | UI |
|---|---|---|
| Date range | Yes | Server |
| Activity type | Yes | Server |
| Pagination | Yes | Server |
| Search / distance / sort | No | Client on loaded page only (labeled) |

---

## 2. Structural redesign (shipped)

### Overview

1. Header: title, description, sync pill, Sync Garmin, Compare, mobile filter sheet  
2. Period chips (7/30/90/365/all) → summary metrics from `/activities/summary`  
3. Filters: date, type (server); search, distance, sort (client, disclosed)  
4. Desktop dense rows + mobile/tablet cards with name, date, location, distance, duration, pace, HR, elevation, detail CTA  
5. Pagination via existing API

### Detail

1. Back link + header (name, date, location, type, FIT)  
2. Performance summary (distance, duration, pace, avg HR, elev gain, cadence + max HR / best pace / calories / elev loss)  
3. GPS route map (real points only)  
4. Pace / HR / elevation analysis with Recharts (presentation downsample of samples)  
5. HR zones when Garmin zones exist  
6. Laps: table ≥md, cards on mobile  
7. Advanced metrics accordion (TE + dynamics)

---

## 3. Files changed

| Path | Change |
|---|---|
| `src/app/(dashboard)/activities/page.tsx` | Wire `ActivitiesDashboard` |
| `src/app/(dashboard)/activities/[id]/page.tsx` | Wire `ActivityDetailView` |
| `src/components/activities/activities-dashboard.tsx` | **New** overview |
| `src/components/activities/activity-detail-view.tsx` | **New** detail |
| `src/components/activities/activity-card.tsx` | **New** card + row |
| `src/components/activities/types.ts` | **New** types + helpers |
| `src/components/activities/charts/sample-series-chart.tsx` | **New** pace/HR/elev charts |
| `src/lib/i18n/activities.ts` | **New** ID/EN catalog |
| `src/lib/i18n/locale-context.tsx` | Expose `activities` messages |
| `src/lib/i18n/index.ts` | Re-exports |
| `tests/e2e/dashboard.spec.ts` | Activities heading assertion |
| `tests/unit/activities-helpers.test.ts` | **New** helpers tests |
| `scripts/capture-activities-screenshots.mjs` | **New** capture script |
| `prd/phase3-activities.md` | This delivery doc |
| `docs/images/phase3-activities/{before,after}/` | Screenshots |

**Not modified:** Mongo schemas, Garmin sync architecture, calculation engines, other feature pages.

---

## 4. Screenshots

**Before:** `docs/images/phase3-activities/before/`  
**After:** `docs/images/phase3-activities/after/`

| Viewport | Overview | Detail |
|---|---|---|
| Desktop 1280×800 | `overview-desktop-1280.png` | `detail-desktop-1280.png` |
| Tablet 1024×768 | `overview-tablet-1024.png` | — |
| Tablet 768×1024 | `overview-tablet-768.png` | `detail-tablet-768.png` |
| Mobile 390×844 | `overview-mobile-390.png` | `detail-mobile-390.png` |
| Mobile 375×812 | `overview-mobile-375.png` | — |

Overflow report: `after/overflow-report.json` — **no horizontal overflow**.

### Before → after (IA)

| Before | After |
|---|---|
| Marketing title + equal RunCard grid | Analytics workspace: sync + period summary + filters + dense list |
| No period totals | Summary cards from real `/activities/summary` |
| No filters/pagination UI | Date/type + pagination; client search/distance/sort disclosed |
| Detail: stacked panels + HR spark bars | Map + pace/HR/elev charts + lap table/cards + advanced accordion |

---

## 5. Test results

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Unit (`activities-helpers`, `activity-detail-metrics`, `route-geo`) | **8/8** |
| Playwright `tests/e2e/dashboard.spec.ts` | **6/6** |
| Overflow 1280 / 1024 / 768 / 390 / 375 | **none** |

---

## 6. Known limitations

- Search / distance / sort apply to the **loaded page only** (API has no those params).  
- `bestPaceSecPerKm` often unset in synced Activity docs → shown unavailable (not invented).  
- Elevation **loss** is not stored on Activity → always unavailable; profile chart uses sample altitudes when present.  
- Lap elevation not in lap schema → unavailable.  
- `formatPace` / `formatDistance` still emit English `"Unavailable"` in some cells (shared units helper).  
- Compare page UI not redesigned (link retained).  
- Engine/source label strings may remain English from backend evaluation.

---

## 7. Scope control

Phase 3 stops at Activities. Do **not** proceed to Phase 4 / other feature pages until this redesign is accepted.
