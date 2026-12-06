# Phase 1.1 — Tablet Responsive Shell Refinement

**Date:** 2026-12-06  
**Scope:** Shell only — no feature-page redesign.  
**Parent:** [`MASTER_UI_UX_REDESIGN.md`](./MASTER_UI_UX_REDESIGN.md), Phase 1 foundation.

## Decision

For **768–1023px**, use a **compact icon-only sidebar** instead of the full labeled sidebar or mobile bottom nav.

| Option | Content width @ 768 | Destinations | Chosen |
|---|---|---|---|
| Full sidebar (Phase 1) | ~512px | All labeled | No — compresses Home |
| Mobile bottom nav | ~768px | Primary + More | No — hides Recovery etc. behind sheet on tablet |
| **Compact icon rail** | **~696px** | All via icons | **Yes** |

## Breakpoint behavior

| Width | Chrome | Main padding |
|---|---|---|
| `< 768px` | Mobile header + bottom nav + More sheet | Bottom-nav safe clearance |
| `768–1023px` | Compact sidebar (`4.5rem`), icon + `title`/`aria-label` | `px-5`, no bottom nav |
| `≥ 1024px` | Full sidebar (`16rem`) with labels | `px-8` |

CSS tokens: `--sidebar-width-compact`, `--sidebar-width`.  
Mount query: `TABLET_UP_MQ = (min-width: 768px)`.  
Visual expand: Tailwind `lg` (1024px).

## Files changed

- `src/app/globals.css`
- `src/lib/hooks/use-media-query.ts`
- `src/components/dashboard/app-shell.tsx`
- `src/components/dashboard/sidebar.tsx`
- `src/components/shared/language-toggle.tsx`
- `scripts/capture-shell-screenshots.mjs`
- `prd/MASTER_UI_UX_REDESIGN.md`
- `prd/phase1.1-tablet-shell.md`
- `docs/images/phase1-shell/*` (updated captures)

## Screenshots

- `docs/images/phase1-shell/tablet-768.png` — portrait compact rail
- `docs/images/phase1-shell/tablet-landscape-1024.png` — full sidebar
- `docs/images/phase1-shell/mobile-390.png`
- `docs/images/phase1-shell/desktop-1280.png`

## Test results (2026-12-06)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Playwright e2e (desktop + mobile) | **6/6 pass** |
| `i18n-chrome` unit | 7/7 pass |
| Overflow @ 390 / 768 / 1024 / 1280 | **none** (`overflow-report.json`) |
| Tablet portrait main width @ 768 | **696px** (was ~512px with full sidebar) |
