import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  History,
  LayoutDashboard,
  Moon,
  MoreHorizontal,
  PackageCheck,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { useAppState } from './hooks/useAppState';
import { useAndroidBackButton } from './hooks/useAndroidBackButton';
import { useBodyScrollLock } from './hooks/useBodyScrollLock';
import type { ReleaseItem, TabId } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TabSkeleton } from './components/TabSkeleton';
import { NewAssessmentModal } from './components/NewAssessmentModal';
import { Toast } from './components/Toast';

// Lazy-load secondary workspace views to shrink initial bundle and speed up first paint
const OverviewView = lazy(() =>
  import('./views/OverviewView').then((m) => ({ default: m.OverviewView })),
);
const ReleasesView = lazy(() =>
  import('./views/ReleasesView').then((m) => ({ default: m.ReleasesView })),
);
const ChangeControlView = lazy(() =>
  import('./views/ChangeControlView').then((m) => ({ default: m.ChangeControlView })),
);
const CalendarView = lazy(() =>
  import('./views/CalendarView').then((m) => ({ default: m.CalendarView })),
);
const HistoryView = lazy(() =>
  import('./views/HistoryView').then((m) => ({ default: m.HistoryView })),
);

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard; keyHint: string }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, keyHint: '1' },
  { id: 'releases', label: 'Releases', icon: PackageCheck, keyHint: '2' },
  { id: 'change-control', label: 'Change Control', icon: ClipboardCheck, keyHint: '3' },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays, keyHint: '4' },
  { id: 'history', label: 'Audit History', icon: History, keyHint: '5' },
];

const MOBILE_PRIMARY_TABS: Array<{
  id: TabId;
  label: string;
  ariaLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', ariaLabel: 'Overview', icon: LayoutDashboard },
  { id: 'releases', label: 'Releases', ariaLabel: 'Releases and mandates', icon: PackageCheck },
  {
    id: 'change-control',
    label: 'Assessment',
    ariaLabel: 'Change Control Assessment',
    icon: ClipboardCheck,
  },
];

const MORE_MENU_ITEMS: Array<{
  id: TabId;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'calendar',
    label: 'Calendar',
    description: 'Effective dates, targets, and due actions',
    icon: CalendarDays,
  },
  {
    id: 'history',
    label: 'Audit History',
    description: 'Timestamped workspace change log',
    icon: History,
  },
];

const TAB_TITLES: Record<TabId, { title: string; breadcrumb: string }> = {
  overview: { title: 'Overview', breadcrumb: 'RegPulse / Overview' },
  releases: { title: 'Releases & Mandates', breadcrumb: 'RegPulse / Releases' },
  'change-control': {
    title: 'Change Control Assessment',
    breadcrumb: 'RegPulse / Change Control',
  },
  calendar: { title: 'Calendar', breadcrumb: 'RegPulse / Calendar' },
  history: { title: 'Audit History', breadcrumb: 'RegPulse / Audit History' },
};

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

export default function App() {
  const {
    state,
    storageWarning,
    dismissStorageWarning,
    updateReleaseStatus,
    addRelease,
    createAssessment,
    updateAssessment,
    transitionAssessmentStatus,
    addChecklistItem,
    toggleChecklistItem,
    deleteChecklistItem,
    deleteAssessment,
    resetDemoData,
    exportBackup,
    importBackup,
    toggleReleaseBookmark,
    recordRecentRelease,
    saveSearch,
    deleteSavedSearch,
  } = useAppState();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('regpulse_theme_v1');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = darkMode ? '#111827' : '#ffffff';
    }
    try {
      window.localStorage.setItem('regpulse_theme_v1', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures for UI preference
    }
  }, [darkMode]);

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [addReleaseOpen, setAddReleaseOpen] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newModalRelease, setNewModalRelease] = useState<ReleaseItem | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useBodyScrollLock(moreSheetOpen);

  const openCount = useMemo(
    () => state.assessments.filter((a) => a.status !== 'Closed').length,
    [state.assessments],
  );

  const calendarItemCount = useMemo(() => {
    let count = state.releases.filter((r) => r.status !== 'Archived' && Boolean(r.effectiveDate)).length;
    for (const a of state.assessments) {
      if (a.status === 'Closed') continue;
      if (a.targetDate) count += 1;
      for (const item of a.checklist) {
        if (!item.completed && item.dueDate) count += 1;
      }
    }
    return count;
  }, [state.releases, state.assessments]);

  const existingAssessmentIds = useMemo(
    () => state.assessments.map((a) => a.id),
    [state.assessments],
  );

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const handleOpenAssessment = useCallback((id: string) => {
    setActiveTab('change-control');
    setSelectedAssessmentId(id);
    setSelectedReleaseId(null);
    setMoreSheetOpen(false);
  }, []);

  const handleOpenRelease = useCallback((id: string) => {
    setActiveTab('releases');
    setSelectedReleaseId(id);
    setSelectedAssessmentId(null);
    setMoreSheetOpen(false);
  }, []);

  const handleStartFromRelease = useCallback((release: ReleaseItem) => {
    setNewModalRelease(release);
    setNewModalOpen(true);
  }, []);

  const handleOpenStandaloneNew = useCallback(() => {
    setNewModalRelease(null);
    setNewModalOpen(true);
  }, []);

  const handleTabChange = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setMoreSheetOpen(false);
  }, []);

  // Unified Android hardware/gesture Back + browser popstate priority stack:
  // Confirm dialogs -> Creation modals -> Detail panels -> More sheet -> Secondary tab -> Exit
  const hasBackTarget =
    confirmDeleteOpen ||
    confirmResetOpen ||
    newModalOpen ||
    addReleaseOpen ||
    selectedAssessmentId !== null ||
    selectedReleaseId !== null ||
    moreSheetOpen ||
    activeTab !== 'overview';

  const handleBack = useCallback(() => {
    if (confirmDeleteOpen) {
      setConfirmDeleteOpen(false);
      return true;
    }
    if (confirmResetOpen) {
      setConfirmResetOpen(false);
      return true;
    }
    if (newModalOpen) {
      setNewModalOpen(false);
      return true;
    }
    if (addReleaseOpen) {
      setAddReleaseOpen(false);
      return true;
    }
    if (selectedAssessmentId !== null) {
      setSelectedAssessmentId(null);
      return true;
    }
    if (selectedReleaseId !== null) {
      setSelectedReleaseId(null);
      return true;
    }
    if (moreSheetOpen) {
      setMoreSheetOpen(false);
      return true;
    }
    if (activeTab !== 'overview') {
      setActiveTab('overview');
      return true;
    }
    return false;
  }, [
    confirmDeleteOpen,
    confirmResetOpen,
    newModalOpen,
    addReleaseOpen,
    selectedAssessmentId,
    selectedReleaseId,
    moreSheetOpen,
    activeTab,
  ]);

  useAndroidBackButton(hasBackTarget, handleBack);

  // Close mobile More sheet with Escape
  useEffect(() => {
    if (!moreSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMoreSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [moreSheetOpen]);

  // Keyboard shortcuts for faster desktop triage (skip when typing in inputs or when overlays are open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (newModalOpen || addReleaseOpen || confirmDeleteOpen || confirmResetOpen || moreSheetOpen) {
        return;
      }

      if (e.key === '/') {
        const searchEl = document.querySelector<HTMLInputElement>('input[data-global-search="true"]');
        if (searchEl) {
          e.preventDefault();
          searchEl.focus();
        }
        return;
      }

      if (e.key === '1') setActiveTab('overview');
      else if (e.key === '2') setActiveTab('releases');
      else if (e.key === '3') setActiveTab('change-control');
      else if (e.key === '4') setActiveTab('calendar');
      else if (e.key === '5') setActiveTab('history');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newModalOpen, addReleaseOpen, confirmDeleteOpen, confirmResetOpen, moreSheetOpen]);

  const tabMeta = TAB_TITLES[activeTab];
  const isMoreRouteActive = activeTab === 'calendar' || activeTab === 'history';

  return (
    <div className="safe-x flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop sidebar */}
      <aside className="hidden w-[248px] shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-slate-200 px-6">
          <button
            type="button"
            onClick={() => handleTabChange('overview')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            RegPulse
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleTabChange(item.id)}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  active
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#1D4ED8]' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'change-control' && (
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{openCount}</span>
                )}
                {item.id === 'calendar' && calendarItemCount > 0 && (
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {calendarItemCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <p className="font-medium text-slate-700">{state.currentUser}</p>
          <p className="mt-1 leading-relaxed">
            Shortcuts: <span className="font-mono text-slate-700">1–5</span> tabs ·{' '}
            <span className="font-mono text-slate-700">/</span> search
          </p>
        </div>
      </aside>

      {/* Main viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean single-row top bar with safe-area top inset */}
        <header className="safe-top sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="flex h-14 items-center justify-between gap-3 px-4 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => handleTabChange('overview')}
                className="font-display min-h-[44px] text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 lg:hidden"
              >
                RegPulse
              </button>
              <span className="hidden text-slate-300 sm:inline lg:hidden" aria-hidden="true">
                /
              </span>
              <p className="hidden truncate text-xs text-slate-500 sm:block lg:hidden">
                {tabMeta.title}
              </p>
              <p className="hidden truncate text-xs text-slate-500 lg:block">{tabMeta.breadcrumb}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-pressed={darkMode}
                onClick={() => setDarkMode((prev) => !prev)}
                className="flex h-11 w-11 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleOpenStandaloneNew}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New assessment</span>
                <span className="sm:hidden">New</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:pt-6 lg:px-8 lg:pb-8">
          {storageWarning && (
            <div
              role="alert"
              className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{storageWarning}</span>
              </div>
              <button
                type="button"
                onClick={dismissStorageWarning}
                aria-label="Dismiss storage warning"
                className="-mr-2 -my-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-amber-800 hover:bg-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="mb-5 sm:mb-6">
            <h1 className="font-display text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              {tabMeta.title}
            </h1>
          </div>

          <ErrorBoundary fallbackTitle={`Unable to render ${tabMeta.title}`}>
            <Suspense fallback={<TabSkeleton />}>
              {activeTab === 'overview' && (
                <OverviewView
                  releases={state.releases}
                  assessments={state.assessments}
                  onOpenAssessment={handleOpenAssessment}
                  onStartAssessmentFromRelease={handleStartFromRelease}
                  onNavigateTab={handleTabChange}
                />
              )}

              {activeTab === 'releases' && (
                <ReleasesView
                  releases={state.releases}
                  assessments={state.assessments}
                  bookmarkedIds={state.bookmarkedReleaseIds ?? []}
                  savedSearches={state.savedSearches ?? []}
                  recentReleaseIds={state.recentReleaseIds ?? []}
                  selectedId={selectedReleaseId}
                  onSelectId={setSelectedReleaseId}
                  showAddModal={addReleaseOpen}
                  onShowAddModalChange={setAddReleaseOpen}
                  onUpdateReleaseStatus={updateReleaseStatus}
                  onAddRelease={addRelease}
                  onToggleBookmark={toggleReleaseBookmark}
                  onRecordRecent={recordRecentRelease}
                  onSaveSearch={saveSearch}
                  onDeleteSavedSearch={deleteSavedSearch}
                  onStartAssessmentFromRelease={handleStartFromRelease}
                  onOpenAssessment={handleOpenAssessment}
                  onToast={showToast}
                />
              )}

              {activeTab === 'change-control' && (
                <ChangeControlView
                  assessments={state.assessments}
                  releases={state.releases}
                  currentUser={state.currentUser}
                  selectedId={selectedAssessmentId}
                  onSelectId={setSelectedAssessmentId}
                  confirmDeleteOpen={confirmDeleteOpen}
                  onConfirmDeleteOpenChange={setConfirmDeleteOpen}
                  onOpenNewModal={handleOpenStandaloneNew}
                  onUpdate={updateAssessment}
                  onTransitionStatus={transitionAssessmentStatus}
                  onAddChecklistItem={addChecklistItem}
                  onToggleChecklistItem={toggleChecklistItem}
                  onDeleteChecklistItem={deleteChecklistItem}
                  onDelete={deleteAssessment}
                  onToast={showToast}
                />
              )}

              {activeTab === 'calendar' && (
                <CalendarView
                  releases={state.releases}
                  assessments={state.assessments}
                  onOpenAssessment={handleOpenAssessment}
                  onOpenRelease={handleOpenRelease}
                />
              )}

              {activeTab === 'history' && (
                <HistoryView
                  auditLog={state.auditLog}
                  existingAssessmentIds={existingAssessmentIds}
                  confirmResetOpen={confirmResetOpen}
                  onConfirmResetOpenChange={setConfirmResetOpen}
                  onResetDemoData={resetDemoData}
                  onExportBackup={exportBackup}
                  onImportBackup={importBackup}
                  onOpenAssessment={handleOpenAssessment}
                  onToast={showToast}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Mobile bottom navigation bar — Change Control Assessment is a dedicated top-level tab; Calendar & Audit History live under More */}
      <nav
        aria-label="Mobile navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-xs lg:hidden"
      >
        <div className="grid grid-cols-4">
          {MOBILE_PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id && !moreSheetOpen;
            const showCount = item.id === 'change-control' && openCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={showCount ? `${item.ariaLabel} (${openCount} open)` : item.ariaLabel}
                aria-current={active ? 'page' : undefined}
                onClick={() => handleTabChange(item.id)}
                className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700 ${
                  active ? 'text-[#1D4ED8]' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {showCount && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1D4ED8] px-1 font-mono text-[10px] font-semibold leading-none text-white tabular-nums"
                    >
                      {openCount > 99 ? '99+' : openCount}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate tracking-tight">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            aria-expanded={moreSheetOpen}
            aria-haspopup="dialog"
            aria-label="More navigation options"
            onClick={() => setMoreSheetOpen((open) => !open)}
            className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700 ${
              moreSheetOpen || isMoreRouteActive
                ? 'text-[#1D4ED8]'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            <span className="tracking-tight">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More bottom sheet */}
      {moreSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-900/35 lg:hidden"
          onClick={() => setMoreSheetOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="more-sheet-title"
            className="animate-modal-in safe-bottom w-full rounded-t-2xl border-t border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <h2 id="more-sheet-title" className="text-sm font-semibold text-slate-900">
                More
              </h2>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                aria-label="Close More menu"
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 px-2 py-1">
              {MORE_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleTabChange(item.id)}
                    className={`flex min-h-[60px] w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700 ${
                      active ? 'bg-blue-50/70 text-[#1D4ED8]' : 'text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                        active
                          ? 'border-blue-200 bg-white text-[#1D4ED8]'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{item.label}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {item.description}
                      </span>
                    </span>
                    {item.id === 'calendar' && calendarItemCount > 0 && (
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {calendarItemCount}
                      </span>
                    )}
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
            <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              Signed in as <span className="font-medium text-slate-700">{state.currentUser}</span>
            </div>
          </section>
        </div>
      )}

      <NewAssessmentModal
        open={newModalOpen}
        initialRelease={newModalRelease}
        releases={state.releases}
        currentUser={state.currentUser}
        onClose={() => setNewModalOpen(false)}
        onCreate={(input) => {
          const newId = createAssessment(input);
          setNewModalOpen(false);
          setActiveTab('change-control');
          setSelectedAssessmentId(newId);
          showToast(`Created ${newId}`);
        }}
      />

      <Toast message={toast?.message ?? null} tone={toast?.tone} onDismiss={dismissToast} />
    </div>
  );
}
