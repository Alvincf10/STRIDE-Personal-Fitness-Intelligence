# Phase 1 — Design Foundation Delivery

**Spec:** [`MASTER_UI_UX_REDESIGN.md`](./MASTER_UI_UX_REDESIGN.md)  
**Date:** 2026-12-06  
**Status:** Implemented — awaiting review/acceptance before feature-page redesign.

## Shared component inventory

| Component | Path | Role |
|---|---|---|
| Design tokens / type utilities | `src/app/globals.css` | Colors, radius, spacing, shell geometry, type scale |
| `PageHeader`, `Panel`, `MetricCard`, `Button`, `IconButton`, `Input`, `Select`, `EmptyState`, `ErrorState`, `LoadingState`, `Badge`, `IntensityBadge`, `Divider` | `src/components/shared/ui.tsx` | Shared page primitives |
| `BottomSheet` | `src/components/shared/bottom-sheet.tsx` | Reusable mobile sheet |
| `LanguageToggle` | `src/components/shared/language-toggle.tsx` | ID/EN chrome toggle |
| `BrandLogo` | `src/components/shared/brand-logo.tsx` | Mark / lockup (existing) |
| `AppShell` | `src/components/dashboard/app-shell.tsx` | Responsive shell |
| `Sidebar` | `src/components/dashboard/sidebar.tsx` | Desktop nav |
| `MobileNav` | `src/components/dashboard/mobile-nav.tsx` | Sticky header + bottom nav + More sheet |
| Nav config | `src/components/dashboard/nav-config.ts` | Single source of nav routes/icons |
| i18n chrome | `src/lib/i18n/*` | Locale provider + chrome messages |
| `useMediaQuery` | `src/lib/hooks/use-media-query.ts` | Exclusive chrome after hydration |

## Routes preserved

All existing dashboard routes remain reachable from desktop sidebar and mobile primary/More navigation. No page redesigns in this phase.

## Test results (2026-12-06)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass |
| `npm run build` | Pass |
| `vitest` `tests/unit/i18n-chrome.test.ts` | 7/7 pass |
| Full unit suite | 197 pass; 4 pre-existing fails in `client-api-cache.test.ts` (unrelated) |
| `npm run test:e2e` (desktop + mobile) | **6/6 pass** |
| Viewport captures | `docs/images/phase1-shell/` |

## Screenshots

- `docs/images/phase1-shell/desktop-1280.png`
- `docs/images/phase1-shell/tablet-768.png`
- `docs/images/phase1-shell/mobile-390.png`
- `docs/images/phase1-shell/mobile-more-sheet.png`

## Limitations remaining

- Feature pages still use dense desktop layouts (Phases 2–6).
- Engine / decision copy remains mixed ID/EN; only chrome is bilingual.
- Recovery stays under More on mobile (IA change deferred to accepted later phase).
- `ErrorState` / page-level strings still default to Indonesian literals.
- Home page still mounts both mobile + desktop trees with CSS hide (chrome exclusivity is fixed; page dual-mount is later work).
