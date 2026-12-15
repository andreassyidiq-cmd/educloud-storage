import { Database, KeyRound, RefreshCw, Terminal } from 'lucide-react';

interface SetupNoticeProps {
  mode: 'missing_env' | 'missing_schema' | 'connection_error';
  message?: string;
  checking: boolean;
  onRetry: () => void;
}

export function SetupNotice({ mode, message, checking, onRetry }: SetupNoticeProps) {
  const isEnvMissing = mode === 'missing_env';
  const isSchemaMissing = mode === 'missing_schema';

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <p className="text-xs font-mono font-medium text-blue-800">EduCloud Storage</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {isEnvMissing
                ? 'Konfigurasi Environment Supabase Diperlukan'
                : isSchemaMissing
                  ? 'Inisialisasi Skema Database PostgreSQL'
                  : 'Koneksi ke Supabase Gagal'}
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {isEnvMissing
                ? 'EduCloud Storage terhubung langsung ke Supabase PostgreSQL dan Supabase Storage melalui backend Node.js. Atur kredensial server sebelum mulai mengelola dokumen akademik.'
                : isSchemaMissing
                  ? 'Koneksi ke proyek Supabase berhasil, namun tabel EduCloud belum ditemukan di database PostgreSQL.'
                  : message || 'Tidak dapat menjangkau server Supabase. Periksa URL dan Service Role Key Anda.'}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-5">
          {isEnvMissing && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <KeyRound className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    1. Tambahkan Variabel Environment Server
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Buka panel Secrets atau file <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.env</code> di server dan masukkan konfigurasi dari Supabase Dashboard (Project Settings → API):
                  </p>
                  <pre className="mt-2.5 bg-slate-900 text-slate-100 rounded-lg p-3.5 text-xs font-mono overflow-x-auto">
{`SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key`}
                  </pre>
                  <p className="mt-2 text-xs text-slate-500">
                    Demi keamanan, <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> hanya dibaca di backend Node.js dan tidak pernah dikirim ke browser.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {isEnvMissing ? '2. Jalankan Skema SQL di Supabase' : 'Jalankan Skema SQL di Supabase SQL Editor'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Salin isi file <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">supabase/schema.sql</code> ke menu <strong>SQL Editor</strong> pada Supabase Dashboard, lalu klik <strong>Run</strong> untuk membuat tabel dan 5 bucket akademik default.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Terminal className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Sinkronisasi Otomatis Storage Bucket
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Setelah environment aktif dan tabel tersedia, sistem otomatis membuat lima bucket wajib (<code className="font-mono text-xs">bucket-akademik</code>, <code className="font-mono text-xs">bucket-dosen</code>, <code className="font-mono text-xs">bucket-materi</code>, <code className="font-mono text-xs">bucket-administrasi</code>, <code className="font-mono text-xs">bucket-arsip</code>) di Supabase Storage.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500">
            Panduan lengkap tersedia di <code className="font-mono">README.md</code>
          </span>
          <button
            type="button"
            onClick={onRetry}
            disabled={checking}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Memeriksa...' : 'Periksa Koneksi Ulang'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
