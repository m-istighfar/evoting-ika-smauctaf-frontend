# AI Agent Guidelines - E-Voting IKA SMAUCTAF Frontend

Dokumen ini berisi konteks arsitektur, panduan teknis, dan aturan konvensi untuk AI Coding Assistant saat mengembangkan kode di repositori frontend ini.

---

Arsitektur implementasi saat ini dijelaskan di [ARCHITECTURE.md](ARCHITECTURE.md); perbarui dokumen tersebut ketika alur atau model berubah.

## 1. Ringkasan Proyek & Tech Stack
Frontend web application untuk sistem pemilihan umum online Ikatan Alumni SMA Unggulan CT Foundation (IKA SMAUCTAF).

- **Framework**: [Next.js 15 (App Router)](https://nextjs.org/)
- **Bahasa**: TypeScript / React 18
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **UI Components**: [Radix UI](https://www.radix-ui.com/) + [shadcn/ui](https://ui.shadcn.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **State & Data Fetching**: React state/effect dan custom `apiFetch` proxy; TanStack Query provider tersedia
- **Form & Validation**: React Hook Form + Zod
- **Notifications / Toast**: Sonner

---

## 2. Struktur Direktori & Konvensi
```
├── app/                  # Next.js App Router (pages, layouts, route handlers)
│   ├── api/              # Route handlers (termasuk reverse proxy ke backend)
│   ├── layout.tsx        # Root layout, font providers, Toaster
│   └── globals.css       # Tailwind base styles & CSS variables
├── components/           # Komponen UI Reusable
│   ├── ui/               # shadcn / Radix primitives (Button, Dialog, Switch, dll.)
│   └── ...               # Komponen domain spesifik (Countdown, Card, Navbar, dll.)
├── lib/                  # Helper utilities, API clients, constants
│   ├── api.ts            # Client-side API fetcher (`apiFetch`, auth token helpers)
│   └── utils.ts          # Utility functions (`cn` classnames merger, dll.)
├── public/               # Asset statis (logo, favicon, images)
└── package.json          # Dependency manifest & scripts
```

---

## 3. Konvensi Kode & Standar Pengembangan

### A. Komunikasi API ke Backend
- Alur aktif memakai `/api/be/*` dan `apiFetch` ke backend tunggal, termasuk `POST /ballots` dengan JWT.
- Proxy `/api/bb/*` dan `ballotFetch` tersedia tetapi belum dipakai halaman voting. Jika mengintegrasikan jalur ini, jangan mengirim JWT atau identitas pemilih ke Ballot Box; jangan menganggap backend pendamping sudah mendukungnya.
- **Autentikasi**: Token JWT disimpan di `localStorage` dengan key `evoting_token` dan diekstrak via helper `getToken()`, `setToken()`, `clearToken()`, dan `getSession()`.
- Selalu sesuaikan payload request dan struktur response dengan backend standard format (`status`, `code`, `message`, `data`, `errors`).

### B. Komponen & Styling
- Gunakan Tailwind CSS utility classes. Gabungkan class kondisional dengan utility `cn(...)` dari `@/lib/utils`.
- Manfaatkan komponen dari `@/components/ui/*` (shadcn/ui style) untuk konsistensi desain UI, aksesibilitas (*a11y*), dan interaksi modal/dialog/form.
- Pisahkan komponen *Client* (`'use client'`) dan *Server Component* sesuai kebutuhan rendering Next.js.
- Berikan feedback interaksi yang jelas kepada pengguna (loading skeleton, disabled state pada tombol saat submit, dan feedback toast via `sonner`).

### C. Alur Voting & Keamanan
- Ikuti alur aktif di `app/vote/page.tsx`: kirim `election_id`, array `votes`, dan feedback opsional melalui `apiFetch('/ballots')` dengan JWT.
- Status partisipasi global dibaca dari `/me/voted-elections`; receipt lokal hanya tersimpan per election pada browser dan bukan per akun.
- Respons HTTP 201 backend berisi `queued: true`: suara masuk antrean Redis, belum merupakan konfirmasi persistensi PostgreSQL. Jangan mendokumentasikannya sebagai receipt durable atau bukti end-to-end.
- `lib/blind-vote.ts` menyediakan helper RSABSSA randomized dan verifikasi certificate Ed25519, tetapi belum diimpor oleh halaman voting. Jangan menyatakan protokol ini aktif tanpa integrasi frontend/backend yang sesuai.
- Jika protokol blind credential diintegrasikan dengan instruksi eksplisit, gunakan library yang ada, verifikasi certificate election/batch terhadap public key, simpan pending blinded state sebelum issuance agar retry konsisten, dan larang perubahan kandidat selama ballot pending. Finalize/verifikasi signature sebelum mengirim certificate, prepared message, signature dan candidate ID tanpa JWT; bersihkan pending state hanya setelah konfirmasi durable dari layanan yang mendukungnya. Jangan menulis primitive kriptografi sendiri.

---

## 4. Perintah Operasional Penting

| Perintah | Deskripsi |
| :--- | :--- |
| `yarn dev` atau `npm run dev` | Menjalankan Next.js development server (port 3000) |
| `yarn build` atau `npm run build` | Menjalankan build production (konfigurasi saat ini melewati type validation) |
| `npx tsc --noEmit` | Type-check frontend; perbaiki diagnostic baru pada file yang disentuh dan catat baseline existing |
| `yarn start` atau `npm run start` | Menjalankan server Next.js production |

---

## 5. Instruksi Khusus untuk AI Agent Saat Melakukan Task
1. **Verifikasi Tipe Data**:
   - Periksa diagnostic TypeScript pada helper/komponen yang disentuh; `next.config.js` mengatur `ignoreBuildErrors: true`, jadi build tidak menjadi type-check gate.
2. **Konsistensi UI/UX**:
   - Pertahankan tema warna gold/navy khas IKA SMAUCTAF dan tipografi (Inter & Playfair Display).
   - Pastikan layout responsif (mobile-first dan desktop friendly).
3. **Pemisahan Logika**:
   - Jangan menaruh logika bisnis yang rumit langsung di dalam render JSX; ekstrak ke custom hooks atau utility function di `lib/`.

## 6. Konfigurasi tahap 2

- Gunakan useConfigurationPolicy untuk capability private admin/operator; aksi mutatif ditahan sebelum metadata termuat. Tangani HTTP 409 dan refresh state, jangan menganggap bulk dapat sukses sebagian.
- Election dibuat draft saja. Aktivasi memakai PUT status-only terpisah setelah konfigurasi lengkap; jangan menampilkan opsi active→inactive atau pembukaan ulang complete.
- Pertahankan akses koreksi kontak/password yang sah saat roster dibekukan; role/batch dan profil kandidat harus mengikuti capability backend.
