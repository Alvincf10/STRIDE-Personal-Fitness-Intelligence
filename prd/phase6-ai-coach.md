# Phase 6 — AI Coach Evidence Desk Redesign

**Date:** 2026-12-06  
**Status:** Implemented — awaiting acceptance before Weekly / Settings  
**Direction:** A — Evidence Desk (approved)

---

## 1. Audit (before)

| Viewport | Notes |
|---|---|
| Desktop | Dual card stack: conversation list + chat panel + plan panel |
| Mobile (~1.9 screens) | History above chat; empty pills; tiny delete ×; plan card competes |

---

## 2. Design

- Thread rail (desktop) / drawer via **Riwayat** (mobile)
- Chat stage fills the workspace
- Empty state = numbered editorial prompts
- Evidence inline under assistant answers
- Plan proposal demoted to composer strip + expandable pending list
- 44×44 delete targets

---

## 3. After metrics

| Viewport | Screens | Overflow-X |
|---|---|---|
| Desktop 1280 | **1.02** | none |
| Tablet 1024 | 1.02 | none |
| Tablet 768 | 1.02 | none |
| Mobile 390 | **1.05** | none |
| Mobile 375 | 1.06 | none |

Composer + plan strip stay pinned; prompt list scrolls inside the feed.

---

## 4. Files

| Path | Change |
|---|---|
| `src/components/ai-coach/*` | New desk + types |
| `src/app/(dashboard)/ai-coach/page.tsx` | Wire `AICoachDesk` |
| `src/lib/i18n/ai-coach.ts` | ID/EN |
| `src/lib/i18n/locale-context.tsx` / `index.ts` | Expose `aiCoach` |
| `tests/e2e/dashboard.spec.ts` | Heading assertion |
| `scripts/capture-phase6-ai-coach.mjs` | After shots |
| `docs/prototypes/phase6-ai-coach/evidence-desk.html` | Approved prototype |
| `docs/images/phase6-ai-coach/{prototype,after}/` | Screenshots |

**Not modified:** AI chat engine, proposal matcher, Mongo schemas, API contracts.

---

## 5. Tests

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Playwright e2e | **6/6** |
| Overflow | **none** |
