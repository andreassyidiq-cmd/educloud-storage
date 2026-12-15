import {
  ArrowRight,
  Database,
  Eye,
  FileText,
  FolderOpen,
  HardDrive,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { BucketItem, DashboardData, FileItem } from '../types/storage';
import {
  computeUsagePercentage,
  formatActivityLabel,
  formatBytes,
  formatDateTime,
} from '../utils/format';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  onSelectBucket: (bucketName: string, folderPath?: string) => void;
  onOpenCreateBucket: () => void;
  onRequestDeleteBucket: (bucket: BucketItem) => void;
  onRestoreDefaults: () => void;
  restoringDefaults: boolean;
  onPreviewFile: (file: FileItem) => void;
}

const REQUIRED_DEFAULT_NAMES = [
  'bucket-akademik',
  'bucket-dosen',
  'bucket-materi',
  'bucket-administrasi',
  'bucket-arsip',
];

export function DashboardView({
  data,
  loading,
  onSelectBucket,
  onOpenCreateBucket,
  onRequestDeleteBucket,
  onRestoreDefaults,
  restoringDefaults,
  onPreviewFile,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
              <div className="h-3.5 w-24 bg-slate-200 rounded" />
              <div className="mt-3 h-7 w-20 bg-slate-200 rounded" />
              <div className="mt-2 h-3 w-32 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 animate-pulse">
          <div className="h-5 w-48 bg-slate-200 rounded mb-4" />
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-11 bg-slate-100 rounded" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const existingNames = new Set(data.buckets.map((b) => b.name));
  const missingDefaults = REQUIRED_DEFAULT_NAMES.some((name) => !existingNames.has(name));
  const totalPct = computeUsagePercentage(data.totalUsedBytes, data.totalCapacityBytes);

  return (
    <div className="space-y-6">
      {/* Page Intro */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Penyimpanan Akademik
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ringkasan kapasitas bucket, arsip dokumen institusi, dan aktivitas cloud storage secara langsung.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {missingDefaults && (
            <button
              type="button"
              onClick={onRestoreDefaults}
              disabled={restoringDefaults}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className={`w-4 h-4 ${restoringDefaults ? 'animate-spin' : ''}`} />
              <span>Pulihkan 5 Bucket Wajib</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCreateBucket}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Bucket</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Jumlah Bucket</span>
            <Database className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {data.bucketCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Aktif di Supabase Storage
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Jumlah File</span>
            <FileText className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {data.fileCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            PDF, DOCX, XLSX, dan JPG
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Penggunaan Penyimpanan</span>
            <HardDrive className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatBytes(data.totalUsedBytes)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {totalPct}% dari {formatBytes(data.totalCapacityBytes)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Aktivitas Tercatat</span>
            <FolderOpen className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {data.recentActivities.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {data.recentActivities[0]
              ? formatDateTime(data.recentActivities[0].created_at)
              : 'Belum ada aktivitas'}
          </p>
        </div>
      </div>

      {/* Bucket Management Overview Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Manajemen Bucket Akademik
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik nama bucket untuk mengelola folder, subfolder, dan mengunggah dokumen.
            </p>
          </div>
        </div>

        {data.buckets.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">Belum ada bucket penyimpanan</p>
            <p className="mt-1 text-xs text-slate-500">
              Buat bucket baru atau pulihkan 5 bucket akademik default.
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onRestoreDefaults}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Pulihkan 5 Bucket Default
              </button>
              <button
                type="button"
                onClick={onOpenCreateBucket}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
              >
                Buat Bucket Baru
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Nama Bucket</th>
                  <th className="py-3 px-4">Deskripsi</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Jumlah File</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Penggunaan / Kapasitas</th>
                  <th className="py-3 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {data.buckets.map((bucket) => {
                  const pct = computeUsagePercentage(bucket.used_bytes, bucket.capacity_bytes);
                  return (
                    <tr
                      key={bucket.name}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-6 align-top whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectBucket(bucket.name, '')}
                          className="font-mono text-xs sm:text-sm font-semibold text-blue-800 hover:text-blue-600 hover:underline text-left"
                        >
                          {bucket.name}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 align-top text-xs sm:text-sm text-slate-600 max-w-md">
                        {bucket.description}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {bucket.file_count}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-1.5 min-w-[140px]">
                          <span className="text-xs font-mono tabular-nums text-slate-700">
                            {formatBytes(bucket.used_bytes)} / {formatBytes(bucket.capacity_bytes)}
                          </span>
                          <div className="w-32 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-700 rounded-full transition-all"
                              style={{ width: `${Math.max(pct, bucket.used_bytes > 0 ? 3 : 0)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-6 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectBucket(bucket.name, '')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
                          >
                            <span>Buka</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDeleteBucket(bucket)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title={`Hapus bucket ${bucket.name}`}
                            aria-label={`Hapus bucket ${bucket.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Activity & Recent Uploads */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Recent Activity Log */}
        <section className="bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Aktivitas File Terbaru
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Riwayat operasi upload, penghapusan, folder, dan unduhan dari PostgreSQL.
            </p>
          </div>

          <div className="flex-1 divide-y divide-slate-100">
            {data.recentActivities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada aktivitas penyimpanan yang tercatat.
              </div>
            ) : (
              data.recentActivities.slice(0, 8).map((activity) => (
                <div key={activity.id} className="px-6 py-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {activity.target_name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      <span>{formatActivityLabel(activity.action)}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono">{activity.bucket_name}</span>
                      {activity.folder_path && (
                        <>
                          <span className="mx-1" aria-hidden="true">/</span>
                          <span className="font-mono">{activity.folder_path}</span>
                        </>
                      )}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                    {formatDateTime(activity.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recently Uploaded Files */}
        <section className="bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Dokumen Terbaru Diunggah
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Akses cepat untuk pratinjau atau membuka lokasi folder dokumen.
            </p>
          </div>

          <div className="flex-1 divide-y divide-slate-100">
            {data.recentFiles.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada dokumen yang diunggah. Pilih salah satu bucket di sebelah kiri untuk mulai mengunggah file.
              </div>
            ) : (
              data.recentFiles.map((file) => (
                <div
                  key={file.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onPreviewFile(file)}
                      className="text-sm font-medium text-slate-900 hover:text-blue-700 truncate block text-left max-w-full"
                    >
                      {file.name}
                    </button>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      <span className="font-mono">{file.format}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatBytes(file.size_bytes)}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onSelectBucket(file.bucket_name, file.folder_path)}
                        className="font-mono text-blue-800 hover:underline"
                      >
                        {file.bucket_name}
                        {file.folder_path ? `/${file.folder_path}` : ''}
                      </button>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onPreviewFile(file)}
                    className="p-2 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors shrink-0"
                    title="Pratinjau dokumen"
                    aria-label={`Pratinjau ${file.name}`}
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
