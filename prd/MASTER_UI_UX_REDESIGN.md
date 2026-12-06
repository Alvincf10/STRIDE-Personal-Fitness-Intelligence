# STRIDE — Master UI/UX Redesign Specification

**Status:** Active  
**Visual source of truth:** [`DESIGN.md`](../DESIGN.md)  
**Product audit:** [`APPLICATION_FEATURE_AUDIT.md`](./APPLICATION_FEATURE_AUDIT.md)  
**Constraint:** Preserve MongoDB schemas, API contracts, Garmin integration, Training Decision / calculation engines, real data, and existing routes/features.

---

## 1. Visual direction — Dark Athletic

| Token role | Value | Usage |
|---|---|---|
| Forest ink | `#07140F` | Page canvas |
| Surface | `#0E1C16` | Sidebar, header, bottom nav |
| Raised | `#15261E` | Cards, controls, sheets |
| Border | `#243C31` | Hairlines |
| Text | `#ECF5EF` | Primary copy |
| Muted | `#8FA89A` | Secondary copy |
| Neon lime accent | `#B8FF3C` | Primary CTA, active nav, key metric glow |
| Soft green | `#3D8F6A` | Secondary positive |
| Warning / Danger | `#F0B429` / `#FF6B6B` | Semantic only |

**Density:** Balanced — large metrics, readable body, no dashboard clutter in chrome.  
**Radius:** Cards 18–24px; controls ~14px.  
**Motion:** Light press scale + active transitions; lime glow only on the primary metric of a screen.

**Typography:** Plus Jakarta Sans (headings + body). Tabular figures for metrics.

---

## 2. Shell architecture

### Desktop (`lg+`, ≥1024px)
- Persistent left sidebar with brand, full nav labels, language control, logout.
- Main content region (`max-w-6xl` / `--content-max`).
- Clear active navigation (lime fill on ink text).

### Tablet (`md`–`lg`, 768–1023px)
- Compact **icon-only** sidebar rail (`--sidebar-width-compact`) — not the full labeled sidebar.
- Same destinations as desktop; labels via `aria-label` / `title`.
- Language toggle + logout remain available in the rail.
- Wider main content than Phase 1 full-sidebar tablet portrait.

### Mobile (`< md`, &lt;768px)
- Sticky header (logo, title, settings affordance) with safe-area top.
- Fixed bottom navigation (5 slots) with safe-area bottom.
- “More” bottom sheet for secondary destinations + logout.
- Minimum **44×44px** touch targets on chrome controls.
- Sidebar not mounted / not exposed to AT.

### Shared
- One nav config drives desktop + mobile.
- Routes preserved; no feature removal.
- Prefetch existing route APIs on hover/touch.

---

## 3. Language presentation (ID / EN)

- Default locale: **Indonesian (`id`)**.
- Foundation covers **chrome** (nav, shell, shared state labels) and a locale toggle.
- Page-level engine strings may remain mixed until later localization phases.
- No API / schema changes for locale.

---

## 4. Phased delivery

| Phase | Focus | Exit |
|---|---|---|
| **1 — Design Foundation** | Tokens, typography, shared primitives, responsive shell, nav, ID/EN chrome | Shell accepted; no feature-page redesign yet |
| **2 — Home Dashboard** | Unified responsive Home IA; expandable decision safety | Athlete-first Home on mobile/tablet/desktop |
| **3 — Activities + Recovery** | Mobile specialization; Recovery discoverability | Shorter, clearer flows |
| **4 — Performance disclosure** | Section priority / collapse | Lab panels not a phone dump |
| **5 — Goals / workout / reconciliation** | Mobile flow without mega-scroll | Clear plan → workout → match |
| **6 — AI Coach + Weekly + Settings** | Chat pattern, polish, touch targets | Consistent chrome + states |

Phase 1 must be reviewed and accepted before Phase 2+.

---

## 5. Strict non-goals (all phases)

- Do not modify MongoDB schemas for UI work.
- Do not change API contracts.
- Do not modify Garmin integration behavior.
- Do not change Training Decision or calculation engines.
- Do not replace real data with mocks.
- Do not remove existing functionality.
- Do not duplicate component implementations; extend shared primitives.
