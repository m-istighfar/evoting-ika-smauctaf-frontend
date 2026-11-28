# Arsitektur Frontend E-Voting IKA SMAUCTAF

Dokumen ini mengikuti implementasi lokal yang diperiksa pada 17 November 2026. Acuan alur aktif adalah halaman dan helper yang benar-benar dipanggil, bukan hanya dependensi atau modul yang tersedia. Konfigurasi produksi di luar repo tidak diverifikasi.

## 1. Stack dan cakupan

| Komponen | Implementasi |
| --- | --- |
| Framework | Next.js 15.5.18, App Router, React 18.3.1 |
| Bahasa | TypeScript, TypeScript compiler 5.8.2 |
| Tampilan | Tailwind CSS 3.4.1, Radix/shadcn UI, Lucide, Sonner |
| Grafik dan ekspor | Recharts 2.15.3; jsPDF dimuat dinamis untuk sertifikat voting |
| State dan fetching aktif | React state/effect dan `apiFetch` berbasis browser fetch |
| Provider | TanStack QueryClientProvider dengan stale time 60 detik dan tanpa refetch saat window focus |
| Modul kriptografi tambahan | `@cloudflare/blindrsa-ts` 0.4.6 dan helper blind RSA; belum dipakai halaman voting |

Dependensi MongoDB, Axios, SWR, React Hook Form dan Zod tersedia dalam manifest, tetapi keberadaan dependensi tidak berarti seluruhnya dipakai dalam alur utama. Route API yang ada berfungsi sebagai proxy; tidak ada penyimpanan MongoDB aplikasi pada route tersebut.

## 2. Topologi aktif dan proxy tambahan

```mermaid
flowchart LR
    Browser[Browser voter/admin/operator] -->|apiFetch: /api/be/*| Proxy[Next.js route handler]
    Proxy -->|Authorization diteruskan| API[Backend Go /api/* :8080]
    API --> DB[(PostgreSQL)]
    API --> Redis[(Redis)]
    Redis --> Worker[Worker ballot/feedback]
    Worker --> DB
```

`lib/api.ts` menggunakan `/api/be` sebagai prefix. `app/api/[[...path]]/route.ts` meneruskan path relatif ke base URL `EVOTING_API_URL`. Base URL perlu menyertakan prefix backend, misalnya `http://localhost:8080/api`, karena proxy menambahkan `/login`, `/ballots`, dan path lainnya secara langsung.

| Jalur proxy | Target environment | Authorization | Status penggunaan |
| --- | --- | --- | --- |
| `/api/be/*` | `EVOTING_API_URL` | Diteruskan jika dikirim browser | Dipakai halaman saat ini, termasuk pengiriman suara |
| `/api/bb/*` | `EVOTING_BALLOTBOX_URL` | Tidak diteruskan | Tersedia sebagai jalur tambahan; belum dipakai halaman voting |

Prefix yang diizinkan pada jalur BE: `/login`, `/me`, `/candidates`, `/elections`, `/batches`, `/ballots`, `/admin`. Jalur BB mengizinkan `/ballots`, `/health`, `/elections`, `/results`, `/verify`. Allowlist proxy tidak berarti backend menyediakan semua endpoint tersebut.

Proxy memvalidasi segmen path, menolak traversal/encoding tidak valid, mempertahankan query string, dan melakukan fetch upstream dengan `cache: 'no-store'`. Ia meneruskan Authorization hanya pada jalur BE, body teks dan Content-Type pada metode yang didukung, lalu mengembalikan status/body/Content-Type upstream. Ia tidak memvalidasi JWT sendiri. `OPTIONS` menyediakan CORS berdasarkan `CORS_ORIGINS`; environment target yang hilang menghasilkan 500, kegagalan koneksi upstream menghasilkan 502.

**Backend pendamping di workspace ini hanya menyediakan API tunggal dan worker HMAC.** Dokumentasi ini tidak menganggap layanan Registry/Ballot Box terpisah atau internal admin service key sudah tersedia.

## 3. Struktur dan halaman

```text
app/
  layout.tsx                   Layout server, font Inter/Playfair, provider dan toaster
  providers.tsx                QueryClientProvider di client
  page.tsx                     Halaman publik, election, opsi dan countdown
  login/page.tsx               Login dan penyimpanan token
  vote/page.tsx                Pemilihan bertahap, feedback, receipt dan ekspor PDF
  admin/layout.tsx             Pemeriksaan sesi, role dan navigasi petugas
  admin/page.tsx               Ringkasan
  admin/elections/page.tsx     Pengelolaan election dan pertanyaan
  admin/candidates/page.tsx    Pengelolaan opsi jawaban
  admin/batches/page.tsx       Pengelolaan angkatan
  admin/users/page.tsx         Pengelolaan pengguna, termasuk operator
  admin/results/page.tsx       Hasil, filter, grafik dan feedback
  api/[[...path]]/route.ts     Reverse proxy BE/BB
components/admin/              Dialog pertanyaan, komponen tabel dan helper admin
components/ui/                 Primitif UI
components/Countdown.tsx       Countdown pemilihan
components/NavUser.tsx         Navigasi sesi pengguna
lib/api.ts                     Fetch, sesi, receipt, format tanggal/status
lib/blind-vote.ts              Helper blind credential yang belum terhubung ke halaman
lib/constants/testIds/         Identifier pengujian UI
public/                        Aset statis
```

Halaman interaktif memakai `'use client'`, React hooks dan helper API. Memasang QueryClientProvider tidak otomatis menjadikan request `apiFetch` tercache oleh React Query.

## 4. Sesi dan otorisasi

Login mengirim request melalui `apiFetch('/login')` dan menyimpan JWT di localStorage dengan key `evoting_token`. `getSession()` membaca payload JWT dan mengecek `exp`; decoding di browser bukan verifikasi signature. Backend tetap menjadi pihak yang memvalidasi token dan role.

`/vote` mengarahkan pengguna tanpa sesi ke `/login`. Layout `/admin` menerima admin/operator; operator diarahkan ke `/admin/users` dan hanya mendapat navigasi pengelolaan voter. Pembatasan tampilan ini harus dibaca bersama middleware dan handler backend.

`apiFetch` memasang `Authorization: Bearer <token>` secara default; halaman publik memakai `auth: false` untuk metadata publik. Helper mengirim JSON jika ada body dan melempar error saat HTTP gagal atau respons memiliki `status: 'error'`, dengan status serta payload yang dapat dibaca pemanggil. `clearToken()` menghapus token; receipt lokal tetap tersimpan.

## 5. Alur voting yang dipakai halaman saat ini

```mermaid
sequenceDiagram
    actor U as Pemilih
    participant V as VotePage
    participant L as localStorage
    participant P as Next.js proxy
    participant A as Backend Go
    U->>V: Buka /vote
    V->>L: getSession dan getReceipts
    V->>P: GET elections, candidates, me/voted-elections
    P->>A: /api/* (JWT bila tersedia)
    A-->>V: Metadata dan daftar election yang pernah diikuti
    U->>V: Pilih election
    V->>P: GET elections/:id/questions
    U->>V: Jawab pertanyaan, feedback opsional, review dan konfirmasi
    V->>P: POST /api/be/ballots + JWT + votes + feedback
    P->>A: POST /api/ballots + Authorization
    A-->>V: HTTP 201: receipt_code, queued=true
    V->>L: saveReceipt per election
    V->>V: Tandai election telah diikuti pada state lokal
    V-->>U: Tampilkan receipt, salin kode atau ekspor PDF
```

Halaman memuat elections, candidates dan `/me/voted-elections` secara paralel. Kegagalan mengambil candidates atau daftar partisipasi ditangani dengan fallback array kosong. Saat membuka bilik, receipt lokal atau status partisipasi server mencegah pemilihan ulang melalui UI; backend tetap memeriksa duplikasi.

Pertanyaan diperoleh dari `/elections/:id/questions`, kemudian fallback ke `election.questions`, lalu pertanyaan default. Pemilih menjalani pertanyaan berurutan, feedback bila diaktifkan, review dan konfirmasi. Payload pengiriman:

```json
{
  "election_id": "<election-id>",
  "votes": [
    { "question_id": "<question-id>", "candidate_id": "<candidate-id>" }
  ],
  "feedback": "<teks opsional>"
}
```

Untuk satu pilihan, halaman juga menambahkan `candidate_id` pada level atas untuk kompatibilitas. Pertanyaan fallback `default` dikirim dengan `question_id` kosong. Validasi akhir pertanyaan wajib, kandidat, jadwal, status election dan hak suara dilakukan backend.

**Pengiriman saat ini membawa identitas JWT dan pilihan ke API yang sama.** Tidak ada pemanggilan blind signing, pengiriman lewat `ballotFetch`, atau verifikasi receipt ke Ballot Box dari `app/vote/page.tsx`.

## 6. Receipt, hasil dan penyimpanan browser

| Key localStorage | Isi | Pemakaian |
| --- | --- | --- |
| `evoting_token` | JWT sesi | Autentikasi dan metadata sesi |
| `evoting_receipts` | Peta election ID ke kode, nama election dan waktu lokal | Receipt halaman voting |
| `evoting_pending_credentials` | Peta pending blind credential per election | Hanya helper blind RSA; belum digunakan halaman voting |

Receipt disimpan per election, bukan per akun. Storage dapat dihapus, diubah, atau dipakai bersama oleh akun yang login pada browser yang sama. Daftar partisipasi server berasal dari `voter_logs`; localStorage tidak menjadi bukti final server.

Backend mengembalikan `queued: true`: respons sukses menunjukkan pekerjaan telah diterima antrean Redis, bukan konfirmasi worker sudah menyimpan ballot ke PostgreSQL. Halaman menggunakan `receipt_code`, dengan fallback teks `BLT-TERSIMPAN` bila tidak tersedia. PDF yang dibuat di browser merupakan keluaran lokal, bukan bukti verifikasi kriptografis suara atau hasil pemilihan.

Halaman hasil admin memuat elections, candidates, daftar ballot dan batches melalui `apiFetch`, serta mengambil feedback per election. Frontend menghitung jumlah suara individu dan mode proporsional angkatan (default `batch_weighted`): persentase suara kandidat dalam setiap batch yang berpartisipasi dijumlahkan menjadi poin. Filter pertanyaan diterapkan sebelum perhitungan; pada tab semua pertanyaan, unit hitung adalah baris ballot jawaban, bukan pemilih unik. Grafik/filter frontend memakai data yang dimuat tersebut; jangan menganggap seluruhnya bersumber dari counter real-time Redis. Perubahan data backend dapat memerlukan pemuatan ulang halaman/data.

## 7. Modul blind RSA yang belum terintegrasi

`lib/blind-vote.ts` menyediakan RSABSSA SHA384 PSS Randomized. Helper memeriksa certificate election/batch, memverifikasi signature Ed25519 menggunakan `NEXT_PUBLIC_CREDENTIAL_DIRECTORY_PUBLIC_KEY`, membuat serial acak, melakukan blinding, finalize dan verifikasi signature, serta menyimpan pending state untuk retry. `ballotFetch` di `lib/api.ts` menyediakan POST tanpa header Authorization melalui `/api/bb`.

Keduanya tersedia sebagai modul tambahan dan tidak dipanggil oleh halaman voting saat ini. Backend pendamping tidak memiliki route penerbitan credential, entrypoint Ballot Box, ataupun endpoint verifikasi receipt yang diasumsikan rancangan tersebut. Menambahkan environment BB/public key saja tidak mengaktifkan protokol baru. Integrasi memerlukan perubahan backend dan alur UI yang konsisten, beserta pengujian protokol.

## 8. Build, konfigurasi dan batas deployment

| Environment | Fungsi |
| --- | --- |
| `EVOTING_API_URL` | Base URL server-side backend aktif, termasuk `/api` |
| `CORS_ORIGINS` | Pengaturan CORS proxy Next.js |
| `EVOTING_BALLOTBOX_URL` | Target jalur tambahan `/api/bb`; belum diperlukan oleh halaman aktif |
| `NEXT_PUBLIC_CREDENTIAL_DIRECTORY_PUBLIC_KEY` | Public key untuk helper certificate blind RSA; belum digunakan alur aktif |

Konfigurasi `NEXT_PUBLIC_*` merupakan konfigurasi yang dapat diakses browser, sehingga tidak boleh berisi private key/secret. Tidak ada nilai credential produksi yang perlu ditulis di dokumen arsitektur.

Script `dev` (juga alias `dev:no-reload` dan `dev:webpack`) menjalankan `next dev` pada `0.0.0.0:3000`; `build` menjalankan `next build` dan `start` menjalankan `next start`. `output: 'standalone'` menghasilkan output server Node.js, bukan binary native. Repo tidak menetapkan deployment Docker sebagai satu-satunya metode.

`next.config.js` melewati error TypeScript dan lint saat build (`ignoreBuildErrors`, `ignoreDuringBuilds`); build sukses bukan bukti type-check lulus. Type-check terpisah dapat dijalankan dengan `npx tsc --noEmit` ketika toolchain tersedia. Konfigurasi juga menonaktifkan optimisasi gambar, menetapkan external package MongoDB, dan mengatur polling watcher development.

Header respons global meliputi `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` dan `Referrer-Policy: strict-origin-when-cross-origin`. CSP tersebut hanya mengatur embedding frame; dokumen ini tidak mengklaim pembatasan script lengkap. TLS, retensi log, APM, kontrol akses infrastruktur dan kesesuaian versi produksi perlu diverifikasi pada deployment.

## 9. Acuan implementasi

- [Halaman voting](app/vote/page.tsx), [helper API/sesi/receipt](lib/api.ts), dan [helper blind RSA](lib/blind-vote.ts).
- [Proxy Next.js](app/api/[[...path]]/route.ts) dan [layout petugas](app/admin/layout.tsx).
- [Halaman hasil](app/admin/results/page.tsx), [provider](app/providers.tsx), dan [konfigurasi build](next.config.js).

Perbarui dokumen ini ketika jalur API, protokol voting, penyimpanan sesi, halaman, atau konfigurasi deployment berubah. Cocokkan juga dengan `ARCHITECTURE.md` backend sebelum menyatakan dukungan fitur lintas layanan.

## 10. Penguncian konfigurasi tahap 2

Halaman admin dan dialog question memakai `hooks/use-configuration-policy.ts` untuk GET `/admin/configuration-policy`. Capability berasal dari guard backend; sebelum termuat, aksi perubahan ditahan. Helper apiFetch mengirim event lokal setelah mutasi/409 agar hook memperbarui kebijakan dan membersihkan pilihan bulk yang tidak lagi sah. Konflik tetap ditampilkan melalui pesan server; kebijakan frontend bukan pengganti enforcement backend.

Election disimpan sebagai draft. Aksi “Aktifkan dan kunci” memakai PUT status-only `{"status":"active"}` terpisah dari edit, dengan konfirmasi bahwa konfigurasi/roster terkunci sejak aktivasi. Active/complete tidak dapat dibuka kembali menjadi draft. Dialog question memakai endpoint admin agar draft dapat dibaca, tetapi form hanya editable saat capability mengizinkan.

Roster/batch dibekukan selama ada active election. Aksi edit/hapus/pindah opsi dan bulk hanya tersedia sesuai capability; kontak/password pengguna tetap dapat diperbaiki bila sah, sedangkan role/batch dan nama profil kandidat mengikuti aturan backend. Label complete berarti ditutup, bukan verifikasi hasil final atau bukti antrean selesai.
