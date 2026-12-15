import { useEffect, useState, type FormEvent } from 'react';
import { Download, Eye, FolderOpen, Search, Trash2 } from 'lucide-react';
import type { BucketItem, FileItem } from '../types/storage';
import { storageApi } from '../services/api';
import { formatBytes, formatDateTime } from '../utils/format';

interface SearchViewProps {
  initialQuery: string;
  buckets: BucketItem[];
  onNavigateToLocation: (bucketName: string, folderPath: string) => void;
  onPreviewFile: (file: FileItem) => void;
  onRequestDeleteFile: (file: FileItem) => void;
  refreshToken: number;
}

const FORMAT_FILTERS = ['ALL', 'PDF', 'DOCX', 'XLSX', 'JPG'] as const;

export function SearchView({
  initialQuery,
  buckets,
  onNavigateToLocation,
  onPreviewFile,
  onRequestDeleteFile,
  refreshToken,
}: SearchViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [bucketFilter, setBucketFilter] = useState('ALL');
  const [formatFilter, setFormatFilter] = useState<string>('ALL');
  const [results, setResults] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await storageApi.searchFiles({
          q: query,
          bucket: bucketFilter,
          format: formatFilter,
        });
        if (!cancelled) {
          setResults(res.files);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal melakukan pencarian.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, bucketFilter, formatFilter, refreshToken]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Pencarian Dokumen Akademik
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Cari dokumen berdasarkan nama file di seluruh bucket dan folder yang tersimpan pada Supabase.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center gap-4"
      >
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik nama dokumen (misal: Silabus, SK, Laporan)..."
            aria-label="Kata kunci nama file"
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={bucketFilter}
            onChange={(e) => setBucketFilter(e.target.value)}
            aria-label="Filter bucket"
            className="px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-700 font-mono"
          >
            <option value="ALL">Semua Bucket</option>
            {buckets.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Filter format file">
            {FORMAT_FILTERS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  formatFilter === fmt
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {fmt === 'ALL' ? 'Semua' : fmt}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* Results Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Hasil Pencarian
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {loading ? 'Memuat...' : `${results.length} dokumen ditemukan`}
          </span>
        </div>

        {errorMsg ? (
          <div className="p-8 text-center text-sm text-red-700">{errorMsg}</div>
        ) : loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-11 bg-slate-100 rounded" />
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <Search className="w-9 h-9 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-900">
              Tidak ada dokumen yang cocok
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Coba ubah kata kunci pencarian atau pilih filter bucket lainnya.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Nama File</th>
                  <th className="py-3 px-4">Lokasi Bucket & Folder</th>
                  <th className="py-3 px-4 whitespace-nowrap">Format</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Ukuran</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Tanggal Upload</th>
                  <th className="py-3 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {results.map((file) => (
                  <tr key={file.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-6">
                      <button
                        type="button"
                        onClick={() => onPreviewFile(file)}
                        className="font-medium text-slate-900 hover:text-blue-800 text-left max-w-xs truncate block"
                      >
                        {file.name}
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onNavigateToLocation(file.bucket_name, file.folder_path)}
                        className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-800 hover:underline text-left"
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {file.bucket_name}
                          {file.folder_path ? ` / ${file.folder_path}` : ' / (root)'}
                        </span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {file.format}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {formatBytes(file.size_bytes)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(file.uploaded_at)}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onPreviewFile(file)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50"
                          title="Preview"
                          aria-label={`Preview ${file.name}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <a
                          href={storageApi.getFileDownloadUrl(file.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          title="Download"
                          aria-label={`Download ${file.name}`}
                        >
                          <Download className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteFile(file)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"
                          title="Hapus"
                          aria-label={`Hapus ${file.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
