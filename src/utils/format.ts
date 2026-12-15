export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, index);
  const decimals = index === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[index]}`;
}

export function formatDateTime(isoString: string): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(isoString: string): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatActivityLabel(action: string): string {
  const labels: Record<string, string> = {
    UPLOAD_FILE: 'Unggah File',
    DELETE_FILE: 'Hapus File',
    DOWNLOAD_FILE: 'Unduh File',
    CREATE_FOLDER: 'Buat Folder',
    DELETE_FOLDER: 'Hapus Folder',
    CREATE_BUCKET: 'Buat Bucket',
    DELETE_BUCKET: 'Hapus Bucket',
    RESTORE_DEFAULTS: 'Sinkronisasi Bucket',
  };
  return labels[action] ?? action;
}

export function computeUsagePercentage(usedBytes: number, capacityBytes: number): number {
  if (!capacityBytes || capacityBytes <= 0) return 0;
  const pct = (usedBytes / capacityBytes) * 100;
  return Math.min(100, Math.max(0, Number(pct.toFixed(1))));
}
