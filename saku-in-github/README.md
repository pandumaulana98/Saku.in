# Saku.in — AI-Powered Personal Finance Management SaaS

> **Saku aman, mental aman.**

Platform manajemen keuangan pribadi berbasis **Hybrid AI** (Deterministic Financial Rules Engine + LLM opsional) dengan antarmuka **Bahasa Indonesia**, format **IDR** (`Rp1.000`, `Rp100.000`, `Rp1.000.000`), desain **Dark-First responsive** (Desktop & Mobile), dan isolasi data penuh via **Supabase Row Level Security (RLS)**.

## Tech Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, Sonner
- **Backend / Database:** Supabase PostgreSQL (16+ tabel ber-RLS), Supabase Storage (`receipts` privat), Netlify Functions
- **Hybrid AI:** Deterministic Financial Engine (`src/lib/finance-engine/`) + LLM server-side opsional (`netlify/functions/ai-advisor.ts`)

## Fitur Utama
- **Auth Nickname Aman:** Registrasi/login via Netlify Functions + Supabase Auth, password di-hash, rate-limiting 5 percobaan/15 menit, tanpa auth palsu di `localStorage`.
- **Dashboard & Filter Periode:** KPI saldo, net worth, pemasukan/pengeluaran, utang, savings rate, Daily Safe-to-Spend, Health & Discipline Score, grafik Recharts.
- **Transaksi & Smart Input:** CRUD income/expense/transfer (transfer tidak double-count), Smart Input bahasa natural Indonesia dengan konfirmasi, transaksi berulang, upload bukti, Export CSV.
- **Akun & Wallet:** Multi-akun (Cash, Bank, E-Wallet, Tabungan, Dana Darurat, Investasi) + transfer antar akun.
- **Budgeting & Daily Safe-to-Spend:** Batas kategori, prediksi akhir periode, perhitungan batas aman harian setelah dikurangi tagihan/cicilan/target.
- **Utang & Strategi:** Simulasi **Snowball** vs **Avalanche**, riwayat cicilan, simulasi ekstra pembayaran.
- **Target Keuangan:** Evaluasi kelayakan realistis berdasarkan arus kas aktual.
- **5 Financial Modes:** Balanced, Aggressive Saving, Debt-Free, Survival, Goal-Oriented.
- **AI Financial Advisor:** Format wajib *Finding · Evidence · Risk · Recommendation · Expected Impact*, 4 gaya ketegasan, riwayat percakapan per user, fallback otomatis ke Rules Engine jika API key belum diset.
- **Laporan & What-If Simulator:** Breakdown skor kesehatan transparan + simulasi skenario deterministik + Export CSV.
- **Kalender Keuangan:** Agenda gajian, tagihan rutin, cicilan, dan deadline target.
- **Super Admin Console:** Statistik pengguna, aktif/nonaktif akun, kuota AI, dan audit logs (tanpa akses bebas membaca transaksi pribadi user).

## Formula Financial Health Score (0–100)
Berbasis **perilaku dan rasio**, bukan besarnya pendapatan/kekayaan:
- **Cash Flow (25%):** Positif & semakin besar rasio surplus, semakin tinggi.
- **Savings Rate (20%):** ≥20% = 100, ≥10% = 75, >0% = 50, ≤0% = 15.
- **Beban Utang (20%):** Tanpa utang = 100, cicilan ≤20% income = 85, ≤30% = 70, ≤40% = 45, >40% = 20.
- **Dana Darurat (15%):** Rasio saldo akun Dana Darurat terhadap target 6× pengeluaran bulanan.
- **Disiplin Budget (20%):** Kepatuhan pada seluruh budget aktif.

## Setup Lokal & Deployment
1. **Salin env:** `cp .env.example .env` lalu isi variabel Supabase.
2. **Jalankan migration SQL:** Eksekusi `supabase/migrations/20261230000001_initial_schema.sql` di Supabase SQL Editor.
3. **Install & build:**
   ```bash
   npm install
   npm run test
   npm run build
   ```
4. **Provision Super Admin** (server-side):
   ```bash
   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... SUPER_ADMIN_NICKNAME=... SUPER_ADMIN_PASSWORD=... npm run provision-admin
   ```
5. **Deploy ke Netlify:** Hubungkan repo ini ke Netlify, atur environment variable dari `.env.example` (jangan pakai prefix `VITE_` untuk secret). Redirect `/api/*` ke `/.netlify/functions/:splat` sudah dikonfigurasi di `netlify.toml`.
