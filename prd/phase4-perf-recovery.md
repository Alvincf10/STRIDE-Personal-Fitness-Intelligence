# Phase 4 — Performance & Recovery Redesign

**Date:** 2026-12-06  
**Status:** Implemented — awaiting acceptance before Phase 5

---

## 1. Feature inventory (audit)

### Performance — APIs (unchanged)

| Endpoint | Data |
|---|---|
| `GET /api/v1/analytics/weekly` | Week distance, duration, count, avg pace |
| `GET /api/v1/analytics/monthly` | 30-day totals |
| `GET /api/v1/analytics/pace` | Pace progression (≥3 km) + distance |
| `GET /api/v1/analytics/vo2max` | VO2 Max history |
| `GET /api/v1/performance/training-load?days=42` | STRIDE load, ATL, CTL, form (CTL−ATL), daily |
| `GET /api/v1/running-dna` | Dimension scores + evidence |
| `GET /api/v1/baseline` + `/history` | Personal baselines |
| `GET /api/v1/performance/hr-zones` | Zone distribution |
| `GET /api/v1/performance/aerobic-efficiency` | Banded pace comparisons |
| `GET /api/v1/performance/decoupling` | Session decoupling % |
| `GET /api/v1/multi-sport/overview` | Multi-sport volume |
| `POST /api/v1/baseline/recalculate` | Recalc baselines |
| `POST /api/v1/calculations/recalculate` | Refresh derived metrics |

### Performance — limitations

- **No official PR store** (5K/10K/HM). UI never invents PRs; shows honest empty state + best pace among comparable ≥3 km runs only.
- Form score = Banister **CTL−ATL** (TSB-style), not a separate TSB API field.
- Zones / load / DNA / VO2 may be unavailable with engine explanations.

### Recovery — APIs (unchanged)

| Endpoint | Data |
|---|---|
| `GET /api/v1/recovery/overview` | Status, label, disclaimer, factors, recent, **personal baselines** |
| `GET /api/v1/recovery/energy-timeline?date=` | Body Battery series, stress, sleep window |
| `GET /api/v1/movement/overview?days=28` | Steps / floors / intensity |
| `POST /api/v1/sync/health` | Queue health sync |

### Recovery — engine notes

- Status from recovery calculation engine; RHR/HRV vs **personal median baselines**.
- Sleep uses engine’s 6h floor until personal sleep baseline exists.
- Informational only — Training Decision remains on Coach/Home.

---

## 2. Structural redesign

### Performance

1. Overview grid (week/month distance, VO2, 7d load, runs, pace, best comparable)  
2. VO2 analysis + chart + change + baseline if present  
3. Pace progression chart + distance-context list  
4. Personal records honesty panel  
5. Training load: ATL / CTL / Form with hints + dual trend chart  
6. Running DNA dimensions  
7. Baselines + history  
8. Advanced accordion (HR zones, efficiency, decoupling, multisport)

### Recovery

1. Status hero + confidence + recommendation (engine label)  
2. Metric cards: current / personal baseline / deviation / sparkline  
3. Baseline analysis panel (explicitly personal, not population)  
4. Energy timeline with date chips + BB chart  
5. History trends + daily rows  
6. Movement summary

---

## 3. Files changed

| Path | Change |
|---|---|
| `src/app/(dashboard)/performance/page.tsx` | Wire `PerformanceDashboard` |
| `src/app/(dashboard)/recovery/page.tsx` | Wire `RecoveryDashboard` |
| `src/components/performance/*` | **New** types + dashboard |
| `src/components/recovery/*` | **New** types + dashboard |
| `src/components/charts/metric-line-chart.tsx` | **New** shared charts |
| `src/lib/i18n/performance.ts` | **New** ID/EN |
| `src/lib/i18n/recovery.ts` | **New** ID/EN |
| `src/lib/i18n/locale-context.tsx` / `index.ts` | Expose catalogs |
| `tests/e2e/dashboard.spec.ts` | Heading assertions |
| `scripts/capture-phase4-screenshots.mjs` | Capture script |
| `prd/phase4-perf-recovery.md` | This doc |
| `docs/images/phase4-perf-recovery/{before,after}/` | Screenshots |

**Not modified:** Mongo schemas, Garmin sync, calculation engines, Coach / AI / Goals / Journey / Settings pages.

---

## 4. Screenshots

**Before:** `docs/images/phase4-perf-recovery/before/`  
**After:** `docs/images/phase4-perf-recovery/after/`

| Viewport | Performance | Recovery |
|---|---|---|
| Desktop 1280 | `performance-desktop-1280.png` | `recovery-desktop-1280.png` |
| Tablet 1024 | `performance-tablet-1024.png` | `recovery-tablet-1024.png` |
| Tablet 768 | `performance-tablet-768.png` | `recovery-tablet-768.png` |
| Mobile 390 | `performance-mobile-390.png` | `recovery-mobile-390.png` |
| Mobile 375 | `performance-mobile-375.png` | `recovery-mobile-375.png` |

Overflow: `after/overflow-report.json` — **none**.

### Before → after

| Before | After |
|---|---|
| Long ID-only pages; HR zones first | Overview-first analytics hierarchy |
| Lists / CSS bar sparks | Recharts VO2, pace, ATL/CTL, BB |
| Recovery factors without baseline UI | Current vs personal baseline vs deviation |
| No i18n catalogs | Full Performance + Recovery ID/EN chrome |

---

## 5. Test results

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Playwright `dashboard.spec.ts` | **6/6** |
| Overflow all listed viewports | **none** |

---

## 6. Known limitations

- Engine status/explanation strings may remain English until engine localization.
- No official distance PR API — empty PR section is intentional.
- Sleep has no personal baseline in engine yet (documented 6h floor).
- HRV/sleep may show insufficient with real Garmin gaps.
- Advanced Performance sections start collapsed.

Do **not** proceed to Phase 5 until this phase is accepted.
