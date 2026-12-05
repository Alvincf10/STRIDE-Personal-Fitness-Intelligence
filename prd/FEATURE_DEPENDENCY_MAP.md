# STRIDE — Feature Dependency Map

**Audit date:** 2026-12-02  
**Companion:** `CURRENT_FEATURE_MAP.md`  
**Rule:** Arrows mean “depends on / consumes.” Cycles called out explicitly.

---

## 1. Data plane (bottom → up)

```
Garmin Connect API
    │
    ├─► garmin/connection-service + adapter
    │       │
    │       ├─► synchronization/service ──► Activity, ActivityDetail, DailyMetrics, SyncLog
    │       │         │
    │       │         └─► invalidateDerivedMetrics(activities|health|all)
    │       │
    │       └─► fit/service (+ fit/parse) ──► FitArtifact, ActivityDetail samples/route/laps
    │                 │
    │                 └─► invalidateDerivedMetrics(fit)
    │
    └─► FeatureCapability (probe via fitness-core/capabilities)
```

**Source of truth for raw fitness data:** Garmin-synced Mongo documents (`Activity`, `ActivityDetail`, `DailyMetrics`). STRIDE formulas never rewrite raw Garmin payloads (`architecture-calculations.md`).

---

## 2. Calculation & cache layer

```
Calculation Engine (catalog + CALCULATION_VERSIONS)
    │
    ├─► training-load/service ── getOrComputeDerived(load:*)
    ├─► hr-zones/service ────── getOrComputeDerived(zones:*)
    ├─► aerobic-efficiency ──── getOrComputeDerived(efficiency:*)
    ├─► aerobic-decoupling ──── getOrComputeDerived(decoupling:*)
    ├─► recovery/service ────── getOrComputeDerived(recovery:current)
    ├─► personal-intelligence/baselines ── dna + PersonalBaseline
    └─► race-goals confidence/prediction ── race_prediction version key

DerivedMetricCache ◄── invalidate on: sync, FIT, HR zone save, baseline recalc, POST /calculations/recalculate
```

**Consumers of derived metrics:** Performance UI, Training Decision, Coach rules, AI tools, Weekly report, Race confidence, Home cards.

---

## 3. Quality & readiness

```
Activity / DailyMetrics / sync freshness / FIT coverage
    │
    └─► data-quality/snapshot (+ registry, readiness, actions, coverage)
            │
            ├─► Data Quality UI
            ├─► Training Decision (sufficiency / blockers)
            ├─► AI context (shared DQ compact snapshot)
            └─► Home (status strip / next action)
```

---

## 4. Decision spine (critical path)

```
Recovery + Training Load + HR zones + Activities volume/gaps
    + Data Quality snapshot
    + Race plan day hint (goals progress)
    + Coach rule registry (running-coach/rules-registry)
            │
            └─► training-decision/resolve + service
                    │
                    ├─► training_decisions (persist / archive / outcome)
                    │
                    ├─► running-coach/daily-suggestion  (adapter from decision)
                    │         │
                    │         ├─► GET /coach/today
                    │         └─► coach/calendar
                    │
                    ├─► Home Today card (decision-first)
                    ├─► Coach UI + outcome feedback
                    ├─► AI tool get_training_decision
                    │         │
                    │         └─► validation.validateAgainstTrainingDecision
                    │               + conflict disclosure
                    │
                    └─► reports/weekly provenance.trainingDecision
```

**Soft cycle:** Coach rules feed Decision; Decision adapters back into `getDailySuggestion`. Single authority for “today’s call” is Training Decision; Coach UI should treat adapted suggestion as presentation of that decision.

**Volume guards:**

| Guard | Constant | Consumers |
|-------|----------|-----------|
| Review alert | `VOLUME_REVIEW_THRESHOLD_PERCENT` (20) | recommendations/rules, coach daily-suggestion, decision service |
| Proposal cap | `VOLUME_PROPOSAL_CAP_PERCENT` (10) | ai/adaptive plan proposals |

---

## 5. Goals / plan / AI mutation path

```
FitnessGoal (CRUD)
    │
    ├─► invalidateTrainingDecisions()
    │
    └─► getGoalProgress()
            │
            ├─► buildRacePlan (on read)
            ├─► resolveRaceConfidence
            │
            └─► AI adaptive proposal
                    │
                    ├─► AIPlanProposal (pending → approve/reject/expire)
                    │         │
                    │         └─► on approve: revalidate vs current recovery/load
                    │
                    └─► applyApprovedAdjustment(plan) when progress/plan is read
```

**Non-goal preserved:** no silent auto-apply; approval required (`adaptive.decidePlanProposal`).

---

## 6. Presentation surfaces → backends

| Surface | Primary backends |
|---------|------------------|
| Home | analytics overview, decision, coach, load, recovery, VO₂, RHR, DQ, sync |
| Activities / detail / compare | activities, fit, decoupling, route-geo |
| Performance | analytics + all performance/* + baseline + multi-sport + calc recalculate |
| Recovery | recovery, energy-timeline, movement, sync/health |
| Coach | decision, coach calendar/today, recommendations evaluate, outcome |
| AI Coach | ai/chat + tools → decision/load/recovery/plan; proposals |
| Weekly Review | ai/reports/weekly (+ provenance) |
| Goals | goals + progress (plan/confidence) |
| Journey | journey overview/wrapped + achievements |
| Journey report | reports/weekly + ReportSnapshot |
| Data Quality | DQ overview (+ sync) |
| Settings | settings, garmin, sync, fit parse, AI settings; **HR zones API unused by UI** |

---

## 7. Workers & jobs

| Job | Entry | Depends on | Invalidates / writes |
|-----|-------|------------|----------------------|
| Sync worker | `workers/sync-worker.ts` | Garmin connection, Mongo, env intervals | Same as `runSyncBlocking` → Activity/DailyMetrics + derived invalidate |
| On-demand sync | `POST /api/v1/sync/activities\|health\|full` | Settings UI / DQ UI | Same |
| FIT parse batch | `POST /api/v1/fit/parse` | Settings | ActivityDetail + fit scope invalidate |
| Baseline recalc | `POST /api/v1/baseline/recalculate` | Performance UI | baselines + `invalidateDerivedMetrics("all")` |
| Derived warm | `POST /api/v1/calculations/recalculate` | Performance UI | all scopes + warm load/zones/… |
| Decision recompute | `POST /api/v1/training-decision/recalculate` | Coach UI | archives prior decision row |

No separate queue product found — sync “jobId” is in-process / SyncLog style (`synchronization/service.ts`). **Unverified:** production process supervision for `worker:sync`.

---

## 8. Provenance freeze graph

```
Live metrics / decision (at generate time)
    │
    ├─► buildProvenanceSnapshot
    │         │
    │         ├─► ReportSnapshot (weekly share) — immutable unless ?refresh=1
    │         └─► AIAnalysisReport (weekly review)
    │
    └─► EvidenceSnapshot embeds on AI messages / reports
```

Later calc version bumps must **not** rewrite frozen snapshots (product rule). Live Decision rows can archive/replace independently.

---

## 9. Cross-feature consistency contracts

| Contract | Owners | Break risk |
|----------|--------|------------|
| One today’s recommendation | Training Decision | Home showing coach-only path if decision fetch fails |
| DQ blocker → no fake READY | Decision resolve + Home/Coach insufficient UX | Soft coach adapter titles |
| AI cannot override blocked options | `validateAgainstTrainingDecision` + conflict UI | Prompt drift / missing tool payload |
| Approved plan adjustments | Proposal status + `applyApprovedAdjustment` on read | Stale proposal without revalidation (mitigated on approve) |
| Weekly goal display | `UserSettings.weeklyDistanceGoalKm` | Home ignores setting today |

---

## 10. Intentionally out of graph (non-goals)

- Second Training Decision Engine  
- Replacing Garmin Training Status / Training Load  
- Auto-apply plans without approval  
- Multi-user  
- Custom AI sports model  
