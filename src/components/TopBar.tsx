import { useState, type FormEvent } from 'react';
import { ChevronRight, Menu, Search, Upload } from 'lucide-react';
import type { ActiveRoute } from './Sidebar';

interface TopBarProps {
  activeRoute: ActiveRoute;
  onOpenMobileMenu: () => void;
  onNavigateDashboard: () => void;
  onNavigateFolder: (bucketName: string, folderPath: string) => void;
  onSubmitSearch: (query: string) => void;
  onTriggerUpload?: () => void;
}

export function TopBar({
  activeRoute,
  onOpenMobileMenu,
  onNavigateDashboard,
  onNavigateFolder,
  onSubmitSearch,
  onTriggerUpload,
}: TopBarProps) {
  const [quickQuery, setQuickQuery] = useState('');

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitSearch(quickQuery);
  };

  const folderSegments =
    activeRoute.type === 'bucket' && activeRoute.folderPath
      ? activeRoute.folderPath.split('/').filter(Boolean)
      : [];

  return (
    <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
      {/* Zone 1: Menu toggle + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0 overflow-x-auto">
          <button
            type="button"
            onClick={onNavigateDashboard}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              activeRoute.type === 'dashboard'
                ? 'font-semibold text-slate-900'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            EduCloud
          </button>

          {activeRoute.type === 'search' && (
            <>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
                Pencarian Dokumen
              </span>
            </>
          )}

          {activeRoute.type === 'bucket' && (
            <>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              <button
                type="button"
                onClick={() => onNavigateFolder(activeRoute.bucketName, '')}
                className={`font-mono text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors ${
                  folderSegments.length === 0
                    ? 'font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {activeRoute.bucketName}
              </button>

              {folderSegments.map((segment, index) => {
                const targetPath = folderSegments.slice(0, index + 1).join('/');
                const isLast = index === folderSegments.length - 1;
                return (
                  <span key={targetPath} className="flex items-center gap-1.5 shrink-0">
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => onNavigateFolder(activeRoute.bucketName, targetPath)}
                      className={`whitespace-nowrap max-w-[160px] truncate transition-colors ${
                        isLast
                          ? 'font-semibold text-slate-900'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {segment}
                    </button>
                  </span>
                );
              })}
            </>
          )}
        </nav>
      </div>

      {/* Zone 2 & 3: Quick Search + Primary Upload Action */}
      <div className="flex items-center gap-3 shrink-0">
        <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Cari nama file..."
            aria-label="Cari nama file"
            className="w-56 lg:w-64 pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-transparent"
          />
        </form>

        {activeRoute.type === 'bucket' && onTriggerUpload && (
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Unggah File</span>
          </button>
        )}
      </div>
    </header>
  );
}
