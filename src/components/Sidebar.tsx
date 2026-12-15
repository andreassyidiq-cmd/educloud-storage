import {
  Cloud,
  Database,
  LayoutDashboard,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { BucketItem } from '../types/storage';

export type ActiveRoute =
  | { type: 'dashboard' }
  | { type: 'search' }
  | { type: 'bucket'; bucketName: string; folderPath: string };

interface SidebarProps {
  buckets: BucketItem[];
  activeRoute: ActiveRoute;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigateDashboard: () => void;
  onNavigateSearch: () => void;
  onSelectBucket: (bucketName: string) => void;
  onOpenCreateBucket: () => void;
}

export function Sidebar({
  buckets,
  activeRoute,
  mobileOpen,
  onCloseMobile,
  onNavigateDashboard,
  onNavigateSearch,
  onSelectBucket,
  onOpenCreateBucket,
}: SidebarProps) {
  const sidebarBody = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100 select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between h-16 px-5 border-b border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigateDashboard();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-700 text-white shrink-0">
            <Cloud className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
            EduCloud Storage
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
          aria-label="Tutup menu navigasi"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <nav aria-label="Menu utama" className="space-y-1">
          <button
            type="button"
            onClick={() => {
              onNavigateDashboard();
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeRoute.type === 'dashboard'
                ? 'bg-blue-900/70 text-white'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigateSearch();
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeRoute.type === 'search'
                ? 'bg-blue-900/70 text-white'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Pencarian File</span>
          </button>
        </nav>

        {/* Bucket List Section */}
        <div>
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-xs font-semibold text-slate-400">
              Bucket Penyimpanan
            </span>
            <button
              type="button"
              onClick={() => {
                onOpenCreateBucket();
                onCloseMobile();
              }}
              className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors"
              title="Buat bucket baru"
              aria-label="Buat bucket baru"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            {buckets.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400">
                Belum ada bucket tersedia.
              </p>
            ) : (
              buckets.map((bucket) => {
                const isActive =
                  activeRoute.type === 'bucket' && activeRoute.bucketName === bucket.name;
                return (
                  <button
                    key={bucket.name}
                    type="button"
                    onClick={() => {
                      onSelectBucket(bucket.name);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                      isActive
                        ? 'bg-blue-900/70 text-white font-semibold'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Database className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="truncate font-mono text-xs">{bucket.name}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {bucket.file_count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Sidebar Bottom Action */}
      <div className="p-3 border-t border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenCreateBucket();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Buat Bucket Baru</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0 border-r border-slate-800">
        {sidebarBody}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
