# STRIDE — Implementation Gaps & Improvement Backlog

**Audit date:** 2026-12-02  
**Companions:** `CURRENT_FEATURE_MAP.md`, `FEATURE_DEPENDENCY_MAP.md`  
**Constraint for planning:** Prefer wiring existing APIs/UI over building parallel engines or duplicate surfaces.

---

## 1. Feature completeness lists

### Shipped (usable end-to-end)

- Home (desktop + mobile hierarchy)
- Mobile bottom nav + More sheet + PWA manifest/standalone chrome
- Activities list, detail (map/laps/FIT download), compare
- Performance (load, zones, efficiency, decoupling, DNA, baselines, multi-sport, recalculate)
- Recovery (overview, energy timeline, movement, health sync)
- Deterministic Coach + calendar (fed by Training Decision adapter)
- Training Decision Engine (compute, persist, invalidate, scenarios, outcome API, Coach feedback + confirmation)
- HR zone editor in Settings (`HrZonesEditor` → `PUT /api/v1/settings/hr-zones`)
- AI Coach chat + tools + conflict/validation + plan proposals approve/reject
- Weekly Review (AI generate + list)
- Weekly share report (`/journey/report` + ReportSnapshot provenance incl. decision ref)
- Goals & Races (CRUD, plan, confidence, long-run ramp)
- Journey overview / wrapped / achievements
- Data Quality center
- Settings prefs, Garmin connect/sync, FIT parse batch, AI settings panel
- Calculation catalog + Derived Metric Cache + invalidation wiring
- Volume guards (review 20% / proposal 10%)
- Auth login/logout
- Sync worker script (`workers/sync-worker.ts`)

### Partial (core exists; incomplete productization)

| Item | What’s missing | Evidence |
|------|----------------|----------|
| Decision history | **Closed 2026-12-02** — Coach history panel | `coach/page.tsx` + existing history API |
| Recommendation dismiss | API only | `POST /api/v1/recommendations/[id]/dismiss` — no UI |
| HR zone settings | **Closed 2026-12-02** — Settings editor + existing invalidation | `HrZonesEditor`, `PUT /api/v1/settings/hr-zones` |
| Weekly distance goal | **Closed 2026-12-02** — Home desktop/mobile use Settings + `/analytics/weekly` | `weekly-goal-progress.ts`, Home panels |
| Zone-2 API | Thin alias of hr-zones; unused by frontend | `performance/zone-2/route.ts` |
| Activities summary / dedicated laps route | API-only | `activities/summary`, `activities/[id]/laps` |
| Sync full / FIT status | API-only | `sync/full`, `fit/status` |
| Provenance tests | Version pin only | `tests/unit/provenance.test.ts` |
| Recovery / journey / sync unit tests | Relies on indirect coverage | No dedicated `recovery*.test.ts` / journey / sync suites |
| Mobile e2e | **Updated 2026-12-02** — Perf primary; Journey via More; Coach history assertion | `tests/e2e/dashboard.spec.ts` |
| Reliability audit doc | Invalidation matrix aligned with goal→decision invalidate | `prd/reliability-audit.md` |
| Offline PWA | Shell cache only; APIs never cached | `public/sw.js` skips `/api/` |

### Placeholder / orphan

| Item | Evidence |
|------|----------|
| `AnalyticsSnapshot` model | Exported; **zero** read/write usage under `src/` |
| Legacy coach compute path | `getDailySuggestionLegacy` retained; primary path is decision adapter — keep as fallback, don’t build a second product around it |

### Planned / not present as product (from PRDs & non-goals)

- Auto-apply training plan without approval (**non-goal**)
- Second Decision Engine (**non-goal**)
- Custom AI sports model / multi-user (**non-goal**)
- Rich offline-first metric cache (**PRD MOB-015:** audit first — current SW is shell-only)
- Dedicated Training Decision history/timeline page (API ready; UI not built)
- Editable HR zones in Settings UI (backend ready)

---

## 2. Verified gaps (severity + evidence)

### P0 / safety & consistency

1. **Weekly goal not wired to Home** — **Closed 2026-12-02**  
   Home reads `weeklyDistanceGoalKm` from Settings and distance from `/api/v1/analytics/weekly` (same rolling 7-day window as Performance).

2. **Dual recommendation surfaces** — **Closed 2026-12-02**  
   Home Today uses Training Decision only; `recommendations/today` / `coach/today` removed from Home fetch. Reasons from the decision payload replace separate rule-alert cards.

### P1 / product completeness

3. **Decision history UI** — **Closed** on Coach.  
4. **HR zones Settings UI** — **Closed 2026-12-02** (`HrZonesEditor` + `replaceHrZones` invalidation).  
5. **Recommendation dismiss unused** — either wire dismiss on Coach/Home or deprecate endpoint.  
6. **e2e mobile nav** — **Updated** for Perf / Journey / Coach history.  
7. **Doc drift** — FEATURES + reliability matrix refreshed with this milestone.  
8. **Coach outcome save confirmation** — **Closed 2026-12-02** (saving / success / retry / history refresh split).

### P2 / hygiene

8. Orphan APIs (`zone-2`, `activities/summary`, `sync/full`, `fit/status`, dedicated laps) — document as internal, wire, or remove.  
9. `AnalyticsSnapshot` unused model — remove or adopt for analytics periods.  
10. Thin provenance/immutability tests — add integration asserting frozen snapshot ≠ live recalculation.  
11. Outcome feedback confirmation — **Closed 2026-12-02**.  

12. SW `stride-shell-v2` — verify after deploy; don’t expand to API caching without MOB offline design.

### Unverified (need runtime)

- Real Garmin sync rate limits / capability probe accuracy  
- DeepSeek live chat quality against production fixtures  
- iPhone Add-to-Home-Screen visual (safe areas checked in CSS; device QA pending)  
- `worker:sync` under process manager in the researcher’s environment  

---

## 3. Improvement recommendations (no duplication)

Prefer these over new parallel modules:

| # | Improvement | Why not duplicate | Touches |
|---|-------------|-------------------|---------|
| 1 | Wire `weeklyDistanceGoalKm` into Home weekly progress (desktop + mobile) | Reuse Settings field | Home, settings type on overview optional |
| 2 | Decision history panel on Coach (or thin `/coach/history`) | Reuse `GET …/history` | Coach UI only |
| 3 | HR zone editor on Settings | **Done** — `HrZonesEditor` + `replaceHrZones` | Settings UI |
| 4 | Collapse Home desktop “rule alerts” into Decision reasons / DQ | Avoid second recommendation UX | Home |
| 5 | Wire or delete orphan routes (`zone-2`, summary, sync/full, fit/status) | Reduce surface confusion | API hygiene |
| 6 | Update Playwright nav for Perf primary / Journey in More | Protect shipped mobile nav | e2e only |
| 7 | Add Mongo-backed tests for decision archive + outcome | Extend existing scenario suite | tests |
| 8 | Provenance immutability test (build report → bump calc → assert snapshot unchanged without refresh) | Strengthen existing ReportSnapshot | tests + maybe reports |
| 9 | Coach outcome UX feedback | **Done** — saving/success/retry/history refresh | Coach |
| 10 | Align `prd/reliability-audit.md` matrix with Fixed G1 | Docs only | prd |
| 11 | Optional: expose decision ID on Weekly report UI for audit trail | Provenance already stores ref | journey/report UI |
| 12 | Recovery unit fixtures for stale/insufficient | Reuse DQ status helpers | tests |

**Do not start:**

- Another Training Decision or Coach engine  
- Frontend recalculation of Edwards/Banister/form  
- A second weekly-goal system  
- Auto-apply AI plans  
- Broad offline metrics SW without a dedicated offline PRD  

---

## 4. Suggested sequencing for next planning cycle

1. Wire weekly goal → Home (closes MOB + Settings contract gap).  
2. Decision history UI + e2e nav fix (cheap, high clarity).  
3. Orphan API cleanup (`zone-2`, summary, sync/full, fit/status).  
4. Recommendation dismiss UI or deprecation.  
5. Test hardening (decision persistence, provenance immutability, recovery).  

---

## 5. Audit limitations

- Static/repo analysis; no live Mongo dump or Garmin key exercised in this pass.  
- Status “shipped” means code path is connected, not that every Garmin account will have sufficient data.  
- FEATURES.md still dated 2026-12-01; this audit supersedes it for status planning until FEATURES is refreshed.
