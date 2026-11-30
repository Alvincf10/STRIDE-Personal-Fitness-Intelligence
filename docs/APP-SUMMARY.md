# STRIDE — Ringkasan Aplikasi (Flow & Fitur)

Dokumen ini menjelaskan STRIDE secara menyeluruh: tujuan produk, arsitektur, alur data end-to-end, model data, lalu setiap fitur beserta rumus/aturan yang dipakai dan batasannya. Ditulis sebagai konteks untuk analisis lanjutan (mis. review arsitektur, audit metrik, atau perencanaan roadmap).

---

## 1. Identitas Produk

| Aspek | Isi |
|---|---|
| Nama | **STRIDE** (repo: `garmin-fitness-dashboard`) |
| Tagline | Personal Fitness Intelligence |
| Pengguna | **Single-owner** — satu orang pemilik Garmin Forerunner 165 |
| Fokus | Running-first, plus recovery, coach, goals, dan journey |
| Sumber data | Garmin Connect **Personal API** (pull model, scheduled sync) |
| Inti nilai | Mengubah data Garmin mentah → riwayat → insight longitudinal yang **deterministik, reproducible, dan explainable** |
| Bukan | Bukan pengganti Garmin Connect, bukan SaaS multi-user, bukan alat medis, **tidak memakai LLM** untuk keputusan latihan |

Prinsip produk (dari PRD): data integrity first, kalkulasi deterministik, explainability (setiap rekomendasi membawa evidence), personal baseline (bandingkan dengan diri sendiri, bukan orang lain), privacy by design, dan **graceful degradation** — data yang tidak ada harus tampil "unavailable", tidak boleh dikarang.

---

## 2. Stack & Infrastruktur

- **Framework**: Next.js 15 App Router + React 19 + TypeScript
- **Styling**: Tailwind CSS v4, custom design tokens (dark forest palette, aksen lime `#B8FF3C`), font Plus Jakarta Sans
- **DB**: MongoDB + Mongoose 9 (single database, modular monolith)
- **Auth**: JWT (`jose`, HS256) di cookie `httpOnly` bernama `gfid_session`, masa berlaku 7 hari
- **Enkripsi**: AES-256-GCM untuk API key & access token Garmin (key 32-byte base64 dari env `ENCRYPTION_KEY`)
- **Charts**: Recharts + Leaflet (peta rute, tile OpenStreetMap — gratis)
- **Validasi**: Zod
- **FIT parsing**: `fit-file-parser` + `jszip`
- **Test**: Vitest (unit) + Playwright (e2e)
- **Worker**: proses Node terpisah (`workers/sync-worker.ts`, `tsx`) untuk sync terjadwal
- **Deploy**: Dockerfile + standalone build (`next build` → `node .next/standalone/server.js`)
- **PWA**: `manifest.webmanifest`, service worker ringan, `apple-icon` → bisa "Add to Home Screen" di iPhone

Variabel env penting (`src/config/env.ts`, divalidasi Zod): `APP_URL`, `APP_USERNAME`, `APP_PASSWORD`, `AUTH_SECRET`, `MONGODB_URI`, `ENCRYPTION_KEY`, `GARMIN_API_BASE_URL` (default `https://personal.connectapi.garmin.com`), `SYNC_ACTIVITIES_INTERVAL_MINUTES` (30), `SYNC_HEALTH_INTERVAL_MINUTES` (120).

---

## 3. Arsitektur Logis

```
Garmin Watch ──sync──> Garmin Connect ──Personal API (pull)──> STRIDE
                                                                 │
                        ┌────────────────────────────────────────┴───────────┐
                        │  Garmin Adapter (auth, HTTP, normalization)        │
                        │  Sync Service (lock, watermark, SyncLog)           │
                        │  Normalizer → Mongo (activities, daily_metrics,    │
                        │                activity_details, fit_artifacts)    │
                        │  Analytics / Baselines / Derived calculators       │
                        │  Coach & Rule engines (deterministic)              │
                        │  Next.js Route Handlers /api/v1 (session-guarded)  │
                        │  React Server Pages (dashboard shell + charts)     │
                        └────────────────────────────────────────────────────┘
```

Struktur folder:
- `src/app/(auth)/login` — halaman login
- `src/app/(dashboard)/*` — semua halaman dashboard (di balik middleware)
- `src/app/api/auth/*` — login/logout/me
- `src/app/api/v1/*` — REST API (semua butuh session)
- `src/modules/*` — domain logic (satu folder per kapabilitas)
- `src/models/*` — skema Mongoose
- `src/lib/*` — auth, encryption, db, utils
- `workers/sync-worker.ts` — scheduler
- `prd/*`, `DESIGN.md` — dokumen produk & desain

Pemisahan penting: **adapter Garmin bisa diganti** (kalau API berubah), dan **semua kalkulasi "milik STRIDE" diberi versi** (`calculationVersion`) supaya hasil bisa diaudit ulang.

---

## 4. Alur End-to-End (Flow)

### 4.1 Flow Autentikasi
1. User buka app → `src/app/page.tsx` redirect ke `/home`.
2. `middleware.ts` mengecek cookie `gfid_session`. Kalau tidak ada / invalid:
   - request halaman → redirect ke `/login?next=...`
   - request `/api/*` → `401 { success:false, error:{ code:"UNAUTHORIZED" } }`
3. `POST /api/auth/login` membandingkan username/password dengan env memakai `timingSafeEqual` (constant-time). Sukses → set cookie JWT httpOnly, `sameSite=lax`, `secure` di production.
4. `POST /api/auth/logout` menghapus cookie; sidebar memanggil ini lalu redirect ke `/login`.
5. Path publik & aset statis (`/_next`, ikon, `manifest`, `sw.js`, gambar) dikecualikan dari middleware.

Catatan: `bcryptjs` ada di dependensi tapi login aktif memakai kredensial env + timing-safe compare, bukan hash di DB (single-user model).

### 4.2 Flow Koneksi Garmin
1. User buka **Settings & Garmin**, tempel Personal API key → `POST /api/v1/garmin/connect`.
2. Key dienkripsi AES-256-GCM (`encryptSecret`) lalu disimpan di `garmin_connections.encryptedApiKey`. Token lama di-`$unset`.
3. `POST /api/v1/garmin/test` → `createAuthenticatedAdapter()` (decrypt key, buat `GarminAdapter`) → `adapter.testConnection()`:
   - `obtainToken(force)` ke `/personalapitoken-service/personal-api/personal-api-key/token` dengan header `Authorization: ApiKey <key>` → dapat **bearer JWT (~24 jam)**.
   - Panggil `/userprofile-service/userprofile/settings` sebagai uji terautentikasi.
   - Token JWT di-parse `exp`-nya, lalu dienkripsi & disimpan (`encryptedAccessToken`, `tokenExpiresAt`) → reuse lintas request.
4. Status koneksi disanitasi: hanya `connected | expired | error | disconnected` + timestamp sync; **key/token tidak pernah dikirim ke browser atau ditulis ke log**.
5. `POST /api/v1/garmin/disconnect` → `deleteMany({})` pada `garmin_connections` → sync otomatis berhenti (karena adapter butuh koneksi).

Detail adapter (`src/modules/garmin/adapter.ts`):
- Base: `https://personal.connectapi.garmin.com`
- `requestJson`: bila `401` → paksa renew token sekali lalu retry; `429` → `GARMIN_RATE_LIMITED`; selain itu `GARMIN_API_ERROR`; `204` → `null`.
- `listActivities(since, {activityType})`: paginate 50/halaman, maksimal 500; default window 90 hari bila tanpa watermark; kurangi `since` 1 hari sebagai overlap aman.
- `mapActivityType`: `running`, `trail_running`, `treadmill_running`, `track_running`, `indoor_running`, `virtual_run` → dinormalisasi jadi `"running"`, sisanya dibiarkan sebagai key aslinya.
- `getActivityDetail`: ambil summary + laps/splits.
- `getActivityDetailsCharts`: `/activity-service/activity/{id}/details` → sumber time-series HR/pace/cadence/altitude + GPS polyline.

### 4.3 Flow Sinkronisasi
Ada dua jalur yang berbagi implementasi `runSync`:

**A. Manual / on-demand (di dalam proses Next.js)**
- `POST /api/v1/sync/activities` → `queueSyncJob("activities")`
- `POST /api/v1/sync/health` → `queueSyncJob("health")`
- `POST /api/v1/sync/full` → jalankan activities + health paralel, balas `202`
- `queueSyncJob` membuat `SyncLog(status:running)` lalu menjalankan `runSync` **fire-and-forget** (tidak menahan HTTP request).
- `GET /api/v1/sync/status` → job berjalan, job terakhir, dan timestamp sukses terakhir.
- `GET /api/v1/sync/logs` → riwayat paginasi (maks 100/halaman).

**B. Terjadwal (worker terpisah)**
- `npm run worker:sync` → `runSyncBlocking(type)` secara berurutan.
- Boot: langsung jalankan activities lalu health. Setelah itu loop cek tiap 15 detik; jalankan activities tiap `SYNC_ACTIVITIES_INTERVAL_MINUTES` (default 30) dan health tiap `SYNC_HEALTH_INTERVAL_MINUTES` (default 120). Log berupa JSON line.

**Kontrol konkurensi & idempotensi**
- `locks` (Set in-memory per tipe): job kedua untuk tipe yang sama langsung `failed` dengan `SYNC_LOCKED`. (Catatan: in-memory, jadi tidak mengunci lintas proses/instance.)
- Upsert berdasarkan `garminActivityId` (unique index) → re-sync tidak menduplikasi.
- `activityWatermark` disimpan di koneksi; sync normal hanya menarik aktivitas sejak watermark (minus 1 hari), sedangkan `reconciliation` menarik ulang semua (tanpa `since`).
- `SyncLog` mencatat `recordsFetched / Created / Updated`, `errorCode`, `sanitizedErrorMessage`.

**Sync activities (detail langkah)**
1. `createAuthenticatedAdapter()` → adapter terautentikasi.
2. `listActivities(since, { activityType: "all" })` — **semua tipe olahraga** ditarik (running tetap fokus UX).
3. Untuk setiap item:
   - cek apakah sudah ada (`findOne` by `garminActivityId`).
   - **hanya jika baru**: coba ambil detail (laps), fallback ke `splits` via `/activity-service/activity/{id}`, lalu ambil charts (`samples` + `routePoints` + `routeSource`). Semua best-effort — kalau gagal, summary tetap disimpan.
   - `upsertGarminActivity(...)` — hitung `averagePaceSecPerKm` dari distance/duration, ekstrak route dari raw payload (start/end lat-lon) bila tidak ada track.
4. Persist token, update koneksi (`lastSuccessfulSyncAt`, `lastActivitySyncAt`, `activityWatermark`, `status: connected`), tutup `SyncLog`.

**Sync health (langkah)**
1. Window 28 hari terakhir (`startDate`/`endDate`).
2. Ambil beberapa endpoint dan gabungkan per tanggal ke satu dokumen `daily_metrics` (upsert keyed by `date` = `YYYY-MM-DD`):
   - `/usersummary-service/v2/dailysummaries` → RHR, avg/max/min HR, steps+goal, floors, intensity minutes, stress avg/max, Body Battery (latest/charged/drained/min/max)
   - `/wellness-service/wellness/bodyBattery/reports/daily` → charged/drained + **intraday series** (`bodyBatteryValuesArray` → `[{t,v}]`)
   - `/usersummary-service/stats/stress/daily/...` → stress harian
   - `/sleep-service/sleep/dailySleepSummariesByDate` → durasi & skor tidur, start/end GMT (baris placeholder kosong di-skip)
   - `/hrv-service/hrv/daily/...` → HRV (lastNightAvg/weeklyAvg)
   - `/metrics-service/metrics/maxmet/daily/...` → VO2 Max
   - Setiap endpoint dibungkus `try/catch` — kalau tidak tersedia, dilewati tanpa menggagalkan seluruh job.
3. `probeCapabilities(adapter)` memanggil 6 endpoint probe dan menyimpan hasilnya di `feature_capabilities` (available/unavailable + sample fields). **Penting: probe sukses ≠ data ada** — endpoint bisa 200 tapi payload kosong untuk akun tertentu; ini alasan ada Data Quality Center.

### 4.4 Flow Pembacaan Insight (saat user buka halaman)
- Halaman server component memanggil modul domain langsung (bukan lewat HTTP internal) atau komponen client memanggil `/api/v1/*`.
- Setiap modul mengembalikan objek berisi `available/status`, `calculationVersion`, `method`, `sourceLabel`, `limitations`, `explanation`, `evaluatedAt` — konsisten supaya UI bisa menampilkan *kenapa* sesuatu tidak muncul.
- Status domain umumnya bertingkat: `ready` → `limited` → `insufficient_data` (atau `not_synced`/`empty`/`partial` untuk coverage).
- **Efek samping saat baca**: `getActivityById` melakukan "enrich on read" — kalau samples/track/laps belum ada, ia memanggil Garmin `/details` saat itu juga lalu menyimpannya. Jadi membuka detail aktivitas bisa memperkaya DB.

---

## 5. Model Data (MongoDB)

| Koleksi | Isi kunci | Catatan |
|---|---|---|
| `activities` | `garminActivityId` (unique), type, `startedAt` (UTC), distance, duration, pace, HR avg/max, cadence, elevation, calories, `rawPayload` | Index: unique `garminActivityId`, `startedAt` desc, compound `activityType+startedAt`. Raw payload disimpan untuk audit. |
| `activity_details` | `activityId`, `laps[]`, `samples[]` (timestamp, HR, pace, cadence, altitude), `routePoints[]`, `routeSource` | Dipisah dari summary karena volume tinggi. |
| `daily_metrics` | `date` (unique `YYYY-MM-DD`), RHR, avg/max/min HR, VO2Max, HRV, sleep (durasi/skor/start/end), Body Battery (+series), stress, steps/goal, floors, intensity | Satu dokumen per hari, semua field opsional. |
| `garmin_connections` | status, `encryptedApiKey`, `encryptedAccessToken`, `tokenExpiresAt`, last sync timestamps, `activityWatermark` | Single row (findOne). |
| `user_settings` | timezone (default Asia/Jakarta), distanceUnit, paceUnit, `weeklyDistanceGoalKm` | Single row. |
| `hr_zone_settings` | method (`custom`/`max_hr`/`heart_rate_reserve`), maxHR, restingHR, `zones[]` (min/max/label) | Default 5 zona (90–113, 114–132, 133–151, 152–170, 171–200 bpm). Validasi: terurut & non-overlap. |
| `analytics_snapshots` | period, window, agregat, `zoneDistributionSeconds`, `calculationVersion` | Untuk snapshot periodik. |
| `personal_baselines` | metric (`resting_hr`/`hrv`/`sleep_duration`/`pace_at_hr`/`weekly_distance`), window, sampleCount, method, value, `dispersion` (MAD), unit, version | Index `{metric, generatedAt desc}`. |
| `recommendations` | ruleId, ruleVersion, category, severity, explanation, evidence[], dataSufficiency, confidence, status, expiry | Untuk rule engine legacy. |
| `fitness_goals` | type (1k/5k/10k/half/marathon/custom), title, targetDistance/Time/Date, status, notes | Untuk Goals & Races. |
| `user_achievements` | achievementId, title, unlockedAt, sourceActivityId, evidence | Dicek & dibuat sekali. |
| `fit_artifacts` | garminActivityId, activityId, status, storagePath, size, checksum SHA-256, parseStatus, parserVersion | ZIP FIT disimpan di `data/fit/{id}.zip`. |
| `feature_capabilities` | provider, endpointKey, status, sampleFields, lastChecked/SuccessAt | Hasil probe endpoint. |
| `sync_logs` | type, status, started/completedAt, fetched/created/updated, errorCode, sanitizedErrorMessage | Riwayat sinkronisasi. |

Semua timestamp disimpan **UTC**; pengelompokan harian memakai key tanggal UTC (beberapa bagian memakai timezone dari settings, mis. energy timeline).

---

## 6. Daftar Halaman & API

### Halaman (`src/app/(dashboard)`)
| Route | Isi |
|---|---|
| `/home` | Today coach card, Body Battery, STRIDE form (CTL−ATL), jarak minggu ini, RHR, VO2 Max, data-quality strip, run terakhir, shortcut |
| `/activities` | Daftar run + klasifikasi easy/moderate/intense dari avg HR |
| `/activities/[id]` | Summary, grafik HR/pace, peta rute Leaflet, laps, download FIT + parse |
| `/activities/compare` | Perbandingan side-by-side (distance/pace/HR/decoupling) |
| `/performance` | Running DNA, HR zones + Zone 2 share, training load, aerobic efficiency, decoupling, baseline, volume mingguan/bulanan, multi-sport |
| `/recovery` | Status recovery relatif baseline, Body Battery/stress/sleep, energy timeline, daily movement |
| `/coach` | Saran harian v2 + evidence + rule recommendations |
| `/goals-races` | CRUD goal, race-time estimate + faktor kepercayaan, rencana latihan |
| `/journey` | Streak, heatmap, achievement, wrapped bulanan/tahunan |
| `/journey/report` | Laporan 7 hari + teks share (copy/print) |
| `/data-quality` | Freshness sync, coverage, fitur siap vs terblokir |
| `/settings` | API key terenkripsi, test koneksi, sync activities/health, parse FIT, unit/timezone |
| `/login` | Form login |

### API `/api/v1` (semua session-guarded)
- **Garmin**: `POST /garmin/connect`, `POST /garmin/test`, `POST /garmin/disconnect`, `GET /garmin/status`
- **Sync**: `POST /sync/activities`, `POST /sync/health`, `POST /sync/full`, `GET /sync/status`, `GET /sync/logs`
- **Activities**: `GET /activities`, `GET /activities/[id]`, `GET /activities/[id]/laps`, `GET /activities/summary`, `GET /activities/compare`
- **Analytics**: `/analytics/overview|weekly|monthly|pace|heart-rate|zones|vo2max`
- **Performance**: `/performance/hr-zones|zone-2|training-load|aerobic-efficiency|decoupling`
- **Recovery**: `/recovery/overview`, `/recovery/energy-timeline`
- **Coach**: `/coach/today`, `/coach/calendar`
- **Goals**: `GET/POST /goals`, `PATCH/DELETE /goals/[id]`, `GET /goals/progress`
- **Recommendations**: `GET /recommendations`, `GET /recommendations/today`, `POST /recommendations/evaluate`, `POST /recommendations/[id]/dismiss`
- **Baseline**: `GET /baseline`, `GET /baseline/history`, `POST /baseline/recalculate`
- **Journey**: `/journey/overview`, `/journey/wrapped`, `/journey/wrapped/annual`
- **Data Quality**: `/data-quality/overview|coverage|capabilities|sync-health`
- **Lain**: `/running-dna`, `/multi-sport/overview`, `/movement/overview`, `/reports/weekly`, `/capabilities`
- **FIT**: `/fit/download`, `/fit/parse`, `/fit/status`
- **Settings**: `GET/PATCH /settings`, `GET/PUT /settings/hr-zones`

Format respons standar: `{ success, data, meta: { timestamp } }` atau `{ success:false, error:{ code, message } }`.

---

## 7. Fitur & Kalkulasi (Detail)

### 7.1 Koneksi & Keamanan Garmin
- API key & token **hanya** dienkripsi di server; tidak pernah keluar ke client.
- Koneksi bisa diuji, status bisa expired/error tanpa membocorkan detail.
- Disconnect menghapus kredensial → sync otomatis tidak bisa jalan.

### 7.2 Manajemen Aktivitas
- List dengan filter tanggal/tipe + paginasi (default 20, maks 100).
- Detail menampilkan summary + lap + sample + route; enrich otomatis bila belum ada.
- Klasifikasi intensitas dari avg HR (easy/moderate/intense) di UI.
- Rute: dari Garmin track (charts) atau fallback start/end dari raw payload; peta Leaflet + OSM.
- Download FIT ZIP → simpan → parse dengan `fit-file-parser`.

### 7.3 HR Zone Intelligence (`hr-zones/service.ts`)
- Sumber utama: **field `hrTimeInZone_1..5` dari payload aktivitas Garmin** — bukan rekonstruksi sample.
- Agregasi N hari (default 28, 7–90): total detik per zona + persentase + Zone 2 share.
- Aktivitas tanpa field zona **dikeluarkan** (bukan dihitung nol). Zona nol eksplisit tetap dihitung sebagai tersedia.
- Batas zona STRIDE ditampilkan hanya sebagai referensi — ringkasan Garmin memakai definisi zona Garmin saat aktivitas direkam.
- Fallback `getZoneDistribution` (analytics): bila ringkasan Garmin ada → pakai itu; bila tidak, rekonstruksi dari `activity_details.samples` (butuh ≥2 sample HR), sisanya `unclassified`.

### 7.4 STRIDE Estimated Load + Form (`training-load/service.ts`)
- **Load harian = Edwards zone-weighted minutes**: `Σ (menit di zona i × bobot i)`, bobot z1..z5 = 1,2,3,4,5. Bukan Garmin Training Load (TE/Training Load Garmin disimpan terpisah dan **tidak pernah digabung**).
- **ATL** (acute) = EWMA τ=7 hari; **CTL** (chronic) = EWMA τ=42 hari; `alpha = 1 − exp(−1/τ)`.
- **Form = CTL − ATL** (Banister-style). Negatif dalam = kelelahan tinggi.
- **Acute:chronic ratio** = ATL/CTL (deskriptif, bukan prediktor cedera).
- **Rapid change**: 7-hari terakhir vs 7 hari sebelumnya; trigger bila |Δ| ≥ 30%.
- **Percentile**: posisi load 7-hari saat ini dalam populasi rolling-7-day milik user sendiri.
- History dihitung ≥ `window + 42` hari untuk warm-up CTL (maks 90 display / ~132 history).
- Coverage dilaporkan: berapa aktivitas punya zone summary, berapa tidak, berapa non-running (dihitung inventaris, **dikeluarkan** dari running load).
- Hari tanpa aktivitas = 0 untuk EWMA (bisa tampak "rest" bila sync bolong).

### 7.5 Aerobic Decoupling (`aerobic-decoupling/service.ts`)
- Metode **half-split speed/HR**: `EF = mean(speed) / mean(HR)` per setengah sesi; `decoupling% = (EF₁ − EF₂)/EF₁ × 100`.
- Syarat: ≥40 sample berpasangan (HR+pace), total span ≥20 menit; buang 5% awal & akhir (pemanasan/pendinginan).
- Butuh `activity_details.samples`; tanpa itu → `insufficient_data`.
- Positif = efisiensi turun di paruh kedua (HR drift). Deskriptif; terpengaruh terrain/panas/fueling.

### 7.6 Aerobic Efficiency (`aerobic-efficiency/service.ts`)
- Metode **activity average HR band → median pace**.
- Run ≥3 km dengan avg HR dikelompokkan ke band zona (dari setting STRIDE), lalu median pace per band.
- Bandingkan window sekarang vs window sebelumnya → `paceDeltaSecPerKm` (negatif = lebih cepat).
- Minimum 3 sample per band untuk `ready`.
- Batasan eksplisit: bukan analisis sample-level; confounder terrain/heat/fatigue.

### 7.7 Personal Baseline (`personal-intelligence/baselines.ts`)
- Window **56 hari**. Statistik: **median** + **MAD** (median absolute deviation).
- `resting_hr` & `hrv`: minimal 7 sample. `weekly_distance`: minimal 3 minggu (median km/minggu).
- Disimpan dengan `method` + `calculationVersion` → bisa dilacak.
- `getLatestBaselines()` mengambil versi terbaru per metric.
- Endpoint `POST /baseline/recalculate` untuk menghitung ulang.

### 7.8 Running DNA
Index deskriptif (bukan skor klinis), window 56 hari, 5 dimensi:
- **endurance**: `min(100, jumlah run ≥8km × 20)`
- **consistency**: `min(100, hari unik lari × 8)`
- **aerobic_efficiency**: `% run dengan avg HR` (proxy ketersediaan data)
- **speed**: 60 bila ada pace <5:30/km, else 30
- **recovery**: 0 default; 55 bila baseline HRV/RHR ada

### 7.9 Recovery Intelligence (`recovery/service.ts`)
Membandingkan `daily_metrics` terbaru dengan baseline personal:
- **RHR**: attention bila > median + 5 bpm.
- **HRV**: attention bila < 90% median.
- **Sleep**: attention bila < 6 jam (floor sementara sampai ada baseline tidur).
- Status: 0 attention → `ok`; 1 → `attention`; ≥2 → `easier_session`; tanpa faktor valid → `insufficient_data`.
- Selalu ada disclaimer "informational only, bukan diagnosis medis".

### 7.10 Smart Running Coach v2 (`running-coach/daily-suggestion.ts`)
Rantai aturan deterministik, urutan prioritas (yang pertama cocok menang), output `ruleId`/`ruleVersion`/evidence, expiry 18 jam:

1. **COACH-REC-001** — recovery `easier_session` → rest; `attention` → recovery Z2 (3–6 km).
2. **COACH-LOAD-001** — Form < −12 → recovery Z2 (3–6 km).
3. **COACH-Z2-001** — Zone 2 share <35% (dan ada ≥1 aktivitas eligible) → easy Z2 (5–9 km).
4. **COACH-DONE-001** — sudah lari hari ini → rest + fokus fueling/sleep.
5. **COACH-VOL-001** — volume mingguan naik >20% (rule RUN-003) → easy Z2 (4–8 km).
6. **COACH-EASY-001** — ≥3 hari tanpa lari → easy Z2 (4–7 km).
7. **COACH-LONG-001** — Sabtu/Minggu → long run (8–12 km, atau 30–40% baseline mingguan).
8. **COACH-TEMPO-001** — Selasa/Kamis dan form ≥ −8 (atau belum ada) → tempo opsional Z3–4.
9. **COACH-EASY-002** — default easy Z2 (5–8 km).

Input yang dipakai: status recovery, jarak minggu ini vs minggu lalu, hari sejak run terakhir, form score, Zone 2 %, baseline jarak mingguan, jumlah run terakhir. Hari dalam minggu memakai `getUTCDay()`.

`/coach/calendar` menyusun slot kalender dari saran ini.

### 7.11 Rule Engine Legacy (`recommendations/`)
Tiga rule versi 1.0.0 yang dipersist ke `recommendations`:
- **RUN-003 Weekly volume**: butuh minggu sebelumnya ≥5 km (kalau kurang → `insufficient_data` karena % meledak); trigger jika naik >20%.
- **RUN-001 Zone 2 consistency**: butuh total detik terklasifikasi; trigger jika Zone 2 <40%.
- **RUN-006 Pace progression**: bandingkan avg pace 3 run terbaru vs 3 sebelumnya; trigger jika lebih cepat ≥3%.
Hanya hasil `triggered` yang disimpan (sufficient, confidence medium, expiry 7 hari). Bisa di-dismiss. Ini **terpisah** dari Coach v2 — engine ini lebih "notice" daripada "saran sesi".

### 7.12 Race Predictor & Goals (`race-goals/`)
**Goal CRUD**: tipe preset (1k/5k/10k/half/marathon/custom), target jarak/waktu/tanggal, status (active/paused/completed/cancelled), notes.

**Estimasi waktu lari (Riegel)**:
- Pilih "best coverage effort": run dengan cakupan terbesar terhadap target (minimal ≥50% target jarak), tie-break pace tercepat.
- `T₂ = T₁ × (d₂/d₁)^1.06`, hanya bila ada ≥1 run ≥50% target.
- **Confidence** dari 6 faktor (ok/weak/missing):
  1. Distance coverage (≥90% ok, ≥50% weak)
  2. Comparable efforts (≥3 ok, ≥1 weak)
  3. 28-day volume (≥20 km ok, ≥8 weak)
  4. 28-day run days (≥8 ok, ≥3 weak)
  5. Training form (≥−8 ok, ≥−15 weak)
  6. Recent aerobic decoupling (≤5% ok, ≤10% weak)
- Confidence: `insufficient` bila evidence kurang atau ≥4 faktor missing; `high` bila ≥4 ok & coverage ≥90%; `medium` bila ≥3 ok atau coverage ≥75%; else `low`.
- **Range band** = base (high 4% / medium 6% / low 10%) + padding fatigue (form <−12 → +3%) + decoupling >8% → +2%.
- Disclaimer: estimasi statistik, bukan jaminan.

**Rencana latihan (`race-goals/plan.ts`, `buildRacePlan`)**:
- Profile per jarak (peak long run, min start volume, max peak, growth factor, taper minggu): 1k/5k/10k/half/marathon.
- Total minggu = `ceil((daysToRace+1)/7)` (clamp 1–24); build weeks + taper.
- Volume naik dari `max(weeklyNow, minStart)` menuju `peak = start × growth`; **cutback 80% tiap minggu ke-4**; taper 40–70% dari peak.
- Pola mingguan: Senin & Jumat rest; Selasa quality (tempo di base/taper, interval di build/peak); Kamis recovery; Minggu long run (~34% volume); hari lain easy. Hari lari: hari-H `race`, H−1 shakeout 3 km, H−2 rest.
- `dataSufficiency`: ≥8 run sufficient, 3–7 thin, <3 insufficient (plan pakai volume minimum konservatif).
- Notes selalu menyertakan "guidance only, bukan nasihat medis".

### 7.13 Journey & Gamifikasi (`journey/service.ts`, `journey/wrapped.ts`)
- **Streak**: hari kalender berurutan dengan ≥1 run; boleh mulai dari hari ini atau kemarin.
- **Heatmap**: jumlah run per tanggal.
- **Achievements** (6, idempoten, dibuat sekali): `first_run`, `first_5k`, `first_10k`, `distance_50k`, `distance_100k`, `consistent_week` (≥3 hari unik). Evidence disimpan.
- **Wrapped bulanan/tahunan**: total jarak/durasi, avg pace, longest & fastest run, run days, jumlah malam dengan data tidur; tahunan menambah jarak per bulan.

### 7.14 Weekly Report (`reports/weekly.ts`)
- Window 7 hari: jumlah run, jarak, durasi, wellness avg (Body Battery/stress/steps), performa (load 7 hari, form, Zone 2%), saran coach saat ini.
- `shareText` satu baris untuk copy/print.

### 7.15 FIT File Intelligence (`fit/`, `fit/parse.ts`)
- Download: `GET /download-service/files/activity/{id}` (ZIP) → simpan `data/fit/{id}.zip` + checksum SHA-256.
- Parse: buka ZIP → ambil `.fit` → `fit-file-parser`:
  - `records` → samples (HR, pace dari speed `1000/speed` bila >0.3 m/s, cadence `(cadence + fractional) × 2` spm, altitude)
  - GPS `position_lat/long` → konversi **semicircles → degrees** bila |nilai| > 180
  - `laps` → lap dengan pace dari avg speed atau distance/duration
- Hasil ditulis ke `activity_details`, status artifact → `parsed`. Bisa parse semua artifact (`parseAllStoredFits`).
- Berguna saat `/details` tidak memberi sample.

### 7.16 Data Quality & Coverage Center (`data-quality/`)
Empat blok yang digabung di `getDataQualityOverview`:
1. **Sync health** — status koneksi & sync activities/health terakhir.
2. **Coverage** — per metrik: `available | partial | empty | not_synced`, jumlah record, endpoint sumber, penjelasan. Termasuk % run dengan avg HR, cadence, elevasi, GPS, laps, HR samples, zone summary.
3. **Capabilities** — hasil probe endpoint (available/unavailable + sample fields).
4. **Readiness** — per fitur (`recovery`, `coach`, `hr_zones`, `aerobic_efficiency`, `training_load`, `aerobic_decoupling`, `energy_timeline`, `daily_movement`): `ready | limited | insufficient_data | not_synced | not_supported | error` + penjelasan spesifik.
- `topBlockers` merangkum fitur yang belum siap. Ini **bukan** nasihat latihan — tujuannya jujur soal data.

### 7.17 Multi-Sport, Daily Movement, Energy Timeline
- **Multi-sport**: taksonomi tipe aktivitas dalam window (default 90 hari): count, durasi, jarak, last seen; status `ready` bila ada non-running.
- **Daily movement**: steps/floors/intensity harian; `ready` bila ≥7 hari ada steps; avg steps, goal-hit days, total floors/intensity.
- **Energy timeline**: per tanggal (default tanggal terakhir yang ada), Body Battery intraday + gap marker (>45 menit antar titik → `missing`, **tidak diinterpolasi**), stress harian, window tidur, dan aktivitas hari itu. Status `ready` bila BB dan stress ada, `limited` bila salah satu.

---

## 8. Konvensi "Jujur Data" (penting untuk analisis)

Ini pola yang konsisten di seluruh aplikasi dan mencerminkan filosofi produk:
1. **Tidak mengarang angka.** Avg HR saja tidak boleh menghasilkan time-in-zone; butuh `hrTimeInZone_*` atau sample.
2. **Setiap angka turunan punya versi** (`calculationVersion`) + `method` + `sourceLabel`.
3. **Setiap hasil punya status** yang membedakan ready/limited/insufficient, plus `explanation` dan `limitations`.
4. **Missing ≠ nol.** Aktivitas tanpa data zona dikeluarkan dari agregasi zona; hari kosong bisa jadi sync gap.
5. **Pemisahan sumber jelas.** STRIDE Estimated Load ≠ Garmin Training Load; ringkasan zona Garmin ≠ setting zona STRIDE.
6. **Tidak ada klaim medis.** Recovery/coach/race selalu menyertakan disclaimer.

---

## 9. Batasan & Keterbatasan yang Diketahui

Berdasarkan kode dan PRD v3:
- **Data granular bergantung pada akun/device.** Probe endpoint bisa sukses tetapi payload kosong (mis. HR samples/laps = 0, `daily_metrics` kosong walau health sync `success` dengan fetched 0). Karena itu Data Quality Center ada dan beberapa fitur bisa tetap `insufficient_data` di akun tertentu.
- **Lock sync bersifat in-memory** → tidak melindungi antar instance/proses (mis. app + worker berjalan bersamaan bisa overlap).
- **`/activities/[id]` melakukan network call ke Garmin saat dibaca** (enrich on read) → lambat bila Garmin lambat/down; di-catch agar tetap tampil summary.
- **Perhitungan hari memakai UTC di banyak tempat** meski ada timezone settings → bisa bergeser untuk user non-UTC (mis. streak, minggu, "hari ini").
- **Aerobic efficiency & sebagian DNA berbasis avg HR**, bukan sample-level; decoupling satu-satunya yang sample-level dan itu pun butuh data charts/FIT.
- **Recommendation engine legacy** hanya menyimpan yang `triggered`; `insufficient_data` tidak dipersist, jadi tidak ada jejak "kenapa tidak ada saran".
- **FIT storage lokal** di folder `data/fit` (bukan object storage) → tidak cocok untuk multi-instance serverless.
- **Auth single-user berbasis env** (bukan tabel user) — sesuai model personal, tapi tidak siap multi-user.
- **Tidak ada LLM** by design; seluruh keputusan latihan deterministik dan dapat direproduksi.

---

## 10. Ringkasan Alur dalam Satu Paragraf

User login (single-user env credential → JWT cookie) → menghubungkan Garmin Personal API (API key dienkripsi AES-256-GCM, ditukar jadi bearer JWT 24 jam) → worker/app menarik aktivitas (semua tipe, idempoten via `garminActivityId`, watermark + lock + `SyncLog`) dan health harian (RHR/HRV/sleep/stress/Body Battery/steps/VO2Max, 28 hari) ke MongoDB → modul analitik deterministik menghitung baseline personal (median+MAD 56 hari), training load (Edwards zone-minutes + EWMA ATL/CTL + form), HR zone dari ringkasan Garmin, decoupling sample-level, aerobic efficiency per band HR, DNA, recovery, journey, dan estimasi/rencana race (Riegel + periode base/build/peak/taper) → Coach v2 memilih satu saran harian lewat rantai aturan berprioritas dengan evidence dan masa berlaku 18 jam → semua permukaan menampilkan status kesiapan data secara eksplisit (ready/limited/insufficient), versi kalkulasi, dan batasan, sehingga tidak ada metrik atau rekomendasi yang dikarang.

---

## 11. Peta File Kunci (untuk navigasi cepat)

- Adapter & auth Garmin: `src/modules/garmin/adapter.ts`, `connection-service.ts`
- Sync & worker: `src/modules/synchronization/service.ts`, `workers/sync-worker.ts`
- Health ingestion: `src/modules/fitness-core/health-sync.ts`, `capabilities.ts`
- Load & form: `src/modules/training-load/service.ts`
- Baseline & DNA: `src/modules/personal-intelligence/baselines.ts`
- Coach: `src/modules/running-coach/daily-suggestion.ts`, `calendar.ts`
- Goals/race: `src/modules/race-goals/service.ts`, `plan.ts`
- Zone/decoupling/efficiency: `src/modules/hr-zones/`, `aerobic-decoupling/`, `aerobic-efficiency/`
- Recovery/energy/movement: `src/modules/recovery/`, `energy-timeline/`, `daily-movement/`
- Journey/report: `src/modules/journey/`, `reports/weekly.ts`
- FIT: `src/modules/fit/service.ts`, `parse.ts`
- Data quality: `src/modules/data-quality/*`
- Model: `src/models/*`
- Auth & guard: `src/lib/auth/*`, `src/middleware.ts`
- Enkripsi: `src/lib/encryption/aes.ts`
- Konfigurasi: `src/config/env.ts`
- Kontrak domain: `src/types/domain.ts`
