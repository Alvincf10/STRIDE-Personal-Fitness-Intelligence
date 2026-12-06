# PRD — STRIDE Adaptive Workout & Garmin Integration

**Product:** STRIDE  
**Feature:** Adaptive Workout Builder, Garmin Workout Sync & Activity Reconciliation  
**Target Device:** Garmin Forerunner 165  
**Status:** Proposed  
**Priority:** High

---

## 1. Product Objective

Mengembangkan STRIDE menjadi sistem perencanaan dan eksekusi latihan lari yang terintegrasi dengan Garmin.

STRIDE bertanggung jawab untuk:
- Membuat Training Plan berdasarkan kondisi dan performa aktual pengguna.
- Menghasilkan structured workout dengan target pace dan heart rate personal.
- Mengirim workout ke Garmin melalui jalur integrasi yang kompatibel.
- Membantu pengguna menjalankan workout langsung dari Forerunner 165.
- Mengambil aktivitas hasil latihan dari Garmin.
- Mencocokkan aktivitas aktual dengan sesi yang direncanakan.
- Mengevaluasi kesesuaian planned workout dan actual performance.

**Core principle:**

STRIDE plans. Garmin executes. STRIDE evaluates.

## 2. Current Architecture & Constraints

STRIDE sudah memiliki:
- Garmin Personal API integration.
- MongoDB sebagai penyimpanan aktivitas dan health metrics.
- Activity synchronization dengan watermark.
- Daily metrics: sleep, stress, Body Battery, RHR, HRV, VO2 Max.
- Calculation engine dengan versioning dan invalidation.
- HR zones dan baseline personal.
- Estimated Load dan Training Form.
- Training Decision dan Coach deterministik.
- Goals & Races.
- Training Plan.
- Data Quality.

Fitur baru harus menggunakan fondasi yang sudah ada.

### Non-negotiable constraints

1. Jangan membuat calculation engine kedua.
2. Jangan menduplikasi HR zones, baseline, atau Training Decision.
3. Jangan menggunakan target pace atau HR statis.
4. Jangan menganggap Personal API yang sekarang mendukung write operation sebelum diverifikasi.
5. Jangan mengubah Garmin activity asli ketika melakukan reconciliation.
6. AI tidak boleh menjadi penentu angka pace, HR, atau intensitas latihan.
7. Workout yang dikirim ke Garmin harus tetap memiliki referensi ke Training Plan STRIDE.

---

# 3. Feature Scope

Terdapat empat komponen utama:

1. Adaptive Workout Prescription.
2. Structured Workout Builder.
3. Garmin Workout Integration.
4. Activity Reconciliation & Workout Evaluation.

---

# 4. Adaptive Workout Prescription

## 4.1 Objective

Menghasilkan target latihan personal berdasarkan data aktual yang tersedia di STRIDE.

Setiap workout harus memiliki:
- Workout type.
- Target pace.
- Target heart rate atau HR zone.
- Duration atau distance.
- Workout steps.
- Intensity classification.
- Calculation provenance.
- Data sufficiency status.

## 4.2 Data Sources

Gunakan sumber data yang sudah ada:

| Data | Source | Usage |
|---|---|---|
| Historical activities | Garmin activities | Pace dan performance history |
| Average/max HR | Activity metrics | HR response |
| HR zones | Existing HR zone service | Personal HR targets |
| VO2 Max | Daily metrics | Supporting performance context |
| Estimated Load | Existing calculation engine | Training load |
| Training Form | Existing calculation engine | Load/fatigue context |
| Recovery | Existing recovery engine | Readiness |
| Baseline | Existing baseline service | Personal comparison |
| Weekly volume | Existing analytics | Volume progression |
| Longest run | Historical activities | Long-run progression |
| Race goal | Existing Goals & Races | Training objective |
| Training Decision | Existing decision engine | Safety and daily training permission |

Tidak boleh membuat salinan kalkulasi hanya untuk Workout Builder.

## 4.3 Pace Prescription Engine

Target pace harus dihitung berdasarkan performa aktual.

Urutan prioritas evidence:

1. Recent eligible running activities.
2. Recent pace progression.
3. Best efforts yang memenuhi minimum evidence.
4. Race performance atau race estimate jika memenuhi syarat.
5. Historical pace baseline.

Setiap pace prescription harus menyimpan:
- Source activity atau evidence reference.
- Performance window.
- Calculation version.
- Confidence/sufficiency.
- Target pace range.
- Reasoning code.

### Rules

- Jangan mengambil satu aktivitas yang tidak representatif sebagai satu-satunya dasar target.
- Jangan menggunakan pace dari aktivitas yang data quality-nya blocked.
- Jika data belum cukup, tampilkan `insufficient_evidence`.
- Jika target pace tidak bisa dihitung, jangan mengarang angka.
- Gunakan pace range bila lebih sesuai daripada satu angka.

## 4.4 Heart Rate Prescription

Gunakan HR zones personal yang sudah dikonfigurasi.

Contoh mapping konseptual:

| Workout type | HR guidance |
|---|---|
| Easy | Zone 2 |
| Long Run | Umumnya Zone 2 |
| Tempo | Threshold-related zone |
| Interval | HR monitoring; pace sebagai target utama untuk interval pendek |
| Recovery | Zone 1–2 |
| Warm-up | Zone 1–2 |
| Cool-down | Zone 1–2 |

Mapping di atas adalah default policy, bukan hardcoded prescription yang mengabaikan kondisi pengguna.

HR target harus berasal dari HR zones aktual.

Jika HR zones belum valid atau data HR tidak cukup:
- Tandai HR target unavailable.
- Jangan membuat angka BPM.
- Tetap izinkan workout jika target pace dan aturan safety mendukungnya.
- Tampilkan alasan keterbatasan.

## 4.5 Workout Adaptation

Workout Builder harus membaca Training Decision sebelum menghasilkan workout.

Prioritas:
1. Safety constraints.
2. Recovery status.
3. Training load/form.
4. Training objective.
5. Current weekly volume.
6. Workout progression.

Jika Training Decision menyatakan hard session tidak diperbolehkan, Workout Builder tidak boleh menghasilkan interval atau tempo berat yang bertentangan dengan keputusan tersebut.

Jika data tidak cukup, gunakan workout yang aman dan didukung evidence, atau tampilkan unavailable.

---

# 5. Structured Workout Builder

## 5.1 Objective

Membuat workout yang terdiri dari tahapan terstruktur dan dapat dieksekusi melalui Garmin.

Workout bukan sekadar deskripsi teks.

Setiap workout terdiri dari satu atau beberapa steps.

## 5.2 Supported Workout Types

| Type | Description |
|---|---|
| Easy Run | Lari ringan |
| Long Run | Lari jarak panjang |
| Tempo Run | Latihan tempo |
| Interval Run | Interval intensitas tinggi dan recovery |
| Recovery Run | Lari pemulihan |
| Race Pace | Latihan pace target lomba |
| Custom Workout | Workout yang disusun dari steps |

## 5.3 Workout Step Types

- Warm-up.
- Run.
- Interval.
- Recovery.
- Rest.
- Cool-down.

Setiap step dapat memiliki:
- Step type.
- Duration type: time atau distance.
- Duration value.
- Target type: pace, HR zone, HR range, atau open.
- Target minimum.
- Target maximum.
- Instruction text.

## 5.4 Example Structured Workout

Contoh struktur, bukan prescription personal:

**Interval Run**

| Step | Duration | Target |
|---|---:|---|
| Warm-up | 10 menit | Easy / HR Z1–Z2 |
| Push | 2 menit | Individual pace target |
| Recovery | 1 menit | Easy jog |
| Repeat | 5 kali | Push + Recovery |
| Cool-down | 10 menit | Easy / HR Z1–Z2 |

Workout Builder harus mendukung repeat block agar tidak perlu menyimpan setiap repetisi sebagai konfigurasi terpisah.

## 5.5 Target Display

Setiap workout harus menampilkan:

**Pace target**
- Minimum pace.
- Maximum pace.
- Unit min/km.

**Heart rate target**
- HR zone.
- BPM range jika tersedia.
- Target role: primary atau secondary.

Untuk interval pendek:
- Pace menjadi primary target.
- HR menjadi secondary monitoring target.

Untuk easy run:
- HR zone dapat menjadi primary target.
- Pace menjadi secondary guidance.

Target harus mengikuti karakteristik workout.

## 5.6 Workout Validation

Sebelum workout disimpan:

- Duration harus valid.
- Distance harus positif.
- Repeat count harus valid.
- Target range tidak boleh terbalik.
- HR target harus sesuai HR zones.
- Pace range harus masuk akal berdasarkan prescription.
- Workout harus memiliki minimal satu execution step.

---

# 6. Garmin Workout Integration

## 6.1 Objective

Mengirim structured workout STRIDE ke Garmin Connect agar pengguna dapat menjalankannya langsung dari Forerunner 165.

Expected flow:

1. User membuka Training Plan.
2. Memilih workout.
3. STRIDE menghasilkan structured workout.
4. User memilih `Sync to Garmin`.
5. Workout dikirim melalui integrasi yang kompatibel.
6. Workout tersedia di Garmin Connect dan dapat dikirim ke Forerunner 165.
7. User memilih Running Workout di jam.
8. Garmin memandu tahapan workout.

## 6.2 Mandatory Technical Audit

Sebelum implementasi, audit terlebih dahulu:

- Personal API yang digunakan STRIDE.
- Apakah API mendukung workout creation.
- Apakah API mendukung workout scheduling.
- Apakah API mendukung workout push ke Garmin Connect.
- Apakah Garmin Connect dapat meneruskan workout ke Forerunner 165 melalui jalur tersebut.
- Format workout yang diterima.
- Support untuk repeat blocks.
- Support pace targets.
- Support HR targets.
- Support step transitions.
- Authentication dan token lifecycle.
- Rate limits dan error handling.

**Critical constraint:**

Jangan mengasumsikan Garmin Personal API mendukung write workout hanya karena activity sync sudah berjalan.

Jika tidak tersedia:
- Cari jalur integrasi resmi atau kompatibel yang diizinkan.
- Evaluasi kemungkinan FIT workout export/import jika didukung.
- Pisahkan integration adapter dari core workout engine.
- Jangan membuat scraping atau undocumented automation sebagai dependency produksi tanpa evaluasi risiko dan izin.

Jika tidak ada jalur yang dapat diverifikasi, implementasikan workout builder dan export fallback terlebih dahulu. Tandai Garmin push sebagai blocked, bukan berpura-pura berhasil.

## 6.3 Garmin Sync Status

Setiap workout harus memiliki status:

| Status | Meaning |
|---|---|
| Draft | Belum dikirim |
| Ready | Valid untuk dikirim |
| Syncing | Proses pengiriman berlangsung |
| Synced | Berhasil dikirim |
| Failed | Pengiriman gagal |
| Updated | Workout berubah setelah sync |
| Cancelled | Workout dibatalkan |

Setiap sync menyimpan:
- Local workout ID.
- Garmin external workout ID jika tersedia.
- Sync timestamp.
- Sync status.
- Error information.
- Payload version.
- Last successful sync.

## 6.4 Sync Behavior

- Jangan membuat duplikat workout ketika retry.
- Gunakan idempotency key.
- Perubahan workout harus menghasilkan update atau versi baru sesuai kemampuan integrasi.
- Workout yang sudah completed tidak boleh diubah secara diam-diam.
- Kegagalan sync tidak boleh menghapus workout lokal.
- Berikan informasi error yang dapat dipahami pengguna.

---

# 7. Activity Reconciliation

## 7.1 Objective

Aktivitas Garmin yang sudah ada harus otomatis dicocokkan dengan Training Plan, termasuk aktivitas historis.

Contoh masalah saat ini:

Pengguna sudah memiliki aktivitas lari di Garmin, tetapi Training Plan STRIDE tetap menampilkan sesi belum selesai.

Fitur ini harus menyelesaikan masalah tersebut.

## 7.2 Matching Process

Setiap aktivitas yang masuk melalui sync akan diperiksa terhadap sesi latihan yang tersedia.

Matching signals:

- Activity date.
- Sport type.
- Distance.
- Duration.
- Pace.
- Workout structure jika tersedia.
- Garmin workout reference jika tersedia.

Priority:
1. Exact Garmin workout reference.
2. Matching berdasarkan workout execution metadata.
3. Matching berdasarkan tanggal, jenis aktivitas, dan target session.
4. Manual confirmation jika ambigu.

Jangan mengandalkan tanggal dan jarak saja untuk menetapkan completion.

## 7.3 Matching Status

| Status | Description |
|---|---|
| Pending | Belum dievaluasi |
| Matched | Aktivitas cocok dengan sesi |
| Completed | Sesi telah diselesaikan |
| Partial | Sesi hanya terlaksana sebagian |
| Needs Review | Ada beberapa kemungkinan |
| Missed | Sesi terlewat |
| Unmatched | Aktivitas tidak cocok dengan sesi |

## 7.4 Historical Reconciliation

Saat fitur pertama kali diaktifkan:

- Scan aktivitas Garmin yang sudah tersimpan.
- Ambil training sessions yang masih relevan.
- Cari kandidat matching.
- Buat reconciliation records.
- Jangan langsung menandai semua aktivitas sebagai completed.
- Ambiguous matches harus meminta konfirmasi.

Historical reconciliation harus idempotent agar bisa dijalankan ulang tanpa membuat relasi ganda.

## 7.5 Completion Rules

Sesi hanya menjadi completed jika:
- Activity type sesuai.
- Activity memiliki evidence yang cukup.
- Matching confidence memenuhi threshold.
- Tidak ada konflik dengan sesi lain.

Jika aktivitas tidak memenuhi seluruh target:
- Tetap simpan actual activity.
- Tandai partial atau completed dengan deviation, sesuai aturan yang ditentukan.
- Jangan mengubah data Garmin asli.

---

# 8. Planned vs Actual Evaluation

Setelah sesi selesai, STRIDE membandingkan:

| Metric | Planned | Actual |
|---|---|---|
| Distance | Target distance | Actual distance |
| Duration | Target duration | Actual duration |
| Pace | Target pace range | Actual pace |
| HR | Target zone/BPM | Actual HR |
| Intervals | Planned repetitions | Completed repetitions |
| Training load | Planned estimate | Actual load |

Evaluation output:
- Completed as planned.
- Completed with deviation.
- Partial completion.
- Not completed.
- Insufficient evidence.

Contoh insight:

"Workout interval selesai dengan 5 repetisi. Pace pada dua repetisi terakhir lebih lambat dari target, sementara HR meningkat. Sesi tetap tercatat selesai dengan deviation."

Insight ini harus menggunakan data aktual dan tidak boleh dibuat jika evidence tidak tersedia.

---

# 9. Training Plan Integration

Training Plan yang sudah ada harus menjadi sumber jadwal latihan.

Jangan membuat sistem kalender atau training plan baru.

Perubahan yang diperlukan:

- Setiap training session memiliki workout reference.
- Session dapat memiliki structured workout.
- Session memiliki planned prescription.
- Session memiliki actual activity reference.
- Session memiliki completion status.
- Session memiliki evaluation result.
- Session dapat disinkronkan ke Garmin.

Goal & Races tetap menjadi sumber target lomba.

Workout Builder menjadi bagian dari Training Plan, bukan pengganti Goals & Races.

---

# 10. Data Model Proposal

Audit model existing sebelum menambahkan collection atau field baru.

Jangan membuat model duplikat jika struktur yang sama sudah tersedia.

### TrainingWorkout

```ts
{
  _id: ObjectId,
  trainingPlanId: ObjectId,
  trainingSessionId: ObjectId,

  type: string,
  name: string,

  steps: [
    {
      type: string,
      durationType: "time" | "distance",
      durationValue: number,

      target: {
        type: "pace" | "hr_zone" | "hr_range" | "open",
        min: number | null,
        max: number | null,
        zone: number | null,
        unit: string | null,
        priority: "primary" | "secondary"
      }
    }
  ],

  prescription: {
    paceSource: string,
    hrZoneSource: string,
    calculationVersion: string,
    evidenceRefs: string[],
    sufficiency: string
  },

  sync: {
    status: string,
    provider: string | null,
    externalWorkoutId: string | null,
    payloadVersion: number,
    syncedAt: Date | null,
    errorCode: string | null
  },

  createdAt: Date,
  updatedAt: Date
}
```

### WorkoutReconciliation

```ts
{
  _id: ObjectId,

  trainingSessionId: ObjectId,
  workoutId: ObjectId,
  activityId: ObjectId,

  status: string,
  matchingMethod: string,
  confidence: number,

  plannedVsActual: {
    distance: object,
    duration: object,
    pace: object,
    heartRate: object,
    intervals: object
  },

  evaluation: {
    status: string,
    reasons: string[]
  },

  confirmedAt: Date | null,
  createdAt: Date,
  updatedAt: Date
}
```

Schema di atas merupakan proposal konseptual. Ikuti konvensi model, ownership, dan naming yang sudah ada di repository.

---

# 11. UI/UX Requirements

## 11.1 Training Plan

Setiap session menampilkan:
- Workout name.
- Workout type.
- Planned distance/duration.
- Pace target.
- HR target.
- Completion status.
- Garmin sync status.

Actions:
- View Workout.
- Edit Workout.
- Sync to Garmin.
- Retry Sync.
- Confirm Activity jika matching ambigu.

## 11.2 Workout Detail

Tampilkan:
- Workout overview.
- Target pace.
- Target HR.
- Warm-up.
- Main set.
- Recovery.
- Cool-down.
- Repeat structure.
- Garmin sync status.
- Planned vs actual setelah selesai.

## 11.3 Workout Builder

Pengguna dapat:
- Memilih workout type.
- Mengatur warm-up dan cool-down.
- Menambahkan interval.
- Menentukan repeat count.
- Memilih durasi atau jarak.
- Melihat target pace dan HR yang dihitung STRIDE.
- Meninjau workout sebelum sync.

Jangan memaksa pengguna mengisi pace/HR secara manual jika STRIDE sudah memiliki prescription yang valid.

## 11.4 Activity Detail

Jika aktivitas cocok dengan workout:
- Tampilkan linked workout.
- Tampilkan planned vs actual.
- Tampilkan completion status.
- Tampilkan interval performance jika datanya tersedia.

---

# 12. API Proposal

Audit endpoint yang sudah tersedia sebelum membuat endpoint baru.

Contoh kebutuhan API:

```text
GET    /api/v1/training-plan/:id/workouts
GET    /api/v1/workouts/:id
POST   /api/v1/workouts
PATCH  /api/v1/workouts/:id

POST   /api/v1/workouts/:id/sync
GET    /api/v1/workouts/:id/sync-status

POST   /api/v1/training-sessions/:id/reconcile
GET    /api/v1/training-sessions/:id/reconciliation

POST   /api/v1/reconciliation/:id/confirm
POST   /api/v1/reconciliation/:id/reject

POST   /api/v1/reconciliation/historical
```

Endpoint di atas adalah logical contract, bukan instruksi untuk membuat semua route tanpa audit.

---

# 13. Reliability & Safety

Wajib menerapkan:

- Idempotent sync.
- Idempotent reconciliation.
- No duplicate activity matching.
- No silent completion.
- No fabricated pace/HR target.
- Calculation version tracking.
- Evidence provenance.
- Retry-safe Garmin integration.
- Explicit unavailable states.
- Manual confirmation untuk ambiguous matches.
- Audit log untuk perubahan workout dan reconciliation.

Training Decision tetap menjadi otoritas keselamatan latihan.

Jika kondisi pengguna berubah setelah workout dibuat tetapi sebelum workout dijalankan:
- STRIDE harus mengevaluasi ulang Training Decision.
- Workout yang sudah tidak sesuai harus diberi warning atau status perlu ditinjau.
- Jangan menganggap workout yang sudah tersinkron otomatis masih aman dijalankan.

---

# 14. Testing Requirements

## Adaptive Prescription

- Menggunakan pace aktual dari Garmin.
- Menggunakan HR zones personal.
- Tidak menghasilkan target jika evidence tidak cukup.
- Tidak memakai static target.
- Target berubah ketika performance baseline berubah.
- Training Decision membatasi intensitas yang tidak diizinkan.

## Workout Builder

- Warm-up dan cool-down.
- Interval repeat.
- Time-based steps.
- Distance-based steps.
- Pace target.
- HR target.
- Invalid target range.
- Serialization dan deserialization.

## Garmin Integration

- Successful sync.
- Failed sync.
- Retry.
- Duplicate prevention.
- Token expiration.
- Unsupported target.
- Workout update.
- External workout reference.

## Reconciliation

- Exact match.
- Historical match.
- Ambiguous match.
- Wrong activity type.
- Partial completion.
- Duplicate activity.
- Multiple sessions on same day.
- Idempotent reprocessing.

## Regression

Seluruh fitur yang sudah ada harus tetap berfungsi:
- Goals & Races.
- Training Plan.
- Training Decision.
- Coach.
- Performance.
- Recovery.
- Activities.
- Data Quality.
- Garmin sync.

---

# 15. Implementation Phases

## Phase 0 — Repository & Garmin Capability Audit

Deliverables:
- Audit existing Training Plan model.
- Audit activity model dan Garmin identifiers.
- Audit HR zones dan pace calculation.
- Audit Garmin Personal API.
- Verify workout write support.
- Verify Forerunner 165 compatibility.
- Define integration strategy.
- Document blocked capabilities.

**Exit criteria:** Ada bukti teknis tentang jalur workout delivery yang akan digunakan.

## Phase 1 — Adaptive Workout Prescription

Deliverables:
- Pace prescription.
- HR prescription.
- Data sufficiency.
- Evidence provenance.
- Training Decision integration.

**Exit criteria:** Target latihan dihasilkan dari data aktual dan dapat diuji.

## Phase 2 — Structured Workout Builder

Deliverables:
- Workout types.
- Step engine.
- Repeat blocks.
- Pace/HR targets.
- Training Plan integration.
- Workout detail UI.

**Exit criteria:** Workout dapat dibuat, disimpan, dan ditampilkan secara terstruktur.

## Phase 3 — Garmin Workout Integration

Deliverables:
- Garmin adapter.
- Workout serialization.
- Sync status.
- Retry dan idempotency.
- Forerunner 165 execution verification.

**Exit criteria:** Workout berhasil dijalankan dari jam melalui jalur integrasi yang terverifikasi.

Jika API write tidak tersedia, phase ini tidak boleh diklaim selesai hanya karena workout berhasil dibuat secara lokal.

## Phase 4 — Activity Reconciliation

Deliverables:
- Automatic activity matching.
- Historical reconciliation.
- Manual confirmation.
- Completion status.
- Duplicate prevention.

**Exit criteria:** Aktivitas Garmin yang memenuhi syarat dapat otomatis mencentang sesi Training Plan.

## Phase 5 — Planned vs Actual Evaluation

Deliverables:
- Planned vs actual.
- Interval evaluation.
- Completion deviation.
- Training history integration.

**Exit criteria:** STRIDE dapat mengevaluasi hasil latihan berdasarkan prescription awal.

---

# 16. Definition of Done

Fitur dinyatakan selesai jika:

1. Workout menggunakan data aktual Garmin.
2. Target pace dihitung berdasarkan performa terkini.
3. Target HR menggunakan HR zones personal.
4. Data yang tidak cukup menghasilkan unavailable, bukan angka palsu.
5. Workout dapat dibuat secara terstruktur.
6. Workout dapat dikirim ke Forerunner 165 melalui jalur yang terverifikasi.
7. Garmin dapat memandu interval push dan recovery.
8. Aktivitas yang selesai otomatis dicocokkan dengan Training Plan.
9. Historical activities dapat direkonsiliasi.
10. Planned vs actual dapat ditampilkan.
11. Seluruh proses memiliki provenance dan dapat diaudit.
12. Existing STRIDE features tidak mengalami regression.

---

# 17. Out of Scope

Untuk tahap ini tidak termasuk:

- Mengganti calculation engine.
- Mengganti Garmin Connect.
- Membuat ulang Training Plan.
- Membuat AI sebagai pembuat target pace/HR.
- AI yang otomatis mengubah jadwal tanpa approval.
- Membuat native Garmin watch app.
- Mengembangkan algoritma prediksi performa baru.
- Mengubah data aktivitas Garmin asli.

---

# Final Product Vision

STRIDE menjadi pusat kendali latihan.

Pengguna tidak perlu lagi membaca Training Plan lalu mengingat sendiri pace, HR, dan interval yang harus dilakukan.

STRIDE menentukan latihan berdasarkan kondisi aktual, Garmin memandu pelaksanaannya, dan STRIDE mengevaluasi hasilnya.

**Plan in STRIDE → Sync to Garmin → Run with Garmin → Analyze in STRIDE.**