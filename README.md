# EduCloud Storage

Sistem manajemen penyimpanan dokumen akademik berbasis Cloud Computing untuk institusi pendidikan, dibangun dengan **React + TypeScript + Tailwind CSS**, **Node.js + Express**, **Supabase PostgreSQL**, dan **Supabase Storage**.

## Fitur Utama

- **Dashboard Ringkas & Real-time**: Menampilkan jumlah bucket, jumlah file tersimpan, total penggunaan penyimpanan, distribusi kapasitas per bucket, dan log aktivitas terbaru dari database.
- **Manajemen Bucket**: Tersedia 5 bucket utama (`bucket-akademik`, `bucket-dosen`, `bucket-materi`, `bucket-administrasi`, `bucket-arsip`), pembuatan bucket baru, dan penghapusan bucket dengan konfirmasi nama bucket yang membersihkan seluruh objek di Supabase Storage & PostgreSQL melalui backend.
- **Manajemen Folder & Subfolder**: Mendukung struktur folder bertingkat menggunakan representasi path di Supabase Storage dan navigasi breadcrumb.
- **Upload File Drag & Drop**: Mendukung upload multi-file format **PDF**, **DOCX**, **XLSX**, dan **JPG** langsung ke bucket dan folder terpilih di Supabase Storage.
- **Pencarian File Global**: Pencarian dokumen berdasarkan nama file langsung dari data PostgreSQL, lengkap dengan lokasi bucket, folder, pratinjau, dan tautan navigasi langsung.
- **Preview, Download, & Hapus File**: Pratinjau langsung untuk file PDF dan JPG, detail dokumen untuk DOCX/XLSX, unduh file langsung dari Supabase Storage, serta konfirmasi sebelum penghapusan.

---

## Struktur Proyek

```text
├── server.ts                  # Entry point Express + Vite middleware / static serving
├── server/
│   ├── supabase.ts            # Inisialisasi Supabase Admin Client (Service Role Key) & sinkronisasi bucket
│   ├── validators.ts          # Validasi nama bucket, path folder, format file, sanitasi header
│   └── routes.ts              # REST API (/api/dashboard, /api/buckets, /api/folders, /api/files)
├── supabase/
│   └── schema.sql             # Skema tabel PostgreSQL, index, RLS, & seed 5 bucket default
├── src/
│   ├── types/storage.ts       # Tipe TypeScript aplikasi
│   ├── services/api.ts        # Klien HTTP frontend ke backend /api/*
│   ├── utils/format.ts        # Utilitas format ukuran byte & tanggal
│   ├── components/            # Komponen UI modular (Sidebar, TopBar, Views, Modals, Toast)
│   └── App.tsx                # Orkestrasi layout dashboard & state aplikasi
├── .env.example               # Contoh konfigurasi environment variables
└── package.json
```

---

## Panduan Instalasi & Konfigurasi Supabase

### 1. Buat Proyek di Supabase
1. Masuk ke [Supabase Dashboard](https://supabase.com/dashboard) dan buat proyek baru.
2. Buka menu **Project Settings → API**, lalu catat:
   - `Project URL` (`SUPABASE_URL`)
   - `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY`)

> **Penting (Keamanan):** Jangan pernah meletakkan `SUPABASE_SERVICE_ROLE_KEY` di frontend atau variabel berawalan `VITE_`. Kunci ini hanya dibaca oleh backend Node.js (`server/supabase.ts`).

### 2. Jalankan Skema SQL di Supabase PostgreSQL
1. Buka menu **SQL Editor** di Supabase Dashboard.
2. Salin seluruh isi file `supabase/schema.sql` dan jalankan (**Run**).
3. Skema akan membuat tabel `edu_buckets`, `edu_folders`, `edu_files`, dan `edu_activity_logs`, mengaktifkan Row Level Security (RLS), serta menyiapkan 5 bucket default.

### 3. Konfigurasi Environment Variables
Salin `.env.example` menjadi `.env` (untuk lokal) atau atur di panel **Secrets / Environment Variables** pada platform hosting Anda:

```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
PORT=3000
```

### 4. Menjalankan Secara Lokal

```bash
# 1. Instal dependensi
npm install

# 2. Jalankan server pengembangan (Express + Vite pada port 3000)
npm run dev
```

Buka browser pada `http://localhost:3000`. Saat pertama kali terhubung ke Supabase, aplikasi otomatis menyinkronkan kelima bucket default ke **Supabase Storage**.

---

## Deployment Publik (Production)

```bash
# 1. Build frontend produksi ke folder dist/
npm run build

# 2. Jalankan server Node.js produksi pada port 3000 (atau PORT env)
npm start
```

Pastikan variabel lingkungan `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` telah diatur pada layanan cloud / container tempat aplikasi dijalankan.
