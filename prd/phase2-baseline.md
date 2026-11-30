STRIDE --- Personal Fitness Intelligence
Phase 2 PRD --- Delivered Baseline (Current State)

  Field                  Value
  Document version       2.0
  Status                 Implemented / baseline
  Date                   29 November 2026
  Product                STRIDE (repo: garmin-fitness-dashboard)
  Target device          Garmin Forerunner 165
  Target user            Single personal owner
  Primary sport          Running (multi-sport inventoried, not coached)
  Data synchronization   Automatic scheduled pull + manual trigger
  Intelligence model     Deterministic / rule-based (no LLM)
  Repository             Next.js 15 App Router monolith + separate sync worker

Purpose of this document: this file records Phase 2 as it exists in the code
today, not as an aspiration. The original roadmap in `prd/phase1.md` described
"Phase 2 --- Garmin Integration"; the delivered scope is broader: Garmin
integration, the synchronization engine, the analytics and intelligence layer,
the deterministic coach, race goals with date-driven training plans,
journey/gamification, FIT intelligence, and the data-quality center are all
present. Later roadmap phases (foundation through production) are therefore
already largely satisfied in the working application.

Related docs: `prd/phase1.md` (original MVP PRD), `prd/stride-v2.md`,
`prd/stride-v3.md` (product direction), `prd/phase2.md` (proposed Phase 8 AI
Running Intelligence), `docs/APP-SUMMARY.md` (detailed flow & feature summary).

1. Scope Mapping Against the Original Roadmap

| Original phase (phase1.md)  | Roadmap deliverable                  | Status in this repo |
|-----------------------------|--------------------------------------|---------------------|
| Phase 1 --- Foundation      | Repo, auth, Mongo, schemas, shell    | Delivered           |
| Phase 2 --- Garmin Integ.   | Adapter, encrypted creds, tokens, activity fetch, normalized model, fixtures | Delivered |
| Phase 3 --- Sync Engine     | Scheduled worker, manual trigger, incremental sync, idempotency, retry/lock, logs + status UI | Delivered |
| Phase 4 --- Analytics       | Aggregation, pace/distance, HR zones, weekly/monthly, trends | Delivered |
| Phase 5 --- Recommendations | Versioned rules, evidence, sufficiency, persistence, fixtures | Delivered (plus Coach v2) |
| Phase 6 --- Production      | Responsive UI, loading/error/empty states, Playwright E2E, Docker Compose | Partially delivered (see §12) |

Beyond the original roadmap, the delivered app also includes personal
baselines, Running DNA, training load + form, aerobic decoupling, aerobic
efficiency, recovery intelligence, energy timeline, daily movement,
multi-sport inventory, weekly report, journey/wrapped, FIT parse, PWA shell,
Data Quality Center, and date-driven periodized race plans.

2. Goals and Non-Goals (as implemented)

2.1 Goals
- G-01 Connect to Garmin Personal API securely. (Delivered)
- G-02 Automatically synchronize activities and health metrics. (Delivered)
- G-03 Store history without duplicates. (Delivered via unique garminActivityId)
- G-04 Display running overview and activity detail. (Delivered)
- G-05 Analyze pace, distance, duration, heart rate. (Delivered)
- G-06 Configure and analyze HR zones. (Delivered)
- G-07 Generate explainable deterministic recommendations. (Delivered)
- G-08 Show weekly/monthly progress. (Delivered)
- G-09 Track VO2 Max when available. (Delivered)
- G-10 Incorporate sleep, HRV, stress, recovery. (Delivered)
- G-11 (added) Estimate race times and build training plans toward a date. (Delivered)

2.2 Non-goals (unchanged, still respected)
- No multi-user / SaaS, no social features.
- No replacing Garmin Connect; no watch control or workout push.
- No medical diagnosis or treatment claims.
- No LLM-generated training decisions (Phase 8 AI is proposed, not built).
- No other wearable vendors.

3. Stack and Infrastructure (as built)

- Framework: Next.js 15.5 (App Router), React 19.1, TypeScript.
- Styling: Tailwind CSS v4, custom tokens (dark forest palette, lime accent
  `#B8FF3C`), Plus Jakarta Sans.
- Database: MongoDB + Mongoose 9.12, modular monolith.
- Auth: JWT (jose 6, HS256) in an httpOnly cookie `gfid_session`, 7-day expiry;
  single-user credentials compared with `timingSafeEqual`.
- Encryption: AES-256-GCM for Garmin API key and access token; key from
  `ENCRYPTION_KEY` (32-byte base64).
- Charts/maps: Recharts + Leaflet (OpenStreetMap tiles, free provider).
- Validation: Zod 4. FIT parsing: fit-file-parser 6 + jszip.
- Tests: Vitest (unit) + Playwright (E2E).
- Worker: separate Node process (`workers/sync-worker.ts`, run via tsx).
- Deploy: Dockerfile + Next standalone build; docker-compose (app + mongo).
- PWA: manifest, lightweight service worker, apple-icon, Add to Home Screen.

Environment variables (validated by Zod in `src/config/env.ts`):
`APP_URL`, `APP_USERNAME`, `APP_PASSWORD`, `AUTH_SECRET`, `MONGODB_URI`,
`ENCRYPTION_KEY`, `GARMIN_API_BASE_URL` (default
`https://personal.connectapi.garmin.com`), `SYNC_ACTIVITIES_INTERVAL_MINUTES`
(30), `SYNC_HEALTH_INTERVAL_MINUTES` (120).

4. Architecture

    Garmin Watch --sync--> Garmin Connect --Personal API (pull)--> STRIDE
                                                                    |
              +-----------------------------------------------------+
              | Garmin Adapter (auth, HTTP, normalization)          |
              | Sync Service (lock, watermark, SyncLog)             |
              | Normalizer -> Mongo (activities, daily_metrics,     |
              |               activity_details, fit_artifacts)      |
              | Analytics / Baselines / Derived calculators         |
              | Coach & Rule engines (deterministic)                |
              | Route Handlers /api/v1 (session-guarded)            |
              | React Server Pages (dashboard shell + charts)       |
              +-----------------------------------------------------+

Key separation: the Garmin adapter is swappable; every STRIDE-owned
calculation is versioned (`calculationVersion`) for auditability.

Current footprint: 60 API route handlers, 14 pages, 15 Mongoose models,
9 unit test files (34 tests), 1 Playwright E2E spec (3 tests).

5. Garmin Integration (Phase 2 core)

- Base URL: `https://personal.connectapi.garmin.com`.
- Token exchange: `POST /personalapitoken-service/.../token` with header
  `Authorization: ApiKey <key>` returns a bearer JWT (~24h). The `exp` is
  parsed and the token is encrypted + stored (`encryptedAccessToken`,
  `tokenExpiresAt`) for reuse.
- Connection test: authenticated call to
  `/userprofile-service/userprofile/settings`.
- Request handling: on `401`, force one token renewal then retry; `429` ->
  `GARMIN_RATE_LIMITED`; other -> `GARMIN_API_ERROR`; `204` -> null.
- Activity list: paginated 50/page (max 500), default 90-day window when no
  watermark, with a 1-day overlap subtracted from `since`.
- Activity type mapping: running, trail/treadmill/track/indoor running,
  virtual_run -> `"running"`; all other types preserved.
- Detail: summary + laps/splits; charts endpoint supplies HR/pace/cadence/
  altitude samples and GPS polyline.
- Credential hygiene: API key/token never sent to the browser or written to
  logs; connection status sanitized to connected|expired|error|disconnected.
- Disconnect: deletes the connection document; sync stops because the adapter
  requires a connection.

6. Synchronization Engine (Phase 3 core)

Two execution paths share `runSync`:
- On-demand (inside Next.js): `POST /sync/activities`, `/sync/health`,
  `/sync/full` -> `queueSyncJob` creates a `running` SyncLog and runs the sync
  fire-and-forget; `GET /sync/status`, `GET /sync/logs` expose state/history.
- Scheduled (separate worker): `npm run worker:sync` runs activities then
  health at boot, then on interval (activities 30m, health 120m; 15s poll).

Concurrency & idempotency:
- In-memory per-type lock (`Set`): a second same-type job fails with
  `SYNC_LOCKED`. Note: in-memory, so it does not protect across processes or
  instances (app + worker can overlap).
- Upsert by unique `garminActivityId` -> re-sync never duplicates.
- `activityWatermark` on the connection gates incremental pulls;
  `reconciliation` re-pulls all activity types without `since`.
- `SyncLog` records fetched/created/updated, errorCode, sanitized message.

Activities sync: pull all activity types (multi-sport coverage); for new
activities only, attempt detail (laps, fallback to splits) and charts
(samples + route) best-effort; persist summary regardless; update watermark
and connection timestamps.

Health sync: 28-day window combining daily summaries (RHR, HR, steps, floors,
intensity, stress, Body Battery), Body Battery daily report (+intraday
series), stress daily stats, sleep summaries, HRV, and VO2 Max into one
`daily_metrics` document per UTC date. Each endpoint is individually
try/catch-guarded. `probeCapabilities` additionally probes 6 endpoints and
stores results in `feature_capabilities`; a successful probe does not imply
data exists (this is why the Data Quality Center exists).

7. Data Model (MongoDB)

| Collection            | Key fields                                                | Notes |
|-----------------------|-----------------------------------------------------------|-------|
| activities            | garminActivityId (unique), type, startedAt (UTC), distance, duration, pace, HR, cadence, elevation, calories, rawPayload | Indexes: unique garminActivityId, startedAt desc, compound type+startedAt |
| activity_details      | activityId, laps[], samples[], routePoints[], routeSource | Split from summary due to volume |
| daily_metrics         | date (unique YYYY-MM-DD), RHR, HR, VO2Max, HRV, sleep, Body Battery + series, stress, steps, floors, intensity | One doc per day, all optional |
| garmin_connections    | status, encryptedApiKey, encryptedAccessToken, tokenExpiresAt, sync timestamps, activityWatermark | Single row |
| user_settings         | timezone (default Asia/Jakarta), distanceUnit, paceUnit, weeklyDistanceGoalKm | Single row |
| hr_zone_settings      | method, maxHR, restingHR, zones[] | Default 5 zones; ordered/non-overlap validation |
| analytics_snapshots   | period, window, aggregates, zoneDistributionSeconds, calculationVersion | Periodic snapshots |
| personal_baselines    | metric, window, sampleCount, method, value, dispersion (MAD), unit, version | Index metric+generatedAt desc |
| recommendations       | ruleId, ruleVersion, category, severity, explanation, evidence[], sufficiency, confidence, status, expiry | Legacy rule engine |
| fitness_goals         | type (1k/5k/10k/half/marathon/custom), title, targetDistance/Time/Date, status, notes | Goals & Races |
| user_achievements     | achievementId, title, unlockedAt, sourceActivityId, evidence | Idempotent unlock |
| fit_artifacts         | garminActivityId, activityId, status, storagePath, size, checksum, parseStatus, parserVersion | ZIPs in data/fit/{id}.zip |
| feature_capabilities  | provider, endpointKey, status, sampleFields, lastChecked/SuccessAt | Probe results |
| sync_logs             | type, status, started/completedAt, fetched/created/updated, errorCode, sanitizedErrorMessage | Sync history |

All timestamps stored in UTC; daily grouping uses UTC date keys (some surfaces
use the timezone from settings, e.g. energy timeline).

8. Surfaces

8.1 Pages (`src/app/(dashboard)`)
| Route               | Content |
|---------------------|---------|
| /home               | Today coach card, Body Battery, form (CTL−ATL), week distance, RHR, VO2 Max, data-quality strip, recent runs, shortcuts |
| /activities         | Run list with easy/moderate/intense from avg HR |
| /activities/[id]    | Summary, HR/pace charts, Leaflet route map, laps, FIT download + parse |
| /activities/compare | Side-by-side distance/pace/HR/decoupling |
| /performance        | Running DNA, HR zones + Zone 2 share, training load, aerobic efficiency, decoupling, baselines, weekly/monthly volume, multi-sport |
| /recovery           | Baseline-relative recovery, Body Battery/stress/sleep, energy timeline, daily movement |
| /coach              | Daily suggestion v2 + evidence + rule recommendations |
| /goals-races        | Goal CRUD (incl. custom distance + race date), Riegel estimate + confidence factors, date-driven training plan |
| /journey            | Streak, heatmap, achievements, monthly/annual wrapped |
| /journey/report     | 7-day report + copy/print share line |
| /data-quality       | Sync freshness, coverage, capabilities, feature readiness/blockers |
| /settings           | Encrypted API key, test connection, sync activities/health, parse FIT, units/timezone, HR zones |
| /login              | Login form |

8.2 API `/api/v1` (all session-guarded)
- Garmin: POST /garmin/connect, /garmin/test, /garmin/disconnect; GET /garmin/status
- Sync: POST /sync/activities, /sync/health, /sync/full; GET /sync/status, /sync/logs
- Activities: GET /activities, /activities/[id], /activities/[id]/laps, /activities/summary, /activities/compare
- Analytics: /analytics/overview|weekly|monthly|pace|heart-rate|zones|vo2max
- Performance: /performance/hr-zones|zone-2|training-load|aerobic-efficiency|decoupling
- Recovery: /recovery/overview, /recovery/energy-timeline
- Coach: /coach/today, /coach/calendar
- Goals: GET/POST /goals, PATCH/DELETE /goals/[id], GET /goals/progress
- Recommendations: GET /recommendations, /recommendations/today; POST /recommendations/evaluate, /recommendations/[id]/dismiss
- Baseline: GET /baseline, /baseline/history; POST /baseline/recalculate
- Journey: /journey/overview, /journey/wrapped, /journey/wrapped/annual
- Data Quality: /data-quality/overview|coverage|capabilities|sync-health
- Other: /running-dna, /multi-sport/overview, /movement/overview, /reports/weekly, /capabilities
- FIT: /fit/download, /fit/parse, /fit/status
- Settings: GET/PATCH /settings; GET/PUT /settings/hr-zones

Standard response envelope: `{ success, data, meta: { timestamp } }` or
`{ success:false, error:{ code, message } }`.

9. Intelligence and Calculations (implemented)

9.1 HR Zone Intelligence
- Primary source: Garmin activity `hrTimeInZone_1..5` (not reconstructed
  samples). Aggregates N days (default 28): seconds + percentage + Zone 2
  share. Activities lacking zone fields are excluded (not counted as zero).
  STRIDE zone boundaries are shown for reference only.

9.2 STRIDE Estimated Load + Form
- Daily load = Edwards zone-weighted minutes: Σ(min in zone × weight), z1..z5 =
  1..5. Explicitly not Garmin Training Load (kept separate, never merged).
- ATL τ=7, CTL τ=42 via EWMA (alpha = 1 − exp(−1/τ)).
- Form = CTL − ATL (Banister-style). Acute:chronic ratio descriptive only.
- Rapid change: last 7 days vs prior 7 days, |Δ| ≥ 30% triggers.
- Percentile of current 7-day load within the user's own rolling history.
- History computed ≥ window + 42 days for CTL warm-up.

9.3 Aerobic Decoupling
- Half-split speed/HR: EF = mean(speed)/mean(HR) per half; decoupling% =
  (EF1 − EF2)/EF1 × 100. Requires ≥40 paired samples and ≥20 min span, trims
  5% from each end. Needs `activity_details.samples`; otherwise insufficient.

9.4 Aerobic Efficiency
- Activity avg-HR band -> median pace; require ≥3 runs per band. Compare
  current vs previous window -> paceDeltaSecPerKm (negative = faster).
  Explicitly avg-HR based, not sample-level.

9.5 Personal Baselines
- 56-day window, median + MAD. resting_hr/hrv need ≥7 samples; weekly_distance
  needs ≥3 weeks. Stored with method + calculationVersion; `getLatestBaselines`
  returns newest per metric.

9.6 Running DNA
- Descriptive index, 56-day window, 5 dimensions: endurance (runs ≥8 km ×20,
  capped 100), consistency (unique run days ×8, capped 100), aerobic_efficiency
  (% runs with avg HR), speed (60 if pace <5:30/km else 30), recovery (55 if
  HRV/RHR baselines exist, else 0).

9.7 Recovery Intelligence
- Latest daily_metrics vs personal baseline: RHR attention if > median+5 bpm;
  HRV attention if < 90% median; sleep attention if < 6h (temporary floor).
  Status: 0 attention -> ok; 1 -> attention; ≥2 -> easier_session; none ->
  insufficient_data. Always carries a non-medical disclaimer.

9.8 Smart Running Coach v2 (priority chain, first match wins; 18h expiry)
1. COACH-REC-001 recovery easier_session -> rest; attention -> Z2 3–6 km.
2. COACH-LOAD-001 form < −12 -> recovery Z2 3–6 km.
3. COACH-Z2-001 Zone 2 share < 35% (≥1 eligible) -> easy Z2 5–9 km.
4. COACH-DONE-001 already ran today -> rest + fueling/sleep.
5. COACH-VOL-001 weekly volume up > 20% -> easy Z2 4–8 km.
6. COACH-EASY-001 ≥3 days since last run -> easy Z2 4–7 km.
7. COACH-LONG-001 Sat/Sun -> long run 8–12 km (or 30–40% weekly baseline).
8. COACH-TEMPO-001 Tue/Thu and form ≥ −8 -> tempo Z3–4.
9. COACH-EASY-002 default easy Z2 5–8 km.
Each output includes ruleId, ruleVersion, evidence[], sufficiency, confidence.
`/coach/calendar` composes slots from this suggestion + a weekly template.

9.9 Rule Engine (legacy notices, persisted)
- RUN-003 weekly volume up > 20% (requires prior week ≥ 5 km, else
  insufficient_data). RUN-001 Zone 2 < 40% of classified time. RUN-006 latest
  3 runs' avg pace ≥ 3% faster than prior 3. Only triggered results persist
  (sufficient, medium confidence, 7-day expiry); dismissible. Separate from
  Coach v2.

9.10 Race Predictor & Goals
- Goal CRUD: type presets + custom, target distance/time/date, status, notes.
  Custom goals require an explicit target distance (API-validated); there is no
  silent default.
- Riegel estimate: best coverage effort (≥50% target, tie-break fastest pace),
  T2 = T1 × (d2/d1)^1.06. Confidence from 6 factors (coverage, comparable
  efforts, 28-day volume, 28-day run days, training form, recent decoupling):
  insufficient if evidence missing or ≥4 factors missing; high if ≥4 ok and
  coverage ≥90%; medium if ≥3 ok or coverage ≥75%; else low. Range band =
  base (high 4% / medium 6% / low 10%) + fatigue pad (form < −12 -> +3%,
  decoupling > 8% -> +2%).

9.11 Training Plan (date-driven, `race-goals/plan.ts`)
- Distance profile table (peak long run, min start volume, max peak, growth,
  taper weeks): ≤1.5 km, ≤6 km, ≤11 km, ≤22 km (half), else marathon.
- Total weeks = floor(daysToRace/7) + 1 (clamp 1–24); the final week is the
  race week; taper weeks precede it; remaining weeks are build.
- Volume ramps from max(currentWeekly, minStart) toward peak = start × growth
  (clamped); 80% cutback every 4th build week; taper ~40–70% of peak.
- Weekly skeleton: Mon/Fri rest; Tue quality (tempo in base/taper, intervals in
  build/peak); Thu recovery; Sun long run (~34% volume); other days easy.
  Race week: race day = goal distance, H−1 shakeout 3 km, H−2 rest.
- `dataSufficiency`: ≥8 recent runs sufficient, 3–7 thin, <3 insufficient
  (plan falls back to conservative minimum volumes). Plan always carries a
  "guidance only, not medical advice" note.
- Plan is regenerated on read from the latest 28-day volume and longest recent
  run, and is surfaced inline on each goal card.

9.12 Journey & Gamification
- Streak: consecutive calendar days with ≥1 run (may start today or yesterday).
- Heatmap: run count per date.
- Achievements (6, idempotent): first_run, first_5k, first_10k, distance_50k,
  distance_100k, consistent_week (≥3 unique days). Evidence stored.
- Wrapped monthly/annual: totals, avg pace, longest & fastest run, run days,
  nights with sleep data; annual adds monthly distance.

9.13 Weekly Report
- 7-day window: run count, distance, duration, wellness averages (Body
  Battery/stress/steps), performance (7-day load, form, Zone 2%), current coach
  suggestion, plus a one-line shareText for copy/print.

9.14 FIT File Intelligence
- Download activity ZIP -> store data/fit/{id}.zip + SHA-256 checksum.
- Parse: unzip, fit-file-parser -> records->samples (HR, pace from speed
  1000/speed when >0.3 m/s, cadence (cadence+fractional)×2, altitude), GPS
  semicircles -> degrees when |value| > 180, laps with computed pace. Result
  written to activity_details; artifact -> parsed. Useful when /details returns
  no samples. Batch parse available.

9.15 Data Quality & Coverage Center
- Four blocks combined: sync health; coverage per metric
  (available|partial|empty|not_synced with counts/endpoint/explanation); endpoint
  capabilities; per-feature readiness
  (ready|limited|insufficient_data|not_synced|not_supported|error). `topBlockers`
  summarizes not-ready features. Not training advice — honest data state.

9.16 Multi-Sport / Daily Movement / Energy Timeline
- Multi-sport taxonomy in a window (default 90 days): count, duration,
  distance, last seen; ready when non-running exists.
- Daily movement: steps/floors/intensity; ready when ≥7 days of steps; avg
  steps, goal-hit days, totals.
- Energy timeline: per date, Body Battery intraday + gap markers (>45 min gap ->
  missing, never interpolated), daily stress, sleep window, activities. ready
  when BB and stress exist, limited otherwise.

10. "Honest Data" Conventions (enforced throughout)

1. Never fabricate numbers; avg HR alone cannot produce time-in-zone.
2. Every derived value carries calculationVersion + method + sourceLabel.
3. Every result carries a status (ready/limited/insufficient + explanation +
   limitations).
4. Missing ≠ zero; zone aggregation excludes activities without zone fields.
5. Source separation is explicit (STRIDE load ≠ Garmin load; Garmin zone
   summary ≠ STRIDE zone settings).
6. No medical claims; recovery/coach/race surfaces carry disclaimers.

11. Testing

- Unit (Vitest, `tests/unit`, 9 files / 34 tests): rules, training-load,
  hr-zones, aerobic-decoupling, activity-detail-metrics,
  data-quality-readiness, route-geo, units, race-plan. Race-plan tests cover
  past-date withholding, weekly phases ending on race day, marathon
  volume/long-run caps, thin-history minimums, and custom goals (missing
  distance -> asks for distance; explicit distance -> correct race-day
  distance).
- E2E (Playwright, `tests/e2e/dashboard.spec.ts`): login -> Home; friendly
  navigation across core pages; unauthorized home redirects to login.

12. Known Limitations and Open Items

- Granular data depends on account/device; probes can succeed with empty
  payloads (e.g. HR samples/laps = 0, daily_metrics empty despite success).
  The Data Quality Center exists to make this honest rather than hidden.
- Sync lock is in-memory -> app + worker can overlap on the same type.
- `/activities/[id]` enriches on read (live Garmin call) -> slow if Garmin is
  slow/down; wrapped in try/catch so the summary still renders.
- Many day calculations use UTC despite a timezone setting -> possible off-by-
  one for non-UTC users (streak, weeks, "today").
- Aerobic efficiency and part of DNA are avg-HR based, not sample-level;
  decoupling is the only sample-level metric and needs charts/FIT.
- Legacy recommendation engine persists only `triggered` results, so there is
  no stored record of "why no suggestion".
- FIT storage is local (`data/fit`), not object storage -> not serverless/
  multi-instance friendly.
- Auth is env-based single-user, not a users table.
- Production-hardening items not yet complete: HTTPS reverse proxy, monitoring,
  automated backup, and broader E2E coverage of every surface.
- No LLM by design today; all training decisions are deterministic and
  reproducible. (AI interpretation is proposed separately in `prd/phase2.md`.)

13. Definition of Done for this Phase 2 baseline

- Real Garmin data is retrieved and persisted idempotently. (Met)
- Sync runs both on-demand and on a schedule with logs and status. (Met)
- Analytics reconcile with source activities and pass calculation tests. (Met)
- Rules/coach produce reproducible, explainable output with evidence. (Met)
- Goals support CRUD, race estimation with confidence, and a date-driven
  periodized plan derived from the user's own recent volume. (Met)
- Missing data degrades gracefully to "unavailable", never fabricated. (Met)
- UI is responsive with loading/error/empty states; Playwright smoke tests
  cover login, navigation, and auth redirect. (Met)
- Production deployment hardening (proxy/TLS, monitoring, backup) remains open
  and is the natural next phase.
