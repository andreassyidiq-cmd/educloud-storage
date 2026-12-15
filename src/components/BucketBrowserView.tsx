import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowUpLeft,
  Download,
  Eye,
  Pencil,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { BucketContentsData, BucketItem, FileItem, FolderItem } from '../types/storage';
import { storageApi } from '../services/api';
import { computeUsagePercentage, formatBytes, formatDateTime } from '../utils/format';

interface BucketBrowserViewProps {
  contents: BucketContentsData | null;
  loading: boolean;
  uploading: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onRequestRenameFile: (file: FileItem) => void;
  onRequestRenameFolder: (folder: FolderItem) => void;
  onRequestEditBucket: (bucket: BucketItem) => void;
  onNavigateFolder: (folderPath: string) => void;
  onOpenCreateFolder: () => void;
  onUploadFiles: (files: File[]) => void;
  onPreviewFile: (file: FileItem) => void;
  onRequestDeleteFile: (file: FileItem) => void;
  onRequestDeleteFolder: (folder: FolderItem) => void;
  onRequestDeleteBucket: (bucket: BucketItem) => void;
}

function renderFileIcon(format: FileItem['format']) {
  if (format === 'JPG') {
    return <ImageIcon className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />;
  }
  if (format === 'XLSX') {
    return <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />;
  }
  return <FileText className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />;
}

export function BucketBrowserView({
  contents,
  loading,
  uploading,
  fileInputRef,
  onNavigateFolder,
  onOpenCreateFolder,
  onUploadFiles,
  onPreviewFile,
  onRequestDeleteFile,
  onRequestDeleteFolder,
  onRequestDeleteBucket,
  onRequestRenameFile,
  onRequestRenameFolder,
  onRequestEditBucket,
}: BucketBrowserViewProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length > 0) {
      onUploadFiles(dropped);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    if (selected.length > 0) {
      onUploadFiles(selected);
    }
    e.target.value = '';
  };

  if (loading && !contents) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 animate-pulse">
          <div className="h-6 w-56 bg-slate-200 rounded" />
          <div className="mt-2 h-4 w-96 bg-slate-100 rounded" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 animate-pulse space-y-3">
          {[0, 1, 2, 3, 4].map((n) => (
            <div key={n} className="h-11 bg-slate-100 rounded" />
          ))}
        </div>
      </div>
    );
  }

  if (!contents) return null;

  const { bucket, currentFolder, folders, files } = contents;
  const usagePct = computeUsagePercentage(bucket.used_bytes, bucket.capacity_bytes);
  const folderSegments = currentFolder ? currentFolder.split('/').filter(Boolean) : [];
  const parentFolder =
    folderSegments.length > 1 ? folderSegments.slice(0, -1).join('/') : '';

  return (
    <div className="space-y-6">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.xlsx,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/jpeg"
        onChange={handleFileInputChange}
        className="sr-only"
      />

      {/* Bucket Header Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-slate-900">
                {bucket.name}
              </h1>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {bucket.file_count} file · {formatBytes(bucket.used_bytes)} / {formatBytes(bucket.capacity_bytes)} ({usagePct}%)
              </span>
            </div>
            <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
              {bucket.description}
            </p>
            <div className="mt-3 w-full max-w-md h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-700 rounded-full transition-all"
                style={{ width: `${Math.max(usagePct, bucket.used_bytes > 0 ? 2 : 0)}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenCreateFolder}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4 text-slate-600" />
              <span>Buat Folder</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{uploading ? 'Mengunggah...' : 'Upload File'}</span>
            </button>

            <button
              type="button"
              onClick={() => onRequestEditBucket(bucket)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Pencil className="w-4 h-4" />
              <span>Edit Bucket</span>
            </button>

            <button
              type="button"
              onClick={() => onRequestDeleteBucket(bucket)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus Bucket</span>
            </button>
          </div>
        </div>
      </section>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-5 transition-colors ${
          isDragging
            ? 'border-blue-700 bg-blue-50/70'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 text-center sm:text-left">
            <span className="flex items-center justify-center w-10 h-10 rounded-lg bg-slate-100 text-slate-700 shrink-0">
              <UploadCloud className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-slate-900">
                {uploading
                  ? 'Sedang mengunggah file ke Supabase Storage...'
                  : 'Seret & lepas file ke sini untuk mengunggah langsung'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Format didukung: <span className="font-mono">PDF</span>, <span className="font-mono">DOCX</span>, <span className="font-mono">XLSX</span>, <span className="font-mono">JPG</span> · Maks. 25 MB per file · Lokasi:{' '}
                <span className="font-mono text-slate-700">
                  /{bucket.name}{currentFolder ? `/${currentFolder}` : ''}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 whitespace-nowrap shrink-0"
          >
            Pilih File
          </button>
        </div>
      </div>

      {/* Folder & File Explorer Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Path Navigation Strip */}
        <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0 overflow-x-auto">
            <span className="text-slate-500 shrink-0">Lokasi:</span>
            <button
              type="button"
              onClick={() => onNavigateFolder('')}
              className={`font-mono whitespace-nowrap ${
                currentFolder === '' ? 'font-semibold text-slate-900' : 'text-blue-800 hover:underline'
              }`}
            >
              /{bucket.name}
            </button>
            {folderSegments.map((seg, idx) => {
              const pathUpTo = folderSegments.slice(0, idx + 1).join('/');
              const isLast = idx === folderSegments.length - 1;
              return (
                <span key={pathUpTo} className="flex items-center gap-1.5 shrink-0">
                  <span className="text-slate-400">/</span>
                  <button
                    type="button"
                    onClick={() => onNavigateFolder(pathUpTo)}
                    className={`font-mono whitespace-nowrap ${
                      isLast ? 'font-semibold text-slate-900' : 'text-blue-800 hover:underline'
                    }`}
                  >
                    {seg}
                  </button>
                </span>
              );
            })}
          </div>

          {currentFolder !== '' && (
            <button
              type="button"
              onClick={() => onNavigateFolder(parentFolder)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
            >
              <ArrowUpLeft className="w-3.5 h-3.5" />
              <span>Folder Induk</span>
            </button>
          )}
        </div>

        {/* Empty State */}
        {folders.length === 0 && files.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Folder className="w-10 h-10 text-slate-300 mx-auto" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-slate-900">
              Folder ini masih kosong
            </h2>
            <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
              Buat subfolder untuk merapikan dokumen akademik atau unggah file PDF, DOCX, XLSX, atau JPG ke lokasi ini.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenCreateFolder}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
              >
                Buat Folder
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
              >
                Upload File
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Nama</th>
                  <th className="py-3 px-4 whitespace-nowrap">Format</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Ukuran</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Tanggal Upload / Dibuat</th>
                  <th className="py-3 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {/* Folders First */}
                {folders.map((folder) => (
                  <tr key={folder.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-6">
                      <button
                        type="button"
                        onClick={() => onNavigateFolder(folder.folder_path)}
                        className="inline-flex items-center gap-2.5 text-left font-medium text-slate-900 hover:text-blue-800"
                      >
                        <Folder className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                        <span>{folder.name}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      Folder
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {folder.item_count} file
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(folder.created_at)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onRequestRenameFolder(folder)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors"
                          title={`Ubah nama folder ${folder.name}`}
                          aria-label={`Ubah nama folder ${folder.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigateFolder(folder.folder_path)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          Buka
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteFolder(folder)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title={`Hapus folder ${folder.name}`}
                          aria-label={`Hapus folder ${folder.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {/* Files */}
                {files.map((file) => (
                  <tr key={file.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-6">
                      <button
                        type="button"
                        onClick={() => onPreviewFile(file)}
                        className="inline-flex items-center gap-2.5 text-left font-medium text-slate-900 hover:text-blue-800 max-w-md"
                      >
                        {renderFileIcon(file.format)}
                        <span className="truncate">{file.name}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                      {file.format}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {formatBytes(file.size_bytes)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(file.uploaded_at)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onRequestRenameFile(file)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors"
                          title="Ubah nama file"
                          aria-label={`Ubah nama ${file.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewFile(file)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors"
                          title="Preview file"
                          aria-label={`Preview ${file.name}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <a
                          href={storageApi.getFileDownloadUrl(file.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                          title="Download file"
                          aria-label={`Download ${file.name}`}
                        >
                          <Download className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteFile(file)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Hapus file"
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
