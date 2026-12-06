# STRIDE — Personal Fitness Intelligence

Personal fitness companion for a Garmin Forerunner 165. Pulls Garmin Connect Personal API data, stores history, and produces deterministic, explainable insights.

## Stack

- Next.js App Router + TypeScript
- Tailwind CSS
- MongoDB + Mongoose
- Vitest + Playwright

## Prerequisites

- **Node.js 22+** (matches the Docker image)
- **MongoDB 7+** running locally, or any reachable MongoDB URI
- npm (comes with Node)

## Quick start (tanpa Docker)

1. Clone/open the repo and install deps:

```bash
cp .env.example .env
npm install
```

2. Isi `.env` minimal:

```bash
# generate secrets (macOS / Linux)
openssl rand -base64 48   # → AUTH_SECRET
openssl rand -base64 32   # → ENCRYPTION_KEY (harus tepat 32 bytes setelah decode)
```

Set di `.env`:

- `AUTH_SECRET` — string acak panjang (≥32 char)
- `ENCRYPTION_KEY` — output `openssl rand -base64 32`
- `MONGODB_URI` — default `mongodb://127.0.0.1:27017/garmin_fitness`
- `APP_USERNAME` / `APP_PASSWORD` — login app (default `owner` / `change-me`)

3. Jalankan MongoDB lokal (pilih salah satu):

```bash
# Homebrew (macOS)
brew tap mongodb/brew
brew install mongodb-community@7
brew services start mongodb-community@7

# atau MongoDB Atlas: paste connection string ke MONGODB_URI
```

4. Start app:

```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000), login dengan `APP_USERNAME` / `APP_PASSWORD`.

Opsional setelah login: Settings → masukkan Garmin Personal API key → sync activities/health. AI Coach butuh `DEEPSEEK_API_KEY` di env atau key di Settings → AI.

Worker sync terpisah (terminal kedua):

```bash
npm run worker:sync
```

### Production lokal (tanpa Docker)

```bash
npm run build
npm run start
```

## Quick start (dengan Docker)

Mongo saja (app tetap di host):

```bash
cp .env.example .env
# set AUTH_SECRET + ENCRYPTION_KEY seperti di atas
docker compose up -d mongo
npm install
npm run dev
```

Full stack (app + mongo di container):

```bash
cp .env.example .env
# set AUTH_SECRET + ENCRYPTION_KEY
docker compose up --build
```

Catatan: di compose, `MONGODB_URI` di-override ke `mongodb://mongo:27017/garmin_fitness`.

## Production architecture (VPS)

Live: [https://stride.spidernet.web.id](https://stride.spidernet.web.id)

Public traffic only hits Nginx (`80`/`443`). The Next.js app and MongoDB listen on **localhost** and are not exposed to the internet. UFW allows inbound `22`, `80`, and `443` only.

![STRIDE production architecture — browser to DNS/Cloudflare to Nginx TLS to Next.js on localhost:3000 to MongoDB on localhost:27017](docs/images/stride-production-architecture.jpg)

### Request flow

1. **Browser** membuka `https://stride.spidernet.web.id`.
2. **DNS** (opsional Cloudflare Proxied) mengarahkan ke IP VPS.
3. **Nginx** menerima `:443`, terminasi TLS (Let's Encrypt). Request `:80` di-redirect ke HTTPS.
4. Nginx **reverse proxy** ke app internal `http://127.0.0.1:3000` (Next.js standalone, `stride.service`).
5. App baca/tulis data ke **MongoDB** di `127.0.0.1:27017` (Docker, bind localhost).

Port `3000` dan `27017` **tidak** dibuka ke publik — hanya loopback + UFW deny default.

```mermaid
flowchart LR
  User([User / browser]) -->|HTTPS :443| CF[DNS / optional Cloudflare]
  CF --> Nginx[Nginx reverse proxy<br/>Let's Encrypt TLS]
  Nginx -->|HTTP 127.0.0.1:3000| App[Next.js standalone<br/>systemd: stride.service]
  App -->|mongodb://127.0.0.1:27017| Mongo[(MongoDB 7<br/>Docker, localhost bind)]

  subgraph Internal host only
    App
    Mongo
  end

  subgraph Public ports
    Nginx
  end
```

| Layer | Binding | Notes |
|-------|---------|--------|
| Nginx | `0.0.0.0:80` / `:443` | TLS via Certbot; HTTP → HTTPS redirect |
| Next.js | `127.0.0.1:3000` | `HOSTNAME=127.0.0.1`, `stride.service` |
| MongoDB | `127.0.0.1:27017` | `docker compose` port `127.0.0.1:27017:27017` |

```bash
# rebuild + restart production app
npm run build
sudo systemctl restart stride.service

# logs / status
sudo systemctl status stride.service nginx
sudo journalctl -u stride.service -f
```

Set `APP_URL=https://stride.spidernet.web.id` in `.env`. If Cloudflare is **Proxied**, use SSL/TLS mode **Full (strict)**.

### iPhone home screen

Safari → Share → **Add to Home Screen**. Opens as standalone STRIDE (`display: standalone`, safe-area aware). Use your LAN/`APP_URL` host if pinning from another device.

## What's in the app now

Single-user STRIDE dashboard. Garmin Connect Personal API → MongoDB → deterministic pages (missing data stays unavailable; nothing is invented).

| Surface | Route | What's live |
|---------|-------|-------------|
| **Home** | `/home` | Today coach card, Body Battery, STRIDE form (CTL−ATL), week distance, RHR, VO2 Max, data-quality strip, recent runs, shortcuts |
| **My Activities** | `/activities` | Run list with easy/moderate/intense from avg HR |
| **Run detail** | `/activities/[id]` | Summary metrics, HR/pace samples, OSM Leaflet route map, laps, Download FIT (+ parse into samples/route) |
| **Compare runs** | `/activities/compare` | Side-by-side distance / pace / HR / decoupling |
| **Performance** | `/performance` | Running DNA, HR zones + Zone 2 share, STRIDE Estimated Load (Edwards + Banister ATL/CTL), aerobic efficiency, decoupling, baselines, weekly/monthly volume, multi-sport inventory |
| **Recovery** | `/recovery` | Baseline-relative recovery status, Body Battery / stress / sleep, energy timeline, daily movement |
| **Coach** | `/coach` | Daily suggestion v2 (recovery, form, Zone 2, volume, calendar slots) with humanized evidence; rule recommendations |
| **AI Coach** | `/ai-coach` | DeepSeek chat grounded in STRIDE evidence, conversation history, per-answer evidence panel, adaptive plan proposals with approval |
| **Weekly Review** | `/weekly-review` | AI weekly review for a selected period, saved history, evidence references, deterministic fallback when AI is unavailable |
| **Goals & Races** | `/goals-races` | Goal CRUD + race-time estimate (Riegel) with coverage / volume / form / decoupling confidence factors |
| **My Journey** | `/journey` | Streak, heatmap, achievements, monthly + annual wrapped |
| **Weekly report** | `/journey/report` | 7-day distance/load/form/Zone 2/wellness + copy/print share line |
| **Data Quality** | `/data-quality` | Sync freshness, coverage inventory, which features are ready vs blocked (not coaching advice) |
| **Settings & Garmin** | `/settings` | Encrypted Personal API key, test connection, sync activities (all types) / health, parse stored FITs, AI settings, units/timezone |

### AI (Phase 8)

- **Provider abstraction** — `AIProvider` interface with a DeepSeek implementation (OpenAI-compatible chat completions), timeout, one transient retry, and rate-limit handling. Domain services never call the DeepSeek endpoint directly.
- **Settings** — `/api/v1/ai/settings` stores the API key encrypted with AES-256-GCM (`ENCRYPTION_KEY`). `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` / `DEEPSEEK_BASE_URL` remain available as server-side fallbacks. The key is never sent to the browser.
- **Context engine** — read-only analytics tools (`get_weekly_performance`, `get_training_load`, `get_recovery_status`, `get_personal_baseline`, `get_race_prediction`, `get_training_plan`) produce structured context with `contextVersion`, date range, sources, data sufficiency, limitations, and evidence IDs.
- **Validation** — Zod schema, evidence-ID membership, numeric-claim grounding, and safety scans (no medical diagnosis, no plan mutation without approval, no secret leakage). Invalid output gets one correction retry, then a deterministic fallback.
- **Surfaces** — `POST /api/v1/ai/chat`, `GET /api/v1/ai/conversations`, `GET|DELETE /api/v1/ai/conversations/[id]`, `GET|POST /api/v1/ai/reports/weekly*`, `GET|POST /api/v1/ai/plan/proposals`, `POST /api/v1/ai/plan/proposals/[id]/approve|reject`, `POST /api/v1/ai/test`, `POST /api/v1/ai/disconnect`, `GET /api/v1/ai/usage`.
- **Safety** — adaptive proposals are deterministic, bounded (≤10% weekly volume increase, no intensity during deep fatigue or easier-session recovery, no back-to-back quality), and require explicit approval with an audit trail.
- **Privacy** — only the computed evidence/context JSON is sent to DeepSeek: no Garmin credentials, no GPS routes, no raw Garmin payloads, no full name/address. Usage logs store token counts and latency only.
- **Graceful degradation** — disabling AI, missing credentials, provider errors, rate limits, or validation failures all fall back to deterministic STRIDE summaries; the deterministic dashboard keeps working.

### Calculations (STRIDE-owned)

Canonical entry point: `src/modules/calculation-engine/` (`GET /api/v1/calculations/catalog`, `POST /api/v1/calculations/recalculate`). Versions live in `CALCULATION_VERSIONS`; domain services use a derived-metric cache that invalidates on sync / FIT / zone / baseline changes.

- **STRIDE Estimated Load** — Edwards zone-weighted minutes from Garmin `hrTimeInZone_*` (not Garmin Training Load)
- **Form** — Banister-style EWMA: chronic − acute
- **Aerobic decoupling** — HR vs pace drift when samples exist
- **Race estimate** — Riegel from best coverage effort; band widens when form/decoupling are weak

Data Quality uses a shared snapshot (`getDataQualitySnapshot`) with PRD readiness statuses: `ready` / `partial` / `insufficient` / `unavailable` / `stale` / `invalid`. The same snapshot is embedded in AI context.

Coach daily suggestion resolves one primary rule by priority (`running-coach/rules-registry`) with supporting insights. Volume review alert = +20%; AI plan proposal cap = +10% (`recommendations/volume-guards`).

AI Coach includes Deterministic Coach evidence (`get_coach_recommendation`), conflict disclosure in chat, proposal statuses (`pending_approval` / `expired`) with revalidation before approve, and an AI eval harness (`src/modules/ai/eval/`).

### Data plumbing

- Activity sync (all Garmin activity types) + health sync (sleep, stress, Body Battery, steps, RHR, HRV)
- Activity enrich via `/activity/{id}/details` charts
- FIT ZIP download + parse (`fit-file-parser`) into samples / route / laps
- PWA: `manifest.webmanifest` + light service worker shell; Add to Home Screen on iPhone

Docs: [`prd/FEATURES.md`](prd/FEATURES.md) (shipped inventory), `prd/architecture-calculations.md` (calculation/DQ/AI contracts), `prd/phase1.md`, `prd/stride-v2.md`, `DESIGN.md`

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Local app |
| `npm run build` | Production build |
| `npm run start` | Standalone production server |
| `npm run worker:sync` | Scheduled Garmin activities + health sync |
| `npm test` | Unit tests |
| `npm run test:e2e` | Playwright regression |

API prefix: `/api/v1` (session required).
