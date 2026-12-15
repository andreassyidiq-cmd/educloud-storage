-- ============================================================================
-- EduCloud Storage — Supabase PostgreSQL Schema
-- Jalankan skrip ini di Supabase Dashboard -> SQL Editor
-- ============================================================================

-- Ekstensi UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabel Buckets
CREATE TABLE IF NOT EXISTS public.edu_buckets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  capacity_bytes BIGINT NOT NULL DEFAULT 5368709120, -- Default 5 GB
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT edu_buckets_name_format CHECK (name ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
  CONSTRAINT edu_buckets_capacity_positive CHECK (capacity_bytes > 0)
);

-- 2. Tabel Folders (merepresentasikan hierarki path folder di Supabase Storage)
CREATE TABLE IF NOT EXISTS public.edu_folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_name TEXT NOT NULL REFERENCES public.edu_buckets(name) ON DELETE CASCADE,
  name TEXT NOT NULL,
  folder_path TEXT NOT NULL,      -- Contoh: '2026/Ganjil/Silabus' (tanpa slash awal/akhir)
  parent_path TEXT NOT NULL DEFAULT '', -- Contoh: '2026/Ganjil' atau '' jika di root bucket
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT edu_folders_unique_path UNIQUE (bucket_name, folder_path)
);

CREATE INDEX IF NOT EXISTS idx_edu_folders_bucket_parent
  ON public.edu_folders (bucket_name, parent_path);

-- 3. Tabel Files (metadata dokumen yang tersimpan di Supabase Storage)
CREATE TABLE IF NOT EXISTS public.edu_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_name TEXT NOT NULL REFERENCES public.edu_buckets(name) ON DELETE CASCADE,
  folder_path TEXT NOT NULL DEFAULT '', -- '' jika berada di root bucket
  storage_path TEXT NOT NULL,           -- Path lengkap di Supabase Storage
  name TEXT NOT NULL,
  format TEXT NOT NULL,                 -- 'PDF' | 'DOCX' | 'XLSX' | 'JPG'
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT edu_files_unique_storage_path UNIQUE (bucket_name, storage_path),
  CONSTRAINT edu_files_allowed_format CHECK (format IN ('PDF', 'DOCX', 'XLSX', 'JPG')),
  CONSTRAINT edu_files_size_non_negative CHECK (size_bytes >= 0)
);

CREATE INDEX IF NOT EXISTS idx_edu_files_bucket_folder
  ON public.edu_files (bucket_name, folder_path);

CREATE INDEX IF NOT EXISTS idx_edu_files_name_search
  ON public.edu_files (name);

CREATE INDEX IF NOT EXISTS idx_edu_files_uploaded_at
  ON public.edu_files (uploaded_at DESC);

-- 4. Tabel Activity Logs (mencatat aktivitas nyata file, folder, dan bucket)
CREATE TABLE IF NOT EXISTS public.edu_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL, -- 'UPLOAD_FILE' | 'DELETE_FILE' | 'CREATE_FOLDER' | 'DELETE_FOLDER' | 'CREATE_BUCKET' | 'DELETE_BUCKET' | 'DOWNLOAD_FILE'
  target_name TEXT NOT NULL,
  bucket_name TEXT NOT NULL,
  folder_path TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_edu_activity_created_at
  ON public.edu_activity_logs (created_at DESC);

-- 5. Keamanan Row Level Security (RLS)
-- Aktifkan RLS agar key anon/publik tidak dapat mengakses tabel langsung dari browser.
-- Backend Node.js menggunakan SUPABASE_SERVICE_ROLE_KEY yang berjalan aman di server.
ALTER TABLE public.edu_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_activity_logs ENABLE ROW LEVEL SECURITY;

-- 6. Seed 5 Bucket Default Wajib EduCloud Storage
INSERT INTO public.edu_buckets (name, description, capacity_bytes, is_default)
VALUES
  ('bucket-akademik', 'Dokumen kurikulum, kalender akademik, silabus, jadwal perkuliahan, dan SK akademik.', 10737418240, TRUE),
  ('bucket-dosen', 'Berkas pengajaran dosen, RPS, modul penelitian, publikasi ilmiah, dan sertifikasi pendidik.', 10737418240, TRUE),
  ('bucket-materi', 'Bahan ajar perkuliahan, slide presentasi, lembar praktikum, dan referensi mahasiswa.', 16106127360, TRUE),
  ('bucket-administrasi', 'Surat menyurat resmi, formulir administrasi mahasiswa, keuangan, dan tata usaha kampus.', 5368709120, TRUE),
  ('bucket-arsip', 'Arsip dokumen historis institusi, akreditasi program studi, dan laporan tahunan.', 21474836480, TRUE)
ON CONFLICT (name) DO NOTHING;
