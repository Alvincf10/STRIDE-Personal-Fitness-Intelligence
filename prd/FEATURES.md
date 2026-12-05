# STRIDE — Shipped Feature Inventory

Status: live surfaces as of 2026-12-02  
Related: `architecture-calculations.md`, Training Intelligence PRD (FR-001+), Home & Coach Consistency PRD

| Surface | Route | Module(s) | Related FRs |
|---------|-------|-----------|-------------|
| Home | `/home` | Training Decision–only today call; weekly goal from Settings; mobile hierarchy | FR-014, MOB-001–007, HC FR-001/002 |
| Mobile nav | bottom tabs + More sheet (`md` hidden) | `mobile-nav.tsx` | MOB-008 |
| My Activities | `/activities` | activities | FR-004 |
| Run detail | `/activities/[id]` | activities, fit, route map | FR-003, FR-004 |
| Compare runs | `/activities/compare` | activities, decoupling | FR-022–025 |
| Performance | `/performance` | hr-zones, training-load, aerobic-efficiency, decoupling, baselines, multi-sport | FR-010–021, FR-026–028 |
| Recovery | `/recovery` | recovery, energy timeline, movement | FR-010 |
| Coach | `/coach` | decision today + history + outcome save confirmation | FR-033–040, HC FR-003, HZ FR-002 |
| Training Decision | `/api/v1/training-decision/*` | `training-decision/` + history/outcome | Decision FR-01–07, IR-009/010, HC FR-002/003 |
| Reliability audit | `prd/reliability-audit.md` | dependency map + findings | IR milestone |
| AI Coach | `/ai-coach` | ai tools/context/validation/conflict, plan proposals | FR-041–044+ |
| Weekly Review | `/weekly-review` | ai/weekly-review, provenance | FR-012, provenance |
| Goals & Races | `/goals-races` | race-goals plan + confidence, long-run ramp | FR-029–032 |
| My Journey | `/journey` | journey, achievements | FR-064 |
| Weekly report | `/journey/report` | reports/weekly, ReportSnapshot | provenance, FR-012 |
| Data Quality | `/data-quality` | data-quality registry/snapshot/actions | FR-006–009 |
| Settings & Garmin | `/settings` | garmin, sync, FIT, AI settings, HR zone editor | FR-001–003, HZ FR-001 |

## Platform (not a nav item)

| Capability | Entry | Notes |
|------------|-------|-------|
| Calculation engine | `src/modules/calculation-engine/` · `GET /api/v1/calculations/catalog` | Canonical metrics + versions |
| Derived metric cache | `derived-cache.ts` · `POST /api/v1/calculations/recalculate` | FR-005 / FR-012 / FR-013 |
| Provenance snapshots | `provenance/build.ts` | Frozen on weekly review + share report |
| AI approval flow | `/api/v1/ai/plan/proposals/*/approve\|reject` | No silent plan mutation |
| Volume guards | `recommendations/volume-guards.ts` | Review +20%; AI proposal +10% |

## Non-goals (still)

- Replace Garmin Training Status / Training Load
- Medical diagnosis or guaranteed race times
- Auto-apply plan changes without approval
- Multi-user / custom AI sports model
