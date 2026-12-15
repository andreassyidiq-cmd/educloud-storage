import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface DefaultBucketSeed {
  name: string;
  description: string;
  capacity_bytes: number;
  is_default: boolean;
}

export const DEFAULT_BUCKETS: DefaultBucketSeed[] = [
  {
    name: 'bucket-akademik',
    description: 'Dokumen kurikulum, kalender akademik, silabus, jadwal perkuliahan, dan SK akademik.',
    capacity_bytes: 10 * 1024 * 1024 * 1024,
    is_default: true,
  },
  {
    name: 'bucket-dosen',
    description: 'Berkas pengajaran dosen, RPS, modul penelitian, publikasi ilmiah, dan sertifikasi pendidik.',
    capacity_bytes: 10 * 1024 * 1024 * 1024,
    is_default: true,
  },
  {
    name: 'bucket-materi',
    description: 'Bahan ajar perkuliahan, slide presentasi, lembar praktikum, dan referensi mahasiswa.',
    capacity_bytes: 15 * 1024 * 1024 * 1024,
    is_default: true,
  },
  {
    name: 'bucket-administrasi',
    description: 'Surat menyurat resmi, formulir administrasi mahasiswa, keuangan, dan tata usaha kampus.',
    capacity_bytes: 5 * 1024 * 1024 * 1024,
    is_default: true,
  },
  {
    name: 'bucket-arsip',
    description: 'Arsip dokumen historis institusi, akreditasi program studi, dan laporan tahunan.',
    capacity_bytes: 20 * 1024 * 1024 * 1024,
    is_default: true,
  },
];

let cachedClient: SupabaseClient | null = null;
let cachedKeySignature = '';

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && serviceKey && /^https?:\/\//i.test(url));
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey || !/^https?:\/\//i.test(url)) {
    return null;
  }

  const signature = `${url}::${serviceKey.length}`;
  if (!cachedClient || cachedKeySignature !== signature) {
    cachedClient = createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedKeySignature = signature;
  }

  return cachedClient;
}

export function isMissingSchemaError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message && error.message.includes('Could not find the table'))
  );
}

export async function ensureStorageBucketExists(
  supabase: SupabaseClient,
  bucketName: string
): Promise<void> {
  const { data: existing, error: getErr } = await supabase.storage.getBucket(bucketName);
  if (existing && !getErr) return;

  const { error: createErr } = await supabase.storage.createBucket(bucketName, {
    public: false,
    fileSizeLimit: 26214400, // 25 MB per file
  });

  if (createErr && !createErr.message.toLowerCase().includes('already exists')) {
    throw new Error(`Gagal membuat bucket Storage "${bucketName}": ${createErr.message}`);
  }
}

let storageSyncPromise: Promise<void> | null = null;

export async function syncBucketsWithSupabaseStorage(supabase: SupabaseClient): Promise<void> {
  if (storageSyncPromise) {
    return storageSyncPromise;
  }

  storageSyncPromise = (async () => {
    const { data: dbBuckets, error: dbError } = await supabase
      .from('edu_buckets')
      .select('name');

    if (dbError) {
      throw dbError;
    }

    let bucketsToSync = dbBuckets ?? [];

    // Seed 5 default buckets automatically only if database is completely fresh
    if (bucketsToSync.length === 0) {
      const { data: deleteLogs } = await supabase
        .from('edu_activity_logs')
        .select('id')
        .eq('action', 'DELETE_BUCKET')
        .limit(1);

      if (!deleteLogs || deleteLogs.length === 0) {
        const { error: seedError } = await supabase
          .from('edu_buckets')
          .upsert(DEFAULT_BUCKETS, { onConflict: 'name', ignoreDuplicates: true });

        if (!seedError) {
          bucketsToSync = DEFAULT_BUCKETS.map((b) => ({ name: b.name }));
        }
      }
    }

    const { data: storageBuckets, error: listErr } = await supabase.storage.listBuckets();
    if (listErr) {
      throw new Error(`Gagal membaca Supabase Storage buckets: ${listErr.message}`);
    }

    const existingNames = new Set((storageBuckets ?? []).map((b) => b.name));
    for (const bucket of bucketsToSync) {
      if (!existingNames.has(bucket.name)) {
        await ensureStorageBucketExists(supabase, bucket.name);
      }
    }
  })().finally(() => {
    storageSyncPromise = null;
  });

  return storageSyncPromise;
}

export async function listAllStorageObjectsRecursive(
  supabase: SupabaseClient,
  bucketName: string,
  prefix = ''
): Promise<string[]> {
  const allPaths: string[] = [];
  let offset = 0;
  const pageSize = 100;

  while (true) {
    const { data, error } = await supabase.storage
      .from(bucketName)
      .list(prefix, { limit: pageSize, offset });

    if (error) {
      throw new Error(`Gagal membaca isi bucket "${bucketName}": ${error.message}`);
    }

    if (!data || data.length === 0) {
      break;
    }

    for (const item of data) {
      const itemPath = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) {
        // Folder virtual di Supabase Storage
        const nested = await listAllStorageObjectsRecursive(supabase, bucketName, itemPath);
        allPaths.push(...nested);
      } else {
        allPaths.push(itemPath);
      }
    }

    if (data.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  return allPaths;
}

export async function removeStorageObjectsInBatches(
  supabase: SupabaseClient,
  bucketName: string,
  paths: string[]
): Promise<void> {
  if (paths.length === 0) return;

  const batchSize = 100;
  for (let i = 0; i < paths.length; i += batchSize) {
    const chunk = paths.slice(i, i + batchSize);
    const { error } = await supabase.storage.from(bucketName).remove(chunk);
    if (error) {
      throw new Error(`Gagal menghapus objek di Storage: ${error.message}`);
    }
  }
}

export async function logActivity(
  supabase: SupabaseClient,
  entry: {
    action: string;
    target_name: string;
    bucket_name: string;
    folder_path?: string;
    details?: string;
  }
): Promise<void> {
  await supabase.from('edu_activity_logs').insert({
    action: entry.action,
    target_name: entry.target_name,
    bucket_name: entry.bucket_name,
    folder_path: entry.folder_path ?? '',
    details: entry.details ?? '',
  });
}
