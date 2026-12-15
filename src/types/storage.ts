export type FileFormat = 'PDF' | 'DOCX' | 'XLSX' | 'JPG';

export interface BucketItem {
  id: string;
  name: string;
  description: string;
  capacity_bytes: number;
  used_bytes: number;
  file_count: number;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface FolderItem {
  id: string;
  bucket_name: string;
  name: string;
  folder_path: string;
  parent_path: string;
  item_count: number;
  created_at: string;
}

export interface FileItem {
  id: string;
  bucket_name: string;
  folder_path: string;
  storage_path: string;
  name: string;
  format: FileFormat;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  target_name: string;
  bucket_name: string;
  folder_path: string;
  details: string;
  created_at: string;
}

export interface DashboardData {
  bucketCount: number;
  fileCount: number;
  totalUsedBytes: number;
  totalCapacityBytes: number;
  buckets: BucketItem[];
  recentActivities: ActivityLog[];
  recentFiles: FileItem[];
}

export interface BucketContentsData {
  bucket: BucketItem;
  currentFolder: string;
  folders: FolderItem[];
  files: FileItem[];
}

export interface HealthStatus {
  configured: boolean;
  schemaReady: boolean;
  error?: string;
  message?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error';
  title: string;
  description?: string;
}
