import { useCallback, useEffect, useRef, useState } from 'react';
import { BucketBrowserView } from './components/BucketBrowserView';
import { DashboardView } from './components/DashboardView';
import {
  ConfirmDeleteModal,
  CreateBucketModal,
  CreateFolderModal,
  DeleteBucketModal,
  EditBucketModal,
  FilePreviewModal,
  RenameFileModal,
  RenameFolderModal,
} from './components/Modals';
import { SearchView } from './components/SearchView';
import { SetupNotice } from './components/SetupNotice';
import { Sidebar, type ActiveRoute } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { ApiError, storageApi } from './services/api';
import type {
  BucketContentsData,
  BucketItem,
  DashboardData,
  FileItem,
  FolderItem,
  HealthStatus,
  ToastMessage,
} from './types/storage';

export default function App() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);

  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [activeRoute, setActiveRoute] = useState<ActiveRoute>({ type: 'dashboard' });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);

  const [buckets, setBuckets] = useState<BucketItem[]>([]);
  const [bucketContents, setBucketContents] = useState<BucketContentsData | null>(null);
  const [loadingBucket, setLoadingBucket] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchRefreshToken, setSearchRefreshToken] = useState(0);

  // Modal states
  const [createBucketOpen, setCreateBucketOpen] = useState(false);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [bucketToEdit, setBucketToEdit] = useState<BucketItem | null>(null);
  const [fileToRename, setFileToRename] = useState<FileItem | null>(null);
  const [folderToRename, setFolderToRename] = useState<FolderItem | null>(null);
  const [bucketToDelete, setBucketToDelete] = useState<BucketItem | null>(null);
  const [fileToDelete, setFileToDelete] = useState<FileItem | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<FolderItem | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);

  const [submittingAction, setSubmittingAction] = useState(false);
  const [restoringDefaults, setRestoringDefaults] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const addToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleApiFailure = useCallback(
    (err: unknown, fallbackTitle: string) => {
      if (err instanceof ApiError) {
        if (err.code === 'SUPABASE_NOT_CONFIGURED') {
          setHealth({ configured: false, schemaReady: false, error: err.code });
          return;
        }
        if (err.code === 'SCHEMA_NOT_INITIALIZED') {
          setHealth({ configured: true, schemaReady: false, error: err.code });
          return;
        }
        addToast('error', fallbackTitle, err.message);
        return;
      }
      addToast(
        'error',
        fallbackTitle,
        err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.'
      );
    },
    [addToast]
  );

  const loadDashboard = useCallback(async () => {
    setLoadingDashboard(true);
    try {
      const data = await storageApi.getDashboard();
      setDashboardData(data);
      setBuckets(data.buckets);
    } catch (err) {
      handleApiFailure(err, 'Gagal memuat dashboard');
    } finally {
      setLoadingDashboard(false);
    }
  }, [handleApiFailure]);

  const loadBucketsList = useCallback(async () => {
    try {
      const res = await storageApi.getBuckets();
      setBuckets(res.buckets);
    } catch (err) {
      handleApiFailure(err, 'Gagal memperbarui daftar bucket');
    }
  }, [handleApiFailure]);

  const loadBucketContents = useCallback(
    async (bucketName: string, folderPath: string) => {
      setLoadingBucket(true);
      try {
        const res = await storageApi.getBucketContents(bucketName, folderPath);
        setBucketContents(res);
      } catch (err) {
        handleApiFailure(err, 'Gagal membuka bucket');
        setActiveRoute({ type: 'dashboard' });
      } finally {
        setLoadingBucket(false);
      }
    },
    [handleApiFailure]
  );

const checkConnection = useCallback(async () => {
  setCheckingHealth(true);
  setCheckingSession(true);

  try {
    const status = await storageApi.checkHealth();
    setHealth(status);

    if (status.configured && status.schemaReady) {
      const session = await storageApi.checkSession();
      setAuthenticated(session.authenticated);
    } else {
      setAuthenticated(false);
    }
  } catch (err) {
    setAuthenticated(false);
    setHealth({
      configured: true,
      schemaReady: false,
      error: 'CONNECTION_ERROR',
      message: err instanceof Error ? err.message : 'Gagal menghubungi server backend.',
    });
  } finally {
    setCheckingHealth(false);
    setCheckingSession(false);
  }
}, []);

  useEffect(() => {
    void checkConnection();
  }, [checkConnection]);

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  setLoginError('');
  setLoginLoading(true);

  try {
    await storageApi.login(loginPassword);
    setAuthenticated(true);
    setLoginPassword('');
    addToast('success', 'Login berhasil', 'Selamat datang di EduCloud Storage.');
    await loadDashboard();
  } catch (err) {
    setLoginError(
      err instanceof Error ? err.message : 'Login gagal. Silakan coba lagi.'
    );
  } finally {
    setLoginLoading(false);
  }
};

const handleLogout = async () => {
  try {
    await storageApi.logout();
    setAuthenticated(false);
    setDashboardData(null);
    setBuckets([]);
    setBucketContents(null);
    setActiveRoute({ type: 'dashboard' });
    addToast('success', 'Logout berhasil', 'Anda telah keluar dari akun administrator.');
  } catch (err) {
    handleApiFailure(err, 'Gagal logout');
  }
};

useEffect(() => {
  if (!health?.configured || !health?.schemaReady || !authenticated) return;
    if (activeRoute.type === 'dashboard') {
      void loadDashboard();
    } else if (activeRoute.type === 'bucket') {
      void loadBucketContents(activeRoute.bucketName, activeRoute.folderPath);
    }
  }, [activeRoute, health?.configured, health?.schemaReady, loadDashboard, loadBucketContents]);

  const navigateToDashboard = () => {
    setActiveRoute({ type: 'dashboard' });
  };

  const navigateToSearch = (query = '') => {
    setSearchQuery(query);
    setActiveRoute({ type: 'search' });
  };

  const navigateToBucket = (bucketName: string, folderPath = '') => {
    setActiveRoute({ type: 'bucket', bucketName, folderPath });
  };

  const handleCreateBucket = async (input: {
    name: string;
    description: string;
    capacityGb: number;
  }) => {
    setSubmittingAction(true);
    try {
      const { bucket } = await storageApi.createBucket(input);
      setCreateBucketOpen(false);
      addToast('success', 'Bucket berhasil dibuat', `Bucket "${bucket.name}" siap digunakan.`);
      await Promise.all([loadBucketsList(), loadDashboard()]);
      navigateToBucket(bucket.name, '');
    } catch (err) {
      handleApiFailure(err, 'Gagal membuat bucket');
    } finally {
      setSubmittingAction(false);
    }
  };
  
  const handleEditBucket = async (input: {
      description: string;
      capacityGb: number;
    }) => {
      if (!bucketToEdit) return;

      setSubmittingAction(true);
      try {
        const targetName = bucketToEdit.name;

        await storageApi.updateBucket(targetName, input);

        setBucketToEdit(null);
        addToast(
          'success',
          'Bucket berhasil diperbarui',
          `Informasi bucket "${targetName}" berhasil disimpan.`
        );

        await Promise.all([loadBucketsList(), loadDashboard()]);

        if (
          activeRoute.type === 'bucket' &&
          activeRoute.bucketName === targetName
        ) {
          await loadBucketContents(targetName, activeRoute.folderPath);
        }
      } catch (err) {
        handleApiFailure(err, 'Gagal memperbarui bucket');
      } finally {
        setSubmittingAction(false);
      }
    };
  const handleRestoreDefaults = async () => {
    setRestoringDefaults(true);
    try {
      await storageApi.restoreDefaultBuckets();
      addToast('success', 'Bucket default dipulihkan', 'Kelima bucket akademik wajib telah aktif.');
      await loadDashboard();
    } catch (err) {
      handleApiFailure(err, 'Gagal memulihkan bucket default');
    } finally {
      setRestoringDefaults(false);
    }
  };

  const handleDeleteBucket = async () => {
    if (!bucketToDelete) return;
    const targetName = bucketToDelete.name;
    setSubmittingAction(true);
    try {
      const result = await storageApi.deleteBucket(targetName);
      setBucketToDelete(null);
      addToast(
        'success',
        'Bucket berhasil dihapus',
        `Bucket "${targetName}" beserta ${result.removedObjectsCount} objek telah dihapus permanen.`
      );
      if (activeRoute.type === 'bucket' && activeRoute.bucketName === targetName) {
        setBucketContents(null);
        setActiveRoute({ type: 'dashboard' });
      }
      await Promise.all([loadBucketsList(), loadDashboard()]);
      if (activeRoute.type === 'search') {
        setSearchRefreshToken((v) => v + 1);
      }
    } catch (err) {
      handleApiFailure(err, 'Gagal menghapus bucket');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleCreateFolder = async (folderName: string) => {
    if (activeRoute.type !== 'bucket') return;
    setSubmittingAction(true);
    try {
      await storageApi.createFolder({
        bucketName: activeRoute.bucketName,
        folderName,
        parentPath: activeRoute.folderPath,
      });
      setCreateFolderOpen(false);
      addToast('success', 'Folder berhasil dibuat', `Folder "${folderName}" ditambahkan.`);
      await loadBucketContents(activeRoute.bucketName, activeRoute.folderPath);
    } catch (err) {
      handleApiFailure(err, 'Gagal membuat folder');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDeleteFolder = async () => {
    if (!folderToDelete) return;
    setSubmittingAction(true);
    try {
      await storageApi.deleteFolder({
        bucketName: folderToDelete.bucket_name,
        folderPath: folderToDelete.folder_path,
      });
      const deletedName = folderToDelete.name;
      setFolderToDelete(null);
      addToast('success', 'Folder dihapus', `Folder "${deletedName}" beserta isinya telah dihapus.`);
      if (activeRoute.type === 'bucket') {
        await Promise.all([
          loadBucketContents(activeRoute.bucketName, activeRoute.folderPath),
          loadBucketsList(),
        ]);
      }
    } catch (err) {
      handleApiFailure(err, 'Gagal menghapus folder');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleRenameFolder = async (newName: string) => {
  if (!folderToRename) return;

  setSubmittingAction(true);
  try {
    await storageApi.renameFolder({
      bucketName: folderToRename.bucket_name,
      folderPath: folderToRename.folder_path,
      newName,
    });

    setFolderToRename(null);
    addToast('success', 'Folder berhasil diubah', `Nama folder berhasil diubah menjadi "${newName}".`);

    if (activeRoute.type === 'bucket') {
      await Promise.all([
        loadBucketContents(activeRoute.bucketName, activeRoute.folderPath),
        loadBucketsList(),
      ]);
    }
  } catch (err) {
    handleApiFailure(err, 'Gagal mengubah nama folder');
  } finally {
    setSubmittingAction(false);
  }
};

  const handleUploadFiles = async (files: File[]) => {
    if (activeRoute.type !== 'bucket' || files.length === 0) return;

    const allowedExts = ['.pdf', '.docx', '.xlsx', '.jpg', '.jpeg'];
    const invalid = files.find((f) => {
      const lower = f.name.toLowerCase();
      return !allowedExts.some((ext) => lower.endsWith(ext));
    });

    if (invalid) {
      addToast(
        'error',
        'Format file tidak didukung',
        `File "${invalid.name}" tidak diizinkan. Gunakan format PDF, DOCX, XLSX, atau JPG.`
      );
      return;
    }

    setUploadingFiles(true);
    try {
      const res = await storageApi.uploadFiles({
        bucketName: activeRoute.bucketName,
        folderPath: activeRoute.folderPath,
        files,
      });
      addToast(
        'success',
        'Upload berhasil',
        `${res.files.length} dokumen berhasil diunggah ke ${activeRoute.bucketName}.`
      );
      await Promise.all([
        loadBucketContents(activeRoute.bucketName, activeRoute.folderPath),
        loadBucketsList(),
      ]);
    } catch (err) {
      handleApiFailure(err, 'Upload file gagal');
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleDeleteFile = async () => {
    if (!fileToDelete) return;
    setSubmittingAction(true);
    try {
      await storageApi.deleteFile(fileToDelete.id);
      const deletedName = fileToDelete.name;
      setFileToDelete(null);
      addToast('success', 'File dihapus', `Dokumen "${deletedName}" telah dihapus dari cloud storage.`);
      if (activeRoute.type === 'bucket') {
        await Promise.all([
          loadBucketContents(activeRoute.bucketName, activeRoute.folderPath),
          loadBucketsList(),
        ]);
      } else if (activeRoute.type === 'search') {
        setSearchRefreshToken((v) => v + 1);
        await loadBucketsList();
      } else {
        await loadDashboard();
      }
    } catch (err) {
      handleApiFailure(err, 'Gagal menghapus file');
    } finally {
      setSubmittingAction(false);
    }
  };

    const handleRenameFile = async (newName: string) => {
    if (!fileToRename) return;

    setSubmittingAction(true);
    try {
      await storageApi.renameFile(fileToRename.id, newName);

      const oldName = fileToRename.name;
      setFileToRename(null);

      addToast(
        'success',
        'Nama file diubah',
        `File "${oldName}" berhasil diubah namanya menjadi "${newName}".`
      );

      if (activeRoute.type === 'bucket') {
        await Promise.all([
          loadBucketContents(activeRoute.bucketName, activeRoute.folderPath),
          loadBucketsList(),
        ]);
      } else if (activeRoute.type === 'search') {
        setSearchRefreshToken((v) => v + 1);
        await loadBucketsList();
      } else {
        await loadDashboard();
      }
    } catch (err) {
      handleApiFailure(err, 'Gagal mengubah nama file');
    } finally {
      setSubmittingAction(false);
    }
  };

  if (checkingHealth && !health) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin mx-auto" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            Menghubungkan ke EduCloud Storage...
          </p>
        </div>
      </div>
    );
  }

  if (health && !health.configured) {
    return (
      <SetupNotice
        mode="missing_env"
        checking={checkingHealth}
        onRetry={() => void checkConnection()}
      />
    );
  }

  if (health && !health.schemaReady) {
    return (
      <SetupNotice
        mode={health.error === 'SCHEMA_NOT_INITIALIZED' ? 'missing_schema' : 'connection_error'}
        message={health.message}
        checking={checkingHealth}
        onRetry={() => void checkConnection()}
      />
    );
  }

  if (checkingSession && health?.configured && health?.schemaReady) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="text-center">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin mx-auto" />
        <p className="mt-3 text-sm font-medium text-slate-600">
          Memeriksa sesi administrator...
        </p>
      </div>
    </div>
  );
}

    if (health?.configured && health?.schemaReady && !checkingSession && !authenticated) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 p-8">
          <div className="text-center mb-8">
            <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-white text-2xl font-bold">E</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              EduCloud Storage
            </h1>
            <p className="text-sm text-slate-500 mt-2">
              Silakan login sebagai administrator.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Password Administrator
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Masukkan password admin"
                required
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {loginError && (
              <p className="text-sm text-red-600">{loginError}</p>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold rounded-xl py-3 transition"
            >
              {loginLoading ? 'Memproses...' : 'Login'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-400 mt-6">
            Sistem Informasi · EduCloud Storage
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        buckets={buckets}
        activeRoute={activeRoute}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigateDashboard={navigateToDashboard}
        onNavigateSearch={() => navigateToSearch('')}
        onSelectBucket={(name) => navigateToBucket(name, '')}
        onOpenCreateBucket={() => setCreateBucketOpen(true)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-center gap-3 bg-white border-b border-slate-200 pr-4">
  <div className="flex-1 min-w-0">
    <TopBar
      activeRoute={activeRoute}
      onOpenMobileMenu={() => setMobileMenuOpen(true)}
      onNavigateDashboard={navigateToDashboard}
      onNavigateFolder={navigateToBucket}
      onSubmitSearch={(q) => navigateToSearch(q)}
      onTriggerUpload={
        activeRoute.type === 'bucket' ? () => fileInputRef.current?.click() : undefined
      }
    />
  </div>

  <button
    type="button"
    onClick={() => void handleLogout()}
    className="shrink-0 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition"
  >
    Logout
  </button>
</div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeRoute.type === 'dashboard' && (
            <DashboardView
              data={dashboardData}
              loading={loadingDashboard}
              onSelectBucket={navigateToBucket}
              onOpenCreateBucket={() => setCreateBucketOpen(true)}
              onRequestDeleteBucket={(bucket) => setBucketToDelete(bucket)}
              onRestoreDefaults={() => void handleRestoreDefaults()}
              restoringDefaults={restoringDefaults}
              onPreviewFile={(file) => setPreviewFile(file)}
            />
          )}

          {activeRoute.type === 'bucket' && (
            <BucketBrowserView
              contents={bucketContents}
              loading={loadingBucket}
              uploading={uploadingFiles}
              fileInputRef={fileInputRef}
              onNavigateFolder={(folderPath) =>
                navigateToBucket(activeRoute.bucketName, folderPath)
              }
              onOpenCreateFolder={() => setCreateFolderOpen(true)}
              onUploadFiles={(files) => void handleUploadFiles(files)}
              onPreviewFile={(file) => setPreviewFile(file)}
              onRequestDeleteFile={(file) => setFileToDelete(file)}
              onRequestDeleteFolder={(folder) => setFolderToDelete(folder)}
              onRequestDeleteBucket={(bucket) => setBucketToDelete(bucket)}
              onRequestRenameFile={(file) => setFileToRename(file)}
              onRequestRenameFolder={(folder) => setFolderToRename(folder)}
              onRequestEditBucket={(bucket) => setBucketToEdit(bucket)}
            />
          )}

          {activeRoute.type === 'search' && (
            <SearchView
              initialQuery={searchQuery}
              buckets={buckets}
              onNavigateToLocation={navigateToBucket}
              onPreviewFile={(file) => setPreviewFile(file)}
              onRequestDeleteFile={(file) => setFileToDelete(file)}
              refreshToken={searchRefreshToken}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {createBucketOpen && (
        <CreateBucketModal
          submitting={submittingAction}
          onClose={() => setCreateBucketOpen(false)}
          onSubmit={(input) => void handleCreateBucket(input)}
        />
      )}

      {bucketToEdit && (
        <EditBucketModal
          bucket={bucketToEdit}
          submitting={submittingAction}
          onClose={() => setBucketToEdit(null)}
          onSubmit={(input) => void handleEditBucket(input)}
        />
      )}

      {createFolderOpen && activeRoute.type === 'bucket' && (
        <CreateFolderModal
          bucketName={activeRoute.bucketName}
          parentPath={activeRoute.folderPath}
          submitting={submittingAction}
          onClose={() => setCreateFolderOpen(false)}
          onSubmit={(folderName) => void handleCreateFolder(folderName)}
        />
      )}

      {folderToRename && (
        <RenameFolderModal
          folder={folderToRename}
          submitting={submittingAction}
          onClose={() => setFolderToRename(null)}
          onSubmit={(newName) => void handleRenameFolder(newName)}
        />
      )}

      {fileToRename && (
        <RenameFileModal
          file={fileToRename}
          submitting={submittingAction}
          onClose={() => setFileToRename(null)}
          onSubmit={(newName) => void handleRenameFile(newName)}
        />
      )}

      {bucketToDelete && (
        <DeleteBucketModal
          bucket={bucketToDelete}
          submitting={submittingAction}
          onClose={() => setBucketToDelete(null)}
          onConfirm={() => void handleDeleteBucket()}
        />
      )}

      {fileToDelete && (
        <ConfirmDeleteModal
          title="Konfirmasi Hapus File"
          message={`Apakah Anda yakin ingin menghapus dokumen "${fileToDelete.name}" dari bucket "${fileToDelete.bucket_name}"? Tindakan ini akan menghapus file secara permanen dari Supabase Storage.`}
          confirmLabel="Hapus File"
          submitting={submittingAction}
          onClose={() => setFileToDelete(null)}
          onConfirm={() => void handleDeleteFile()}
        />
      )}

      {folderToDelete && (
        <ConfirmDeleteModal
          title="Konfirmasi Hapus Folder"
          message={`Apakah Anda yakin ingin menghapus folder "${folderToDelete.name}" beserta seluruh subfolder dan file di dalamnya? Tindakan ini tidak dapat dibatalkan.`}
          confirmLabel="Hapus Folder"
          submitting={submittingAction}
          onClose={() => setFolderToDelete(null)}
          onConfirm={() => void handleDeleteFolder()}
        />
      )}

      {previewFile && (
        <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
