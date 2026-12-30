import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  History,
  LayoutDashboard,
  Menu,
  PackageCheck,
  Plus,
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
const HistoryView = lazy(() =>
  import('./views/HistoryView').then((m) => ({ default: m.HistoryView })),
);

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard; keyHint: string }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, keyHint: '1' },
  { id: 'releases', label: 'Releases', icon: PackageCheck, keyHint: '2' },
  { id: 'change-control', label: 'Change Control', icon: ClipboardCheck, keyHint: '3' },
  { id: 'history', label: 'Audit History', icon: History, keyHint: '4' },
];

const TAB_TITLES: Record<TabId, { title: string; breadcrumb: string }> = {
  overview: { title: 'Overview', breadcrumb: 'RegPulse / Overview' },
  releases: { title: 'Releases & Mandates', breadcrumb: 'RegPulse / Releases' },
  'change-control': {
    title: 'Change Control Assessment',
    breadcrumb: 'RegPulse / Change Control',
  },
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
  } = useAppState();

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [addReleaseOpen, setAddReleaseOpen] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newModalRelease, setNewModalRelease] = useState<ReleaseItem | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useBodyScrollLock(mobileNavOpen);

  const openCount = useMemo(
    () => state.assessments.filter((a) => a.status !== 'Closed').length,
    [state.assessments],
  );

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
    setMobileNavOpen(false);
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
    setMobileNavOpen(false);
  }, []);

  // Unified Android hardware/gesture Back + browser popstate priority stack:
  // Confirm dialogs -> Creation modals -> Detail panels -> Mobile drawer -> Secondary tab -> Exit
  const hasBackTarget =
    confirmDeleteOpen ||
    confirmResetOpen ||
    newModalOpen ||
    addReleaseOpen ||
    selectedAssessmentId !== null ||
    selectedReleaseId !== null ||
    mobileNavOpen ||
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
    if (mobileNavOpen) {
      setMobileNavOpen(false);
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
    mobileNavOpen,
    activeTab,
  ]);

  useAndroidBackButton(hasBackTarget, handleBack);

  // Close mobile nav drawer with Escape
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [mobileNavOpen]);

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
      if (newModalOpen || addReleaseOpen || confirmDeleteOpen || confirmResetOpen || mobileNavOpen) {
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
      else if (e.key === '4') setActiveTab('history');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newModalOpen, addReleaseOpen, confirmDeleteOpen, confirmResetOpen, mobileNavOpen]);

  const tabMeta = TAB_TITLES[activeTab];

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
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <p className="font-medium text-slate-700">{state.currentUser}</p>
          <p className="mt-1 leading-relaxed">
            Shortcuts: <span className="font-mono text-slate-700">1–4</span> tabs ·{' '}
            <span className="font-mono text-slate-700">/</span> search
          </p>
        </div>
      </aside>

      {/* Mobile navigation drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-900/35 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="animate-panel-in safe-top safe-bottom flex h-full w-72 max-w-[82vw] flex-col bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-base font-bold text-slate-900">RegPulse</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleTabChange(item.id)}
                    className={`flex min-h-[48px] w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                      active ? 'bg-slate-100 text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${active ? 'text-[#1D4ED8]' : 'text-slate-400'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'change-control' && (
                      <span className="font-mono text-xs text-slate-500 tabular-nums">{openCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
              <p className="font-medium text-slate-700">{state.currentUser}</p>
            </div>
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean single-row top bar with safe-area top inset */}
        <header className="safe-top sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="flex h-14 items-center justify-between gap-3 px-4 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <p className="truncate text-xs text-slate-500">{tabMeta.breadcrumb}</p>
            </div>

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
        </header>

        <main className="safe-bottom mx-auto w-full max-w-[1360px] flex-1 px-4 py-5 sm:py-6 lg:px-8">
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
                  selectedId={selectedReleaseId}
                  onSelectId={setSelectedReleaseId}
                  showAddModal={addReleaseOpen}
                  onShowAddModalChange={setAddReleaseOpen}
                  onUpdateReleaseStatus={updateReleaseStatus}
                  onAddRelease={addRelease}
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

              {activeTab === 'history' && (
                <HistoryView
                  auditLog={state.auditLog}
                  existingAssessmentIds={existingAssessmentIds}
                  confirmResetOpen={confirmResetOpen}
                  onConfirmResetOpenChange={setConfirmResetOpen}
                  onResetDemoData={resetDemoData}
                  onOpenAssessment={handleOpenAssessment}
                  onToast={showToast}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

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
