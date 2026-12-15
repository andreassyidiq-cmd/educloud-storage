import { useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, Download, FileText, X } from 'lucide-react';
import type { BucketItem, FileItem, FolderItem } from '../types/storage';
import { storageApi } from '../services/api';
import { formatBytes, formatDateTime } from '../utils/format';

function ModalBackdrop({
  title,
  onClose,
  maxWidth = 'max-w-lg',
  children,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidth} bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900 truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function CreateBucketModal({
  submitting,
  onClose,
  onSubmit,
}: {
  submitting: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; description: string; capacityGb: number }) => void;
}) {
  const [name, setName] = useState('bucket-');
  const [description, setDescription] = useState('');
  const [capacityGb, setCapacityGb] = useState(5);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ name: name.trim().toLowerCase(), description: description.trim(), capacityGb });
  };

  return (
    <ModalBackdrop title="Buat Bucket Baru" onClose={onClose}>
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div>
          <label htmlFor="bucket-name" className="block text-sm font-medium text-slate-800">
            Nama Bucket
          </label>
          <input
            id="bucket-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
            placeholder="bucket-penelitian"
            className="mt-1.5 w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
          <p className="mt-1 text-xs text-slate-500">
            Gunakan huruf kecil, angka, dan tanda hubung (-) saja (3–63 karakter).
          </p>
        </div>

        <div>
          <label htmlFor="bucket-desc" className="block text-sm font-medium text-slate-800">
            Deskripsi
          </label>
          <textarea
            id="bucket-desc"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Deskripsi dokumen yang disimpan di dalam bucket ini..."
            className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div>
          <label htmlFor="bucket-cap" className="block text-sm font-medium text-slate-800">
            Kapasitas Penyimpanan (GB)
          </label>
          <input
            id="bucket-cap"
            type="number"
            min={1}
            max={1000}
            required
            value={capacityGb}
            onChange={(e) => setCapacityGb(Number(e.target.value))}
            className="mt-1.5 w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium"
          >
            {submitting ? 'Membuat...' : 'Simpan Bucket'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
}


export function EditBucketModal({
  bucket,
  submitting,
  onClose,
  onSubmit,
}: {
  bucket: BucketItem;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (data: { description: string; capacityGb: number }) => void;
}) {
  const [description, setDescription] = useState(bucket.description);
  const [capacityGb, setCapacityGb] = useState(
    Math.round(bucket.capacity_bytes / (1024 ** 3))
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ description: description.trim(), capacityGb });
  };

  return (
    <ModalBackdrop title="Edit Informasi Bucket" onClose={onClose}>
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-800">
            Nama Bucket
          </label>
          <input
            type="text"
            value={bucket.name}
            disabled
            className="mt-1.5 w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-slate-100 text-slate-500"
          />
        </div>

        <div>
          <label htmlFor="edit-bucket-desc" className="block text-sm font-medium text-slate-800">
            Deskripsi
          </label>
          <textarea
            id="edit-bucket-desc"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div>
          <label htmlFor="edit-bucket-cap" className="block text-sm font-medium text-slate-800">
            Kapasitas Penyimpanan (GB)
          </label>
          <input
            id="edit-bucket-cap"
            type="number"
            min={1}
            max={1000}
            required
            value={capacityGb}
            onChange={(e) => setCapacityGb(Number(e.target.value))}
            className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !description.trim() || capacityGb < 1}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
}

export function CreateFolderModal({
  bucketName,
  parentPath,
  submitting,
  onClose,
  onSubmit,
}: {
  bucketName: string;
  parentPath: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (folderName: string) => void;
}) {
  const [folderName, setFolderName] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;
    onSubmit(folderName.trim());
  };

  return (
    <ModalBackdrop title="Buat Folder Baru" onClose={onClose}>
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 font-mono">
          Lokasi tujuan: /{bucketName}
          {parentPath ? `/${parentPath}` : ''}
        </div>

        <div>
          <label htmlFor="folder-name" className="block text-sm font-medium text-slate-800">
            Nama Folder
          </label>
          <input
            id="folder-name"
            type="text"
            required
            autoFocus
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="Semester-Ganjil-2026"
            className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
          <p className="mt-1 text-xs text-slate-500">
            Tidak boleh mengandung karakter <code className="font-mono">/ \ : * ? &quot; &lt; &gt; |</code>
          </p>
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !folderName.trim()}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium"
          >
            {submitting ? 'Membuat...' : 'Buat Folder'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
}


export function RenameFolderModal({
  folder,
  submitting,
  onClose,
  onSubmit,
}: {
  folder: FolderItem;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (newName: string) => void;
}) {
  const [newName, setNewName] = useState(folder.name);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || newName.trim() === folder.name) return;
    onSubmit(newName.trim());
  };

  return (
    <ModalBackdrop title="Ubah Nama Folder" onClose={onClose}>
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div>
          <label htmlFor="rename-folder" className="block text-sm font-medium text-slate-800">
            Nama Folder Baru
          </label>
          <input
            id="rename-folder"
            type="text"
            required
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
          <p className="mt-1 text-xs text-slate-500">
            Folder beserta subfolder dan file di dalamnya akan ikut dipindahkan.
          </p>
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !newName.trim() || newName.trim() === folder.name}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium"
          >
            {submitting ? 'Menyimpan...' : 'Ubah Nama'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
}


export function RenameFileModal({
  file,
  submitting,
  onClose,
  onSubmit,
}: {
  file: FileItem;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (newName: string) => void;
}) {
  const [newName, setNewName] = useState(file.name);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || newName.trim() === file.name) return;
    onSubmit(newName.trim());
  };

  return (
    <ModalBackdrop title="Ubah Nama File" onClose={onClose}>
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div>
          <label htmlFor="rename-file" className="block text-sm font-medium text-slate-800">
            Nama File Baru
          </label>
          <input
            id="rename-file"
            type="text"
            required
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
          <p className="mt-1 text-xs text-slate-500">
            Pertahankan ekstensi file, misalnya .pdf, .docx, .xlsx, atau .jpg.
          </p>
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !newName.trim() || newName.trim() === file.name}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium"
          >
            {submitting ? 'Menyimpan...' : 'Ubah Nama'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
}


export function DeleteBucketModal({
  bucket,
  submitting,
  onClose,
  onConfirm,
}: {
  bucket: BucketItem;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [confirmInput, setConfirmInput] = useState('');
  const isMatched = confirmInput.trim() === bucket.name;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isMatched || submitting) return;
    onConfirm();
  };

  return (
    <ModalBackdrop title="Konfirmasi Penghapusan Bucket" onClose={onClose}>
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div className="flex items-start gap-3 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-sm">Tindakan Permanen Administrator</p>
            <p className="mt-1">
              Menghapus bucket <span className="font-mono font-semibold">{bucket.name}</span> akan mengosongkan dan menghapus seluruh folder serta{' '}
              <span className="font-mono font-semibold">{bucket.file_count}</span> file di dalamnya ({formatBytes(bucket.used_bytes)}) secara permanen dari Supabase Storage dan PostgreSQL.
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="confirm-bucket-name" className="block text-sm font-medium text-slate-800">
            Ketik <span className="font-mono font-semibold text-red-700">{bucket.name}</span> untuk melanjutkan:
          </label>
          <input
            id="confirm-bucket-name"
            type="text"
            autoFocus
            value={confirmInput}
            onChange={(e) => setConfirmInput(e.target.value)}
            placeholder={bucket.name}
            className="mt-1.5 w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!isMatched || submitting}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-medium"
          >
            {submitting ? 'Menghapus Bucket...' : 'Hapus Permanen'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
}

export function ConfirmDeleteModal({
  title,
  message,
  confirmLabel,
  submitting,
  onClose,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalBackdrop title={title} onClose={onClose} maxWidth="max-w-md">
      <div className="p-6 space-y-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm text-slate-700 leading-relaxed">{message}</p>
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-medium"
          >
            {submitting ? 'Menghapus...' : confirmLabel}
          </button>
        </div>
      </div>
    </ModalBackdrop>
  );
}

export function FilePreviewModal({
  file,
  onClose,
}: {
  file: FileItem;
  onClose: () => void;
}) {
  const previewUrl = storageApi.getFilePreviewUrl(file.id);
  const downloadUrl = storageApi.getFileDownloadUrl(file.id);
  const [imageError, setImageError] = useState(false);

  return (
    <ModalBackdrop title={file.name} onClose={onClose} maxWidth="max-w-4xl">
      <div className="flex flex-col max-h-[82vh]">
        {/* Metadata Strip */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="font-semibold text-slate-900">{file.format}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatBytes(file.size_bytes)}</span>
            <span aria-hidden="true">·</span>
            <span>
              /{file.bucket_name}
              {file.folder_path ? `/${file.folder_path}` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatDateTime(file.uploaded_at)}</span>
          </div>

          <a
            href={downloadUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </a>
        </div>

        {/* Preview Body */}
        <div className="p-6 overflow-auto bg-slate-100/70 flex-1 min-h-[380px] flex items-center justify-center">
          {file.format === 'JPG' && !imageError && (
            <img
              src={previewUrl}
              alt={file.name}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="max-h-[64vh] w-auto rounded-lg border border-slate-200 bg-white object-contain"
            />
          )}

          {file.format === 'PDF' && (
            <iframe
              src={previewUrl}
              title={`Pratinjau ${file.name}`}
              className="w-full h-[64vh] rounded-lg border border-slate-200 bg-white"
            />
          )}

          {(file.format === 'DOCX' || file.format === 'XLSX' || imageError) && (
            <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md w-full text-center">
              <FileText className="w-10 h-10 text-blue-700 mx-auto" aria-hidden="true" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 break-words">
                {file.name}
              </h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                {imageError
                  ? 'Pratinjau gambar gagal dimuat. Silakan unduh file untuk membukanya secara lokal.'
                  : `Pratinjau langsung di browser tersedia untuk PDF dan JPG. Untuk dokumen ${file.format}, silakan unduh file untuk melihat isi lengkapnya.`}
              </p>
              <a
                href={downloadUrl}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
              >
                <Download className="w-4 h-4" />
                <span>Download {file.format}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </ModalBackdrop>
  );
}
