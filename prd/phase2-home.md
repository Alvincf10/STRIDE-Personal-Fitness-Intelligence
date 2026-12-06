# Phase 2 — Home Dashboard Redesign (structural)

**Date:** 2026-12-06  
**Visual reference:** attached STRIDE Dashboard Redesign mockup  
**Status:** Implemented — awaiting acceptance before Phase 3

## Structural change (not a polish pass)

| Before (prior Home) | After (mockup IA) |
|---|---|
| Long decision dump + many equal panels | **Dominant Today's Training** split: recommendation vs targets |
| BLOCKING/WARNING always visible | Concise reason + **accordion evidence** |
| Pace/HR buried in meta grid | **Target Pace / Target HR** as primary target cards |
| Separate long Recovery / Weekly / Recent sections | **Compact 6-card metric grid** |
| Dual mobile/desktop trees historically | Single responsive composition |

## Layout

1. Greeting + sync pill → Data Quality  
2. Today's Training hero  
   - Left: title, RECOVERY / status badges, short reason, CTA **Lihat detail latihan**  
   - Right: workout type, duration / distance / intensity, Target Pace + Target HR  
   - Bottom: **Alasan keputusan & bukti** (expandable; all safety retained)  
3. Metric grid: Body Battery, Form, RHR, Weekly progress chart, Recovery summary, Latest activity  

## Data integrity

All values from existing APIs (`training-decision/today`, `workouts/prescription`, recovery, load, HR, overview, weekly, DQ). No hardcoded pace/HR/battery/load. Unavailable stays explicit.

## Screenshots

**Before:** `docs/images/phase2-home/before/`  
**After:** `docs/images/phase2-home/after/` and root `docs/images/phase2-home/*-{1280,768,390,375}.png`

## Tests

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Unit (home helpers / i18n) | Pass |
| Playwright e2e | **6/6** |
| Overflow 1280 / 768 / 390 / 375 | **none** |

## Known limitations

- Engine title/reason strings may remain English until engine localization.  
- Target range bar is a presence indicator, not a physiological scale.  
- Weekly card uses existing weekly trend series (not invented daily Mon–Sun points).  
- Other feature pages unchanged.
