import type {
  BucketContentsData,
  BucketItem,
  DashboardData,
  FileItem,
  FolderItem,
  HealthStatus,
} from '../types/storage';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = 'API_ERROR', status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      payload?.message || 'Terjadi kesalahan pada server.',
      payload?.error || 'API_ERROR',
      response.status
    );
  }

  return payload as T;
}

export const storageApi = {
  checkHealth(): Promise<HealthStatus> {
    return requestJson<HealthStatus>('/api/health');
  },

  checkSession(): Promise<{ authenticated: boolean }> {
    return requestJson('/api/auth/session');
  },

  login(password: string): Promise<{ ok: boolean }> {
    return requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestJson('/api/auth/logout', {
      method: 'POST',
    });
  },

  getDashboard(): Promise<DashboardData> {
    return requestJson<DashboardData>('/api/dashboard');
  },

  getBuckets(): Promise<{ buckets: BucketItem[] }> {
    return requestJson<{ buckets: BucketItem[] }>('/api/buckets');
  },

  createBucket(input: {
    name: string;
    description: string;
    capacityGb: number;
  }): Promise<{ bucket: BucketItem }> {
    return requestJson<{ bucket: BucketItem }>('/api/buckets', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

    updateBucket(
    name: string,
    input: {
      description: string;
      capacityGb: number;
    }
  ): Promise<{ bucket: BucketItem }> {
    return requestJson<{ bucket: BucketItem }>(
      `/api/buckets/${encodeURIComponent(name)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  restoreDefaultBuckets(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/buckets/restore-defaults', {
      method: 'POST',
    });
  },

  deleteBucket(name: string): Promise<{ ok: boolean; deletedBucket: string; removedObjectsCount: number }> {
    return requestJson(`/api/buckets/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    });
  },

  getBucketContents(bucketName: string, folderPath: string): Promise<BucketContentsData> {
    const params = new URLSearchParams();
    if (folderPath) params.set('folder', folderPath);
    return requestJson<BucketContentsData>(
      `/api/buckets/${encodeURIComponent(bucketName)}/contents?${params.toString()}`
    );
  },

  createFolder(input: {
    bucketName: string;
    folderName: string;
    parentPath: string;
  }): Promise<{ folder: FolderItem }> {
    return requestJson<{ folder: FolderItem }>('/api/folders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteFolder(input: { bucketName: string; folderPath: string }): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/folders', {
      method: 'DELETE',
      body: JSON.stringify(input),
    });
  },

    renameFolder(input: {
    bucketName: string;
    folderPath: string;
    newName: string;
  }): Promise<{ ok: boolean }> {
    return requestJson('/api/folders/rename', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  uploadFiles(input: {
    bucketName: string;
    folderPath: string;
    files: File[];
  }): Promise<{ files: FileItem[] }> {
    const formData = new FormData();
    formData.append('bucketName', input.bucketName);
    formData.append('folderPath', input.folderPath);
    for (const file of input.files) {
      formData.append('files', file);
    }

    return requestJson<{ files: FileItem[] }>('/api/files/upload', {
      method: 'POST',
      body: formData,
    });
  },

  searchFiles(params: {
    q: string;
    bucket?: string;
    format?: string;
  }): Promise<{ files: FileItem[] }> {
    const qs = new URLSearchParams();
    if (params.q.trim()) qs.set('q', params.q.trim());
    if (params.bucket && params.bucket !== 'ALL') qs.set('bucket', params.bucket);
    if (params.format && params.format !== 'ALL') qs.set('format', params.format);
    return requestJson<{ files: FileItem[] }>(`/api/files/search?${qs.toString()}`);
  },

  deleteFile(fileId: string): Promise<{ ok: boolean; deletedId: string }> {
    return requestJson(`/api/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
    });
  },

    renameFile(
    fileId: string,
    newName: string
  ): Promise<{ ok: boolean }> {
    return requestJson(`/api/files/${encodeURIComponent(fileId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: newName }),
    });
  },

  getFilePreviewUrl(fileId: string): string {
    return `/api/files/${encodeURIComponent(fileId)}/content?inline=true`;
  },

  getFileDownloadUrl(fileId: string): string {
    return `/api/files/${encodeURIComponent(fileId)}/content?download=true`;
  },
};
