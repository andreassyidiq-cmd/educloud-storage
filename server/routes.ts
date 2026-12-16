import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import {
  DEFAULT_BUCKETS,
  ensureStorageBucketExists,
  getSupabaseAdmin,
  isMissingSchemaError,
  isSupabaseConfigured,
  listAllStorageObjectsRecursive,
  logActivity,
  removeStorageObjectsInBatches,
  syncBucketsWithSupabaseStorage,
} from './supabase.js';
import {
  escapeContentDispositionFilename,
  escapeSqlLike,
  isValidBucketName,
  normalizeFolderPath,
  sanitizeFolderName,
  validateUploadedFile,
} from './validators.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max per file
    files: 10,
  },
});


const SESSION_COOKIE = 'educloud_admin_session';
const SESSION_DURATION = 8 * 60 * 60 * 1000;

function getAdminSession(req: Request): boolean {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) return false;

  const cookies = req.headers.cookie || '';
  const match = cookies.match(
    new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`)
  );

  if (!match) return false;

  try {
    const token = decodeURIComponent(match[1]);
    const [payload, signature] = token.split('.');
    if (!payload || !signature) return false;

    const expected = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('base64url');

    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);

    if (
      actualBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
    ) return false;

    const session = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );

    return (
      session.admin === true &&
      typeof session.exp === 'number' &&
      session.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function requireSupabase(req: Request, res: Response, next: NextFunction): void {
  if (!isSupabaseConfigured()) {
    res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message:
        'Variabel lingkungan Supabase belum dikonfigurasi pada server.',
    });
    return;
  }

  if (!getAdminSession(req)) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Silakan login sebagai administrator terlebih dahulu.',
    });
    return;
  }

  next();
}

function handleSupabaseError(res: Response, error: unknown, fallbackMessage: string): void {
  const errObj = error as { code?: string; message?: string } | null;
  if (isMissingSchemaError(errObj)) {
    res.status(503).json({
      error: 'SCHEMA_NOT_INITIALIZED',
      message:
        'Skema tabel database belum tersedia di Supabase PostgreSQL. Silakan jalankan supabase/schema.sql melalui Supabase SQL Editor.',
    });
    return;
  }

  console.error('[EduCloud API Error]', errObj?.message || error);
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: errObj?.message || fallbackMessage,
  });
}


router.post('/auth/login', (req: Request, res: Response) => {
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!password || !secret || secret.length < 32) {
    res.status(503).json({
      error: 'AUTH_NOT_CONFIGURED',
      message: 'Konfigurasi administrator belum tersedia.',
    });
    return;
  }

  const suppliedPassword =
    typeof req.body?.password === 'string' ? req.body.password : '';

  const expectedHash = crypto.createHash('sha256').update(password).digest();
  const suppliedHash = crypto.createHash('sha256').update(suppliedPassword).digest();

  if (!crypto.timingSafeEqual(expectedHash, suppliedHash)) {
    res.status(401).json({
      error: 'INVALID_CREDENTIALS',
      message: 'Password administrator tidak sesuai.',
    });
    return;
  }

  const payload = Buffer.from(
    JSON.stringify({
      admin: true,
      exp: Date.now() + SESSION_DURATION,
    })
  ).toString('base64url');

  const signature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  res.cookie(SESSION_COOKIE, `${payload}.${signature}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api',
    maxAge: SESSION_DURATION,
  });

  res.json({ ok: true });
});

router.post('/auth/logout', (_req: Request, res: Response) => {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api',
  });

  res.json({ ok: true });
});

router.get('/auth/session', (req: Request, res: Response) => {
  res.json({ authenticated: getAdminSession(req) });
});


// Health check & status koneksi Supabase (tanpa membocorkan kredensial)
router.get('/health', async (_req: Request, res: Response) => {
  if (!isSupabaseConfigured()) {
    res.json({
      configured: false,
      schemaReady: false,
      error: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.json({
      configured: false,
      schemaReady: false,
      error: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  try {
    const { error } = await supabase.from('edu_buckets').select('name').limit(1);
    if (error) {
      if (isMissingSchemaError(error)) {
        res.json({
          configured: true,
          schemaReady: false,
          error: 'SCHEMA_NOT_INITIALIZED',
        });
        return;
      }
      throw error;
    }

        res.json({
      configured: true,
      schemaReady: true,
    });
  } catch (error) {
    console.error('[Health Check Error]', error);
    res.status(500).json({
      configured: true,
      schemaReady: false,
      error: 'CONNECTION_ERROR',
      message: 'Gagal terhubung ke layanan Supabase.',
    });
  }
});

// Dashboard ringkasan
router.get('/dashboard', requireSupabase, async (_req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    await syncBucketsWithSupabaseStorage(supabase);

    const [bucketsRes, filesRes, activitiesRes, recentFilesRes] = await Promise.all([
      supabase.from('edu_buckets').select('*').order('is_default', { ascending: false }).order('name'),
      supabase.from('edu_files').select('bucket_name, size_bytes'),
      supabase.from('edu_activity_logs').select('*').order('created_at', { ascending: false }).limit(15),
      supabase.from('edu_files').select('*').order('uploaded_at', { ascending: false }).limit(8),
    ]);

    if (bucketsRes.error) throw bucketsRes.error;
    if (filesRes.error) throw filesRes.error;
    if (activitiesRes.error) throw activitiesRes.error;
    if (recentFilesRes.error) throw recentFilesRes.error;

    const bucketStatsMap = new Map<string, { fileCount: number; usedBytes: number }>();
    let totalFiles = 0;
    let totalUsedBytes = 0;

    for (const file of filesRes.data ?? []) {
      const size = Number(file.size_bytes) || 0;
      totalFiles += 1;
      totalUsedBytes += size;
      const prev = bucketStatsMap.get(file.bucket_name) ?? { fileCount: 0, usedBytes: 0 };
      prev.fileCount += 1;
      prev.usedBytes += size;
      bucketStatsMap.set(file.bucket_name, prev);
    }

    let totalCapacityBytes = 0;
    const buckets = (bucketsRes.data ?? []).map((b) => {
      const stats = bucketStatsMap.get(b.name) ?? { fileCount: 0, usedBytes: 0 };
      const cap = Number(b.capacity_bytes) || 0;
      totalCapacityBytes += cap;
      return {
        ...b,
        capacity_bytes: cap,
        file_count: stats.fileCount,
        used_bytes: stats.usedBytes,
      };
    });

    res.json({
      bucketCount: buckets.length,
      fileCount: totalFiles,
      totalUsedBytes,
      totalCapacityBytes,
      buckets,
      recentActivities: activitiesRes.data ?? [],
      recentFiles: (recentFilesRes.data ?? []).map((f) => ({
        ...f,
        size_bytes: Number(f.size_bytes) || 0,
      })),
    });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal memuat data dashboard.');
  }
});

// Daftar semua bucket beserta statistik file
router.get('/buckets', requireSupabase, async (_req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    await syncBucketsWithSupabaseStorage(supabase);

    const [bucketsRes, filesRes] = await Promise.all([
      supabase.from('edu_buckets').select('*').order('is_default', { ascending: false }).order('name'),
      supabase.from('edu_files').select('bucket_name, size_bytes'),
    ]);

    if (bucketsRes.error) throw bucketsRes.error;
    if (filesRes.error) throw filesRes.error;

    const statsMap = new Map<string, { fileCount: number; usedBytes: number }>();
    for (const file of filesRes.data ?? []) {
      const prev = statsMap.get(file.bucket_name) ?? { fileCount: 0, usedBytes: 0 };
      prev.fileCount += 1;
      prev.usedBytes += Number(file.size_bytes) || 0;
      statsMap.set(file.bucket_name, prev);
    }

    const buckets = (bucketsRes.data ?? []).map((b) => {
      const stats = statsMap.get(b.name) ?? { fileCount: 0, usedBytes: 0 };
      return {
        ...b,
        capacity_bytes: Number(b.capacity_bytes) || 0,
        file_count: stats.fileCount,
        used_bytes: stats.usedBytes,
      };
    });

    res.json({ buckets });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal memuat daftar bucket.');
  }
});

// Buat bucket baru
router.post('/buckets', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().toLowerCase() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const capacityGb = Number(req.body?.capacityGb);

    if (!isValidBucketName(rawName)) {
      res.status(400).json({
        error: 'INVALID_BUCKET_NAME',
        message:
          'Nama bucket harus 3–63 karakter huruf kecil, angka, atau tanda hubung (-), dan tidak diawali/diakhiri tanda hubung.',
      });
      return;
    }

    if (!Number.isFinite(capacityGb) || capacityGb < 1 || capacityGb > 1000) {
      res.status(400).json({
        error: 'INVALID_CAPACITY',
        message: 'Kapasitas bucket harus antara 1 GB hingga 1000 GB.',
      });
      return;
    }

    const capacityBytes = Math.round(capacityGb * 1024 * 1024 * 1024);

    const { data: existing } = await supabase
      .from('edu_buckets')
      .select('name')
      .eq('name', rawName)
      .maybeSingle();

    if (existing) {
      res.status(409).json({
        error: 'BUCKET_EXISTS',
        message: `Bucket "${rawName}" sudah tersedia.`,
      });
      return;
    }

    await ensureStorageBucketExists(supabase, rawName);

    const { data: created, error: insertErr } = await supabase
      .from('edu_buckets')
      .insert({
        name: rawName,
        description: description || 'Bucket penyimpanan dokumen akademik.',
        capacity_bytes: capacityBytes,
        is_default: false,
      })
      .select('*')
      .single();

    if (insertErr) throw insertErr;

    await logActivity(supabase, {
      action: 'CREATE_BUCKET',
      target_name: rawName,
      bucket_name: rawName,
      details: `Membuat bucket baru dengan kapasitas ${capacityGb} GB`,
    });

    res.status(201).json({
      bucket: {
        ...created,
        capacity_bytes: Number(created.capacity_bytes) || capacityBytes,
        file_count: 0,
        used_bytes: 0,
      },
    });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal membuat bucket baru.');
  }
});


// Update deskripsi dan kapasitas bucket
router.patch('/buckets/:name', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;

  try {
    const bucketName = typeof req.params.name === 'string'
      ? req.params.name.trim()
      : '';

    const description = typeof req.body?.description === 'string'
      ? req.body.description.trim()
      : '';

    const capacityGb = Number(req.body?.capacityGb);

    if (!isValidBucketName(bucketName)) {
      res.status(400).json({
        error: 'INVALID_BUCKET_NAME',
        message: 'Nama bucket tidak valid.',
      });
      return;
    }

    if (!Number.isFinite(capacityGb) || capacityGb < 1 || capacityGb > 1000) {
      res.status(400).json({
        error: 'INVALID_CAPACITY',
        message: 'Kapasitas bucket harus antara 1 GB hingga 1000 GB.',
      });
      return;
    }

    const { data: existing, error: findErr } = await supabase
      .from('edu_buckets')
      .select('*')
      .eq('name', bucketName)
      .maybeSingle();

    if (findErr) throw findErr;

    if (!existing) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Bucket tidak ditemukan.',
      });
      return;
    }

    const capacityBytes = Math.round(
      capacityGb * 1024 * 1024 * 1024
    );

    const { data: updated, error: updateErr } = await supabase
      .from('edu_buckets')
      .update({
        description,
        capacity_bytes: capacityBytes,
        updated_at: new Date().toISOString(),
      })
      .eq('name', bucketName)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    await logActivity(supabase, {
      action: 'UPDATE_BUCKET',
      target_name: bucketName,
      bucket_name: bucketName,
      details: `Memperbarui deskripsi dan kapasitas bucket menjadi ${capacityGb} GB`,
    });

    res.json({
      bucket: {
        ...updated,
        capacity_bytes: Number(updated.capacity_bytes) || capacityBytes,
      },
    });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal memperbarui bucket.');
  }
});

// Pulihkan 5 bucket default jika terhapus
router.post('/buckets/restore-defaults', requireSupabase, async (_req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const { error: upsertErr } = await supabase
      .from('edu_buckets')
      .upsert(DEFAULT_BUCKETS, { onConflict: 'name', ignoreDuplicates: true });

    if (upsertErr) throw upsertErr;

    for (const bucket of DEFAULT_BUCKETS) {
      await ensureStorageBucketExists(supabase, bucket.name);
    }

    await logActivity(supabase, {
      action: 'RESTORE_DEFAULTS',
      target_name: '5 Bucket Akademik',
      bucket_name: 'bucket-akademik',
      details: 'Memastikan 5 bucket default institusi aktif di Supabase Storage',
    });

    res.json({ ok: true });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal memulihkan bucket default.');
  }
});

// Hapus bucket beserta seluruh file dan folder di Supabase Storage & PostgreSQL
router.delete('/buckets/:name', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const bucketName = typeof req.params.name === 'string' ? req.params.name.trim() : '';
    if (!isValidBucketName(bucketName)) {
      res.status(400).json({ error: 'INVALID_BUCKET_NAME', message: 'Nama bucket tidak valid.' });
      return;
    }

    const { data: bucket, error: findErr } = await supabase
      .from('edu_buckets')
      .select('name')
      .eq('name', bucketName)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!bucket) {
      res.status(404).json({ error: 'NOT_FOUND', message: `Bucket "${bucketName}" tidak ditemukan.` });
      return;
    }

    // 1. Kumpulkan seluruh objek di Supabase Storage (termasuk di dalam subfolder & marker .keep)
    const { data: storageBucket } = await supabase.storage.getBucket(bucketName);
    let removedObjectsCount = 0;

    if (storageBucket) {
      const objectPaths = await listAllStorageObjectsRecursive(supabase, bucketName);
      removedObjectsCount = objectPaths.length;
      if (objectPaths.length > 0) {
        await removeStorageObjectsInBatches(supabase, bucketName, objectPaths);
      }

      const { error: deleteStorageErr } = await supabase.storage.deleteBucket(bucketName);
      if (deleteStorageErr) {
        throw new Error(`Gagal menghapus bucket di Supabase Storage: ${deleteStorageErr.message}`);
      }
    }

    // 2. Hapus metadata bucket di PostgreSQL (cascade menghapus edu_folders dan edu_files)
    const { error: deleteDbErr } = await supabase
      .from('edu_buckets')
      .delete()
      .eq('name', bucketName);

    if (deleteDbErr) throw deleteDbErr;

    await logActivity(supabase, {
      action: 'DELETE_BUCKET',
      target_name: bucketName,
      bucket_name: bucketName,
      details: `Menghapus bucket dan ${removedObjectsCount} objek di dalamnya`,
    });

    res.json({ ok: true, deletedBucket: bucketName, removedObjectsCount });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal menghapus bucket.');
  }
});

// Isi folder & file di dalam bucket pada path tertentu
router.get('/buckets/:name/contents', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const bucketName = typeof req.params.name === 'string' ? req.params.name.trim() : '';
    if (!isValidBucketName(bucketName)) {
      res.status(400).json({ error: 'INVALID_BUCKET_NAME', message: 'Nama bucket tidak valid.' });
      return;
    }

    const folderPath = normalizeFolderPath(req.query.folder);
    if (folderPath === null) {
      res.status(400).json({ error: 'INVALID_FOLDER_PATH', message: 'Path folder tidak valid.' });
      return;
    }

    const [bucketRes, foldersRes, filesRes, allFilesInBucketRes] = await Promise.all([
      supabase.from('edu_buckets').select('*').eq('name', bucketName).maybeSingle(),
      supabase
        .from('edu_folders')
        .select('*')
        .eq('bucket_name', bucketName)
        .eq('parent_path', folderPath)
        .order('name', { ascending: true }),
      supabase
        .from('edu_files')
        .select('*')
        .eq('bucket_name', bucketName)
        .eq('folder_path', folderPath)
        .order('uploaded_at', { ascending: false }),
      supabase.from('edu_files').select('folder_path, size_bytes').eq('bucket_name', bucketName),
    ]);

    if (bucketRes.error) throw bucketRes.error;
    if (!bucketRes.data) {
      res.status(404).json({ error: 'NOT_FOUND', message: `Bucket "${bucketName}" tidak ditemukan.` });
      return;
    }
    if (foldersRes.error) throw foldersRes.error;
    if (filesRes.error) throw filesRes.error;
    if (allFilesInBucketRes.error) throw allFilesInBucketRes.error;

    let totalBucketFiles = 0;
    let totalBucketUsed = 0;
    const allBucketFiles = allFilesInBucketRes.data ?? [];

    for (const f of allBucketFiles) {
      totalBucketFiles += 1;
      totalBucketUsed += Number(f.size_bytes) || 0;
    }

    const folders = (foldersRes.data ?? []).map((folder) => {
      const prefix = `${folder.folder_path}/`;
      const nestedCount = allBucketFiles.filter(
        (f) => f.folder_path === folder.folder_path || f.folder_path.startsWith(prefix)
      ).length;
      return {
        ...folder,
        item_count: nestedCount,
      };
    });

    res.json({
      bucket: {
        ...bucketRes.data,
        capacity_bytes: Number(bucketRes.data.capacity_bytes) || 0,
        file_count: totalBucketFiles,
        used_bytes: totalBucketUsed,
      },
      currentFolder: folderPath,
      folders,
      files: (filesRes.data ?? []).map((f) => ({
        ...f,
        size_bytes: Number(f.size_bytes) || 0,
      })),
    });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal memuat isi folder.');
  }
});

// Buat folder atau subfolder baru
router.post('/folders', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const bucketName = typeof req.body?.bucketName === 'string' ? req.body.bucketName.trim() : '';
    const folderName = sanitizeFolderName(req.body?.folderName);
    const parentPath = normalizeFolderPath(req.body?.parentPath);

    if (!isValidBucketName(bucketName)) {
      res.status(400).json({ error: 'INVALID_BUCKET_NAME', message: 'Nama bucket tidak valid.' });
      return;
    }
    if (!folderName) {
      res.status(400).json({
        error: 'INVALID_FOLDER_NAME',
        message: 'Nama folder tidak valid atau mengandung karakter terlarang.',
      });
      return;
    }
    if (parentPath === null) {
      res.status(400).json({ error: 'INVALID_PARENT_PATH', message: 'Path induk tidak valid.' });
      return;
    }

    const { data: bucket } = await supabase
      .from('edu_buckets')
      .select('name')
      .eq('name', bucketName)
      .maybeSingle();

    if (!bucket) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Bucket tidak ditemukan.' });
      return;
    }

    const fullPath = parentPath ? `${parentPath}/${folderName}` : folderName;

    const { data: existing } = await supabase
      .from('edu_folders')
      .select('id')
      .eq('bucket_name', bucketName)
      .eq('folder_path', fullPath)
      .maybeSingle();

    if (existing) {
      res.status(409).json({
        error: 'FOLDER_EXISTS',
        message: `Folder "${folderName}" sudah ada di lokasi ini.`,
      });
      return;
    }

    await ensureStorageBucketExists(supabase, bucketName);

    // Buat marker .keep di Supabase Storage agar struktur path folder eksis di cloud storage
    const markerPath = `${fullPath}/.keep`;
    const { error: markerErr } = await supabase.storage
      .from(bucketName)
      .upload(markerPath, Buffer.from('educloud-folder-marker'), {
        contentType: 'text/plain',
        upsert: true,
      });

    if (markerErr) {
      throw new Error(`Gagal membuat path folder di Supabase Storage: ${markerErr.message}`);
    }

    const { data: createdFolder, error: insertErr } = await supabase
      .from('edu_folders')
      .insert({
        bucket_name: bucketName,
        name: folderName,
        folder_path: fullPath,
        parent_path: parentPath,
      })
      .select('*')
      .single();

    if (insertErr) throw insertErr;

    await logActivity(supabase, {
      action: 'CREATE_FOLDER',
      target_name: folderName,
      bucket_name: bucketName,
      folder_path: parentPath,
      details: `Membuat folder "${fullPath}"`,
    });

    res.status(201).json({
      folder: {
        ...createdFolder,
        item_count: 0,
      },
    });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal membuat folder baru.');
  }
});


// Rename folder beserta seluruh isi dan subfolder
router.patch('/folders/rename', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;

  try {
    const bucketName = typeof req.body?.bucketName === 'string'
      ? req.body.bucketName.trim()
      : '';

    const folderPath = normalizeFolderPath(req.body?.folderPath);

    const newName = typeof req.body?.newName === 'string'
      ? req.body.newName.trim()
      : '';

    if (!isValidBucketName(bucketName) || !folderPath || !newName) {
      res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Data bucket, folder, atau nama baru tidak valid.',
      });
      return;
    }

    if (
      newName.length > 100 ||
      newName === '.' ||
      newName === '..' ||
      /[\\/]/.test(newName)
    ) {
      res.status(400).json({
        error: 'INVALID_FOLDER_NAME',
        message: 'Nama folder tidak valid.',
      });
      return;
    }

    const { data: folderRow, error: findErr } = await supabase
      .from('edu_folders')
      .select('*')
      .eq('bucket_name', bucketName)
      .eq('folder_path', folderPath)
      .maybeSingle();

    if (findErr) throw findErr;

    if (!folderRow) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Folder tidak ditemukan.',
      });
      return;
    }

    const parentPath = folderRow.parent_path || '';
    const newFolderPath = parentPath
      ? `${parentPath}/${newName}`
      : newName;

    if (newFolderPath === folderPath) {
      res.json({ ok: true });
      return;
    }

    const escapedOldPath = escapeSqlLike(folderPath);

    const { data: existingFolder } = await supabase
      .from('edu_folders')
      .select('id')
      .eq('bucket_name', bucketName)
      .eq('folder_path', newFolderPath)
      .maybeSingle();

    if (existingFolder) {
      res.status(409).json({
        error: 'FOLDER_EXISTS',
        message: 'Folder dengan nama tersebut sudah ada.',
      });
      return;
    }

    // Ambil seluruh metadata folder dan file terkait
    const { data: folders, error: foldersErr } = await supabase
      .from('edu_folders')
      .select('*')
      .eq('bucket_name', bucketName)
      .or(`folder_path.eq.${folderPath},folder_path.like.${escapedOldPath}/%`);

    if (foldersErr) throw foldersErr;

    const { data: files, error: filesErr } = await supabase
      .from('edu_files')
      .select('*')
      .eq('bucket_name', bucketName)
      .or(`folder_path.eq.${folderPath},folder_path.like.${escapedOldPath}/%`);

    if (filesErr) throw filesErr;

    const folderUpdates = (folders ?? []).map((folder) => ({
      id: folder.id,
      oldPath: folder.folder_path,
      newPath: newFolderPath + folder.folder_path.slice(folderPath.length),
      newParent: folder.folder_path === folderPath
        ? parentPath
        : newFolderPath + (folder.parent_path || '').slice(folderPath.length),
    }));

    const fileUpdates = (files ?? []).map((file) => ({
      id: file.id,
      oldPath: file.storage_path,
      newPath: newFolderPath + file.storage_path.slice(folderPath.length),
      newFolder: newFolderPath + file.folder_path.slice(folderPath.length),
    }));

    // Cek konflik nama objek di lokasi tujuan
    const oldObjects = [
      ...(folders ?? []).map((folder) => `${folder.folder_path}/.keep`),
      ...(files ?? []).map((file) => file.storage_path),
    ];

    const newObjects = [
      ...folderUpdates.map((folder) => `${folder.newPath}/.keep`),
      ...fileUpdates.map((file) => file.newPath),
    ];

    for (const objectPath of newObjects) {
      if (oldObjects.includes(objectPath)) continue;

      const { data: found, error: checkErr } = await supabase.storage
        .from(bucketName)
        .list(objectPath.substring(0, objectPath.lastIndexOf('/')), {
          search: objectPath.substring(objectPath.lastIndexOf('/') + 1),
        });

      if (checkErr) throw checkErr;

      if (found?.length) {
        res.status(409).json({
          error: 'PATH_EXISTS',
          message: 'Lokasi tujuan sudah memiliki objek dengan nama yang sama.',
        });
        return;
      }
    }

    // Pindahkan objek Storage satu per satu
    const movedObjects: Array<{ oldPath: string; newPath: string }> = [];

    try {
      for (let i = 0; i < oldObjects.length; i++) {
        const oldPath = oldObjects[i];
        const newPath = newObjects[i];

        if (oldPath === newPath) continue;

        const { error: moveErr } = await supabase.storage
          .from(bucketName)
          .move(oldPath, newPath);

        if (moveErr) {
          throw new Error(`Gagal memindahkan objek ${oldPath}: ${moveErr.message}`);
        }

        movedObjects.push({ oldPath, newPath });
      }

      for (const folder of folderUpdates) {
        const { error } = await supabase
          .from('edu_folders')
          .update({
            folder_path: folder.newPath,
            parent_path: folder.newParent,
            name: folder.newPath.split('/').pop(),
          })
          .eq('id', folder.id);

        if (error) throw error;
      }

      for (const file of fileUpdates) {
        const { error } = await supabase
          .from('edu_files')
          .update({
            storage_path: file.newPath,
            folder_path: file.newFolder,
          })
          .eq('id', file.id);

        if (error) throw error;
      }
    } catch (error) {
      // Kembalikan objek Storage jika proses gagal
      for (const moved of [...movedObjects].reverse()) {
        await supabase.storage
          .from(bucketName)
          .move(moved.newPath, moved.oldPath);
      }

      throw error;
    }

    await logActivity(supabase, {
      action: 'RENAME_FOLDER',
      target_name: newName,
      bucket_name: bucketName,
      folder_path: parentPath,
      details: `Mengubah nama folder dari "${folderPath}" menjadi "${newFolderPath}"`,
    });

    res.json({ ok: true });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal mengganti nama folder.');
  }
});


// Hapus folder beserta seluruh subfolder & file di dalamnya
router.delete('/folders', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const bucketName = typeof req.body?.bucketName === 'string' ? req.body.bucketName.trim() : '';
    const folderPath = normalizeFolderPath(req.body?.folderPath);

    if (!isValidBucketName(bucketName) || !folderPath) {
      res.status(400).json({ error: 'INVALID_REQUEST', message: 'Parameter bucket atau folder tidak valid.' });
      return;
    }

    const { data: folderRow, error: findErr } = await supabase
      .from('edu_folders')
      .select('*')
      .eq('bucket_name', bucketName)
      .eq('folder_path', folderPath)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!folderRow) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Folder tidak ditemukan.' });
      return;
    }

    // 1. Hapus semua objek di Supabase Storage di bawah folderPath
    const objectsInFolder = await listAllStorageObjectsRecursive(supabase, bucketName, folderPath);
    if (objectsInFolder.length > 0) {
      await removeStorageObjectsInBatches(supabase, bucketName, objectsInFolder);
    }

    // 2. Hapus metadata files & folders yang cocok atau merupakan subfolder
    const escapedPrefix = escapeSqlLike(folderPath);

    const { error: delExactFilesErr } = await supabase
      .from('edu_files')
      .delete()
      .eq('bucket_name', bucketName)
      .eq('folder_path', folderPath);
    if (delExactFilesErr) throw delExactFilesErr;

    const { error: delNestedFilesErr } = await supabase
      .from('edu_files')
      .delete()
      .eq('bucket_name', bucketName)
      .like('folder_path', `${escapedPrefix}/%`);
    if (delNestedFilesErr) throw delNestedFilesErr;

    const { error: delExactFolderErr } = await supabase
      .from('edu_folders')
      .delete()
      .eq('bucket_name', bucketName)
      .eq('folder_path', folderPath);
    if (delExactFolderErr) throw delExactFolderErr;

    const { error: delNestedFoldersErr } = await supabase
      .from('edu_folders')
      .delete()
      .eq('bucket_name', bucketName)
      .like('folder_path', `${escapedPrefix}/%`);
    if (delNestedFoldersErr) throw delNestedFoldersErr;

    await logActivity(supabase, {
      action: 'DELETE_FOLDER',
      target_name: folderRow.name,
      bucket_name: bucketName,
      folder_path: folderRow.parent_path,
      details: `Menghapus folder "${folderPath}" beserta isinya`,
    });

    res.json({ ok: true });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal menghapus folder.');
  }
});

// Upload file (mendukung multi-file PDF, DOCX, XLSX, JPG)
router.post(
  '/files/upload',
  requireSupabase,
  (req: Request, res: Response, next: NextFunction) => {
    upload.array('files', 10)(req, res, (err: unknown) => {
      if (err) {
        const message =
          err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
            ? 'Ukuran setiap file maksimal 25 MB.'
            : 'Gagal memproses file unggahan.';
        res.status(400).json({ error: 'UPLOAD_ERROR', message });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin()!;
    try {
      const bucketName = typeof req.body?.bucketName === 'string' ? req.body.bucketName.trim() : '';
      const folderPath = normalizeFolderPath(req.body?.folderPath);

      if (!isValidBucketName(bucketName)) {
        res.status(400).json({ error: 'INVALID_BUCKET_NAME', message: 'Bucket tujuan tidak valid.' });
        return;
      }
      if (folderPath === null) {
        res.status(400).json({ error: 'INVALID_FOLDER_PATH', message: 'Path folder tujuan tidak valid.' });
        return;
      }

      const uploadedFiles = req.files as Express.Multer.File[] | undefined;
      if (!uploadedFiles || uploadedFiles.length === 0) {
        res.status(400).json({ error: 'NO_FILES', message: 'Pilih minimal satu file untuk diunggah.' });
        return;
      }

      const { data: bucket } = await supabase
        .from('edu_buckets')
        .select('*')
        .eq('name', bucketName)
        .maybeSingle();

      if (!bucket) {
        res.status(404).json({ error: 'NOT_FOUND', message: `Bucket "${bucketName}" tidak ditemukan.` });
        return;
      }

      await ensureStorageBucketExists(supabase, bucketName);

      // Validasi semua file terlebih dahulu sebelum mengunggah
      const validatedEntries = uploadedFiles.map((file) => ({
        raw: file,
        validated: validateUploadedFile(file.originalname, file.mimetype, file.buffer),
      }));

      const invalidFile = validatedEntries.find((entry) => !entry.validated);
      if (invalidFile) {
        res.status(400).json({
          error: 'UNSUPPORTED_FILE_FORMAT',
          message: `File "${invalidFile.raw.originalname}" tidak didukung atau rusak. Format yang diizinkan hanya PDF, DOCX, XLSX, dan JPG.`,
        });
        return;
      }

      // Cek sisa kapasitas bucket
      const { data: existingFiles } = await supabase
        .from('edu_files')
        .select('size_bytes')
        .eq('bucket_name', bucketName);

      const currentUsed = (existingFiles ?? []).reduce((sum, f) => sum + (Number(f.size_bytes) || 0), 0);
      const batchSize = validatedEntries.reduce((sum, item) => sum + item.raw.size, 0);
      const bucketCap = Number(bucket.capacity_bytes) || 0;

      if (bucketCap > 0 && currentUsed + batchSize > bucketCap) {
        res.status(400).json({
          error: 'BUCKET_CAPACITY_EXCEEDED',
          message: 'Kapasitas penyimpanan bucket tidak mencukupi untuk file yang dipilih.',
        });
        return;
      }

      const savedRecords = [];

      for (const entry of validatedEntries) {
        const info = entry.validated!;
        const uniquePrefix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
        const storagePath = folderPath
          ? `${folderPath}/${uniquePrefix}_${info.safeFilename}`
          : `${uniquePrefix}_${info.safeFilename}`;

        const { error: uploadErr } = await supabase.storage
          .from(bucketName)
          .upload(storagePath, entry.raw.buffer, {
            contentType: info.mimeType,
            upsert: false,
          });

        if (uploadErr) {
          throw new Error(`Gagal mengunggah "${info.safeFilename}" ke Supabase Storage: ${uploadErr.message}`);
        }

        const { data: insertedFile, error: dbInsertErr } = await supabase
          .from('edu_files')
          .insert({
            bucket_name: bucketName,
            folder_path: folderPath,
            storage_path: storagePath,
            name: info.safeFilename,
            format: info.format,
            mime_type: info.mimeType,
            size_bytes: entry.raw.size,
          })
          .select('*')
          .single();

        if (dbInsertErr) {
          // Rollback file di storage bila insert metadata gagal
          await supabase.storage.from(bucketName).remove([storagePath]);
          throw dbInsertErr;
        }

        await logActivity(supabase, {
          action: 'UPLOAD_FILE',
          target_name: info.safeFilename,
          bucket_name: bucketName,
          folder_path: folderPath,
          details: `Mengunggah ${info.format} (${entry.raw.size} bytes)`,
        });

        savedRecords.push({
          ...insertedFile,
          size_bytes: Number(insertedFile.size_bytes) || 0,
        });
      }

      res.status(201).json({ files: savedRecords });
    } catch (error) {
      handleSupabaseError(res, error, 'Gagal mengunggah file.');
    }
  }
);

// Pencarian file berdasarkan nama, bucket, dan format
router.get('/files/search', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const queryText = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const bucketFilter = typeof req.query.bucket === 'string' ? req.query.bucket.trim() : '';
    const formatFilter = typeof req.query.format === 'string' ? req.query.format.trim().toUpperCase() : '';

    let dbQuery = supabase
      .from('edu_files')
      .select('*')
      .order('uploaded_at', { ascending: false })
      .limit(100);

    if (queryText) {
      dbQuery = dbQuery.ilike('name', `%${escapeSqlLike(queryText)}%`);
    }
    if (bucketFilter && bucketFilter !== 'ALL') {
      dbQuery = dbQuery.eq('bucket_name', bucketFilter);
    }
    if (formatFilter && ['PDF', 'DOCX', 'XLSX', 'JPG'].includes(formatFilter)) {
      dbQuery = dbQuery.eq('format', formatFilter);
    }

    const { data, error } = await dbQuery;
    if (error) throw error;

    res.json({
      files: (data ?? []).map((f) => ({
        ...f,
        size_bytes: Number(f.size_bytes) || 0,
      })),
    });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal mencari dokumen.');
  }
});

// Stream / Preview / Download file langsung dari Supabase Storage melalui backend
router.get('/files/:id/content', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const fileId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const isDownload = req.query.download === 'true';

    const { data: fileRecord, error: findErr } = await supabase
      .from('edu_files')
      .select('*')
      .eq('id', fileId)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!fileRecord) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'File tidak ditemukan.' });
      return;
    }

    const { data: blobData, error: downloadErr } = await supabase.storage
      .from(fileRecord.bucket_name)
      .download(fileRecord.storage_path);

    if (downloadErr || !blobData) {
      res.status(404).json({
        error: 'STORAGE_OBJECT_MISSING',
        message: 'Objek file tidak ditemukan di Supabase Storage.',
      });
      return;
    }

    if (isDownload) {
      await logActivity(supabase, {
        action: 'DOWNLOAD_FILE',
        target_name: fileRecord.name,
        bucket_name: fileRecord.bucket_name,
        folder_path: fileRecord.folder_path,
        details: `Mengunduh dokumen ${fileRecord.format}`,
      });
    }

    const arrayBuffer = await blobData.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const safeDispName = escapeContentDispositionFilename(fileRecord.name);
    const disposition = isDownload ? 'attachment' : 'inline';

    res.setHeader('Content-Type', fileRecord.mime_type || 'application/octet-stream');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeDispName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal mengambil konten file.');
  }
});


// Update nama file
router.patch('/files/:id', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;

  try {
    const fileId = typeof req.params.id === 'string'
      ? req.params.id.trim()
      : '';

    const newName = typeof req.body?.name === 'string'
      ? req.body.name.trim()
      : '';

    if (!fileId || !newName) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'ID dan nama file wajib diisi.',
      });
      return;
    }

    if (newName.length > 255 || /[\\/]/.test(newName)) {
      res.status(400).json({
        error: 'INVALID_FILENAME',
        message: 'Nama file tidak valid.',
      });
      return;
    }

    const { data: fileRecord, error: findErr } = await supabase
      .from('edu_files')
      .select('*')
      .eq('id', fileId)
      .maybeSingle();

    if (findErr) throw findErr;

    if (!fileRecord) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'File tidak ditemukan.',
      });
      return;
    }

    const extension = fileRecord.name.includes('.')
      ? fileRecord.name.split('.').pop()
      : '';

    const finalName = extension && !newName.toLowerCase().endsWith(`.${extension.toLowerCase()}`)
      ? `${newName}.${extension}`
      : newName;

    const newStoragePath = fileRecord.folder_path
      ? `${fileRecord.folder_path}/${finalName}`
      : finalName;

    if (newStoragePath === fileRecord.storage_path) {
      res.json({ ok: true });
      return;
    }

    const { data: existing } = await supabase
      .from('edu_files')
      .select('id')
      .eq('bucket_name', fileRecord.bucket_name)
      .eq('storage_path', newStoragePath)
      .maybeSingle();

    if (existing) {
      res.status(409).json({
        error: 'FILE_EXISTS',
        message: 'Nama file tersebut sudah digunakan.',
      });
      return;
    }

    const { error: moveErr } = await supabase.storage
      .from(fileRecord.bucket_name)
      .move(fileRecord.storage_path, newStoragePath);

    if (moveErr) {
      throw new Error(`Gagal mengganti nama file di Storage: ${moveErr.message}`);
    }

    const { error: updateErr } = await supabase
      .from('edu_files')
      .update({
        name: finalName,
        storage_path: newStoragePath,
      })
      .eq('id', fileId);

    if (updateErr) {
      await supabase.storage
        .from(fileRecord.bucket_name)
        .move(newStoragePath, fileRecord.storage_path);
      throw updateErr;
    }

    await logActivity(supabase, {
      action: 'UPDATE_FILE',
      target_name: finalName,
      bucket_name: fileRecord.bucket_name,
      folder_path: fileRecord.folder_path,
      details: `Mengubah nama file dari ${fileRecord.name} menjadi ${finalName}`,
    });

    res.json({ ok: true });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal memperbarui nama file.');
  }
});

// Hapus file dari Supabase Storage & PostgreSQL
router.delete('/files/:id', requireSupabase, async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  try {
    const fileId = typeof req.params.id === 'string' ? req.params.id.trim() : '';

    const { data: fileRecord, error: findErr } = await supabase
      .from('edu_files')
      .select('*')
      .eq('id', fileId)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!fileRecord) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'File tidak ditemukan.' });
      return;
    }

    const { error: removeErr } = await supabase.storage
      .from(fileRecord.bucket_name)
      .remove([fileRecord.storage_path]);

    if (removeErr) {
      throw new Error(`Gagal menghapus file di Supabase Storage: ${removeErr.message}`);
    }

    const { error: deleteDbErr } = await supabase.from('edu_files').delete().eq('id', fileId);
    if (deleteDbErr) throw deleteDbErr;

    await logActivity(supabase, {
      action: 'DELETE_FILE',
      target_name: fileRecord.name,
      bucket_name: fileRecord.bucket_name,
      folder_path: fileRecord.folder_path,
      details: `Menghapus file ${fileRecord.format}`,
    });

    res.json({ ok: true, deletedId: fileId });
  } catch (error) {
    handleSupabaseError(res, error, 'Gagal menghapus file.');
  }
});

export default router;
