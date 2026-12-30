import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Download, Plus, Search, X } from 'lucide-react';
import type { ChangeControlAssessment, ImpactLevel, ReleaseItem, ReleaseStatus } from '../types';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { downloadCsv } from '../utils/csv';
import {
  formatShortDate,
  getImpactTextClass,
  getStatusTextClass,
} from '../utils/risk';

interface ReleasesViewProps {
  releases: ReleaseItem[];
  assessments: ChangeControlAssessment[];
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  showAddModal: boolean;
  onShowAddModalChange: (open: boolean) => void;
  onUpdateReleaseStatus: (releaseId: string, status: ReleaseStatus) => void;
  onAddRelease: (input: Omit<ReleaseItem, 'id'>) => void;
  onStartAssessmentFromRelease: (release: ReleaseItem) => void;
  onOpenAssessment: (assessmentId: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type SortKey = 'publishedDate' | 'effectiveDate' | 'impact' | 'version';

const IMPACT_WEIGHT: Record<ImpactLevel, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

const CHANNELS: Array<'All' | ReleaseItem['channel']> = [
  'All',
  'Android App Release',
  'Regulatory Mandate',
  'Security Bulletin',
  'SOP Update',
];

const STATUS_OPTIONS: Array<'All' | ReleaseStatus> = [
  'All',
  'New',
  'In Review',
  'Assessed',
  'Archived',
];

interface ReleaseRowProps {
  release: ReleaseItem;
  linkedCount: number;
  selected: boolean;
  onSelect: (id: string) => void;
}

const ReleaseRow = memo(function ReleaseRow({
  release,
  linkedCount,
  selected,
  onSelect,
}: ReleaseRowProps) {
  return (
    <tr
      onClick={() => onSelect(release.id)}
      className={`h-12 cursor-pointer transition-colors ${
        selected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
      }`}
    >
      <td className="py-2.5 pl-5 pr-3 font-mono text-xs font-medium text-slate-800 whitespace-nowrap tabular-nums">
        {release.version}
      </td>
      <td className="max-w-[360px] py-2.5 px-3">
        <div className="truncate text-sm font-medium text-slate-900">{release.title}</div>
        <div className="truncate text-xs text-slate-500">
          {release.authority}
          <span aria-hidden="true"> · </span>
          {release.channel}
        </div>
      </td>
      <td className={`py-2.5 px-3 text-xs whitespace-nowrap ${getImpactTextClass(release.impact)}`}>
        {release.impact}
      </td>
      <td className={`py-2.5 px-3 text-xs whitespace-nowrap ${getStatusTextClass(release.status)}`}>
        {release.status}
      </td>
      <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
        {formatShortDate(release.publishedDate)}
      </td>
      <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
        {formatShortDate(release.effectiveDate)}
      </td>
      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
        {linkedCount}
      </td>
    </tr>
  );
});

const ReleaseCard = memo(function ReleaseCard({
  release,
  linkedCount,
  selected,
  onSelect,
}: ReleaseRowProps) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(release.id)}
        className={`flex min-h-[64px] w-full flex-col gap-1.5 px-4 py-3.5 text-left transition-colors ${
          selected ? 'bg-blue-50/60' : 'active:bg-slate-50'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-mono font-medium text-slate-700 tabular-nums">
            {release.version}
          </span>
          <span className={getImpactTextClass(release.impact)}>{release.impact}</span>
        </div>
        <p className="text-sm font-medium leading-snug text-slate-900">{release.title}</p>
        <p className="text-xs text-slate-500 tabular-nums">
          <span className={getStatusTextClass(release.status)}>{release.status}</span>
          <span aria-hidden="true"> · </span>
          <span>Effective {formatShortDate(release.effectiveDate)}</span>
          <span aria-hidden="true"> · </span>
          <span>{linkedCount} CC</span>
        </p>
      </button>
    </li>
  );
});

export function ReleasesView({
  releases,
  assessments,
  selectedId,
  onSelectId,
  showAddModal,
  onShowAddModalChange,
  onUpdateReleaseStatus,
  onAddRelease,
  onStartAssessmentFromRelease,
  onOpenAssessment,
  onToast,
}: ReleasesViewProps) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 120);
  const [channel, setChannel] = useState<'All' | ReleaseItem['channel']>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ReleaseStatus>('All');
  const [sortKey, setSortKey] = useState<SortKey>('publishedDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [newForm, setNewForm] = useState({
    version: '',
    title: '',
    authority: 'Internal Release · QA',
    channel: 'Android App Release' as ReleaseItem['channel'],
    impact: 'Medium' as ImpactLevel,
    effectiveDate: '2027-02-01',
    summary: '',
    sourceRef: '',
  });
  const [formError, setFormError] = useState('');

  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);
  const versionInputRef = useRef<HTMLInputElement | null>(null);

  useBodyScrollLock(Boolean(selectedId) || showAddModal);

  useEffect(() => {
    if (!selectedId) return;
    const prev = document.activeElement as HTMLElement | null;
    drawerCloseRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showAddModal) {
        e.stopPropagation();
        onSelectId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prev?.focus?.();
    };
  }, [selectedId, showAddModal, onSelectId]);

  useEffect(() => {
    if (!showAddModal) return;
    const prev = document.activeElement as HTMLElement | null;
    window.setTimeout(() => versionInputRef.current?.focus(), 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onShowAddModalChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      prev?.focus?.();
    };
  }, [showAddModal, onShowAddModalChange]);

  const linkedByRelease = useMemo(() => {
    const map = new Map<string, ChangeControlAssessment[]>();
    for (const a of assessments) {
      if (!a.linkedReleaseId) continue;
      const list = map.get(a.linkedReleaseId) ?? [];
      list.push(a);
      map.set(a.linkedReleaseId, list);
    }
    return map;
  }, [assessments]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const list = releases.filter((r) => {
      if (channel !== 'All' && r.channel !== channel) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.version.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.authority.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.sourceRef.toLowerCase().includes(q)
      );
    });

    const factor = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'impact') {
        return (IMPACT_WEIGHT[a.impact] - IMPACT_WEIGHT[b.impact]) * factor;
      }
      return a[sortKey].localeCompare(b[sortKey]) * factor;
    });
  }, [releases, channel, statusFilter, debouncedQuery, sortKey, sortDir]);

  const selected = useMemo(
    () => releases.find((r) => r.id === selectedId) ?? null,
    [releases, selectedId],
  );

  const hasFilters = Boolean(query || channel !== 'All' || statusFilter !== 'All');

  const resetFilters = () => {
    setQuery('');
    setChannel('All');
    setStatusFilter('All');
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'effectiveDate' ? 'asc' : 'desc');
    }
  };

  const getAriaSort = (key: SortKey): 'ascending' | 'descending' | 'none' => {
    if (sortKey !== key) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  const handleExport = () => {
    const result = downloadCsv(
      `regpulse-releases-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Version', 'Title', 'Authority', 'Channel', 'Impact', 'Status', 'Published', 'Effective', 'Linked CCs', 'Source'],
      filtered.map((r) => [
        r.id,
        r.version,
        r.title,
        r.authority,
        r.channel,
        r.impact,
        r.status,
        r.publishedDate,
        r.effectiveDate,
        (linkedByRelease.get(r.id) ?? []).length,
        r.sourceRef,
      ]),
    );
    if (result.ok) {
      onToast(`Exported ${filtered.length} releases to CSV`);
    } else {
      onToast(result.error ?? 'CSV export failed', 'error');
    }
  };

  const handleCreateRelease = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.version.trim() || !newForm.title.trim()) {
      setFormError('Version and title are required.');
      return;
    }
    onAddRelease({
      version: newForm.version.trim(),
      title: newForm.title.trim(),
      authority: newForm.authority.trim() || 'Internal Release',
      channel: newForm.channel,
      publishedDate: new Date().toISOString().slice(0, 10),
      effectiveDate: newForm.effectiveDate,
      impact: newForm.impact,
      status: 'New',
      summary: newForm.summary.trim() || 'Pending technical impact review.',
      affectedModules: ['RegPulse Android Client'],
      sourceRef: newForm.sourceRef.trim() || 'Internal submission',
    });
    onShowAddModalChange(false);
    setFormError('');
    setNewForm({
      version: '',
      title: '',
      authority: 'Internal Release · QA',
      channel: 'Android App Release',
      impact: 'Medium',
      effectiveDate: '2027-02-01',
      summary: '',
      sourceRef: '',
    });
    onToast('Added release entry');
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:min-w-[220px] sm:flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              data-global-search="true"
              aria-label="Search releases"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search versions, mandates, sources..."
              className="h-11 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <select
              aria-label="Filter by channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as 'All' | ReleaseItem['channel'])}
              className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100 sm:w-auto"
            >
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All channels' : c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | ReleaseStatus)}
              className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100 sm:w-auto"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === 'All' ? 'All statuses' : s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => onShowAddModalChange(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Log release
          </button>
        </div>
      </div>

      {/* Main data grid */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 text-xs text-slate-500 sm:px-5">
          <span className="tabular-nums">
            Showing <strong className="font-semibold text-slate-900">{filtered.length}</strong> of {releases.length} releases
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[36px] px-1 font-medium text-[#1D4ED8] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              {releases.length === 0 ? 'No releases logged yet' : 'No matching releases'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {releases.length === 0
                ? 'Log your first Android release or regulatory mandate to start tracking.'
                : 'Try adjusting your search query or clearing the channel and status filters.'}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onShowAddModalChange(true)}
                className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Log first release
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile card list */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {filtered.map((release) => (
                <ReleaseCard
                  key={release.id}
                  release={release}
                  linkedCount={(linkedByRelease.get(release.id) ?? []).length}
                  selected={selectedId === release.id}
                  onSelect={onSelectId}
                />
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-2.5 pl-5 pr-3" aria-sort={getAriaSort('version')}>
                      <button
                        type="button"
                        onClick={() => handleSort('version')}
                        className="inline-flex min-h-[36px] items-center gap-1 hover:text-slate-900"
                      >
                        Version
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3">Release / Mandate</th>
                    <th className="py-2.5 px-3" aria-sort={getAriaSort('impact')}>
                      <button
                        type="button"
                        onClick={() => handleSort('impact')}
                        className="inline-flex min-h-[36px] items-center gap-1 hover:text-slate-900"
                      >
                        Impact
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3" aria-sort={getAriaSort('publishedDate')}>
                      <button
                        type="button"
                        onClick={() => handleSort('publishedDate')}
                        className="inline-flex min-h-[36px] items-center gap-1 hover:text-slate-900"
                      >
                        Published
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3" aria-sort={getAriaSort('effectiveDate')}>
                      <button
                        type="button"
                        onClick={() => handleSort('effectiveDate')}
                        className="inline-flex min-h-[36px] items-center gap-1 hover:text-slate-900"
                      >
                        Effective
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Linked CCs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((release) => (
                    <ReleaseRow
                      key={release.id}
                      release={release}
                      linkedCount={(linkedByRelease.get(release.id) ?? []).length}
                      selected={selectedId === release.id}
                      onSelect={onSelectId}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Slide-over detail drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-slate-900/30"
          onClick={() => onSelectId(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="release-detail-heading"
            className="animate-panel-in safe-top safe-bottom flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="font-mono text-xs text-slate-500">
                  {selected.id} · {selected.version}
                </p>
                <h2
                  id="release-detail-heading"
                  className="mt-1 font-display text-base font-semibold leading-snug text-slate-900"
                >
                  {selected.title}
                </h2>
              </div>
              <button
                ref={drawerCloseRef}
                type="button"
                onClick={() => onSelectId(null)}
                aria-label="Close panel"
                className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500">Channel</span>
                  <p className="mt-1 font-medium text-slate-900">{selected.channel}</p>
                </div>
                <div>
                  <span className="text-slate-500">Authority</span>
                  <p className="mt-1 font-medium text-slate-900">{selected.authority}</p>
                </div>
                <div>
                  <span className="text-slate-500">Published</span>
                  <p className="mt-1 font-mono text-slate-900 tabular-nums">
                    {formatShortDate(selected.publishedDate)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Effective date</span>
                  <p className="mt-1 font-mono text-slate-900 tabular-nums">
                    {formatShortDate(selected.effectiveDate)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Impact</span>
                  <p className={`mt-1 ${getImpactTextClass(selected.impact)}`}>{selected.impact}</p>
                </div>
                <div>
                  <label htmlFor="release-status-select" className="text-slate-500">
                    Review status
                  </label>
                  <select
                    id="release-status-select"
                    value={selected.status}
                    onChange={(e) => {
                      onUpdateReleaseStatus(selected.id, e.target.value as ReleaseStatus);
                      onToast(`Release marked ${e.target.value}`);
                    }}
                    className="mt-1 block h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value="New">New</option>
                    <option value="In Review">In Review</option>
                    <option value="Assessed">Assessed</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-900">Summary</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{selected.summary}</p>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-900">Affected modules</h3>
                <p className="mt-1.5 text-sm text-slate-700">
                  {selected.affectedModules.join(' · ')}
                </p>
                <p className="mt-3 break-all font-mono text-xs text-slate-500">Source: {selected.sourceRef}</p>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  Linked change control assessments
                </h3>
                {(linkedByRelease.get(selected.id) ?? []).length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">
                    No change control assessment is linked to this release yet.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
                    {(linkedByRelease.get(selected.id) ?? []).map((cc) => (
                      <li key={cc.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectId(null);
                            onOpenAssessment(cc.id);
                          }}
                          className="flex min-h-[52px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-xs text-slate-500">{cc.id}</p>
                            <p className="truncate text-sm font-medium text-slate-900">{cc.title}</p>
                          </div>
                          <span className={`text-xs whitespace-nowrap shrink-0 ${getStatusTextClass(cc.status)}`}>
                            {cc.status}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 sm:px-6 sm:py-3.5">
              <button
                type="button"
                onClick={() => onSelectId(null)}
                className="min-h-[44px] rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selected;
                  onSelectId(null);
                  onStartAssessmentFromRelease(target);
                }}
                className="min-h-[44px] rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
              >
                Start change control
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Add release modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-release-heading"
          onClick={() => onShowAddModalChange(false)}
        >
          <form
            onSubmit={handleCreateRelease}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-in safe-top safe-bottom flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-xl border border-slate-200 bg-white shadow-xl sm:rounded-lg"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 sm:px-6">
              <h2 id="add-release-heading" className="font-display text-base font-semibold text-slate-900">
                Log regulatory or app release
              </h2>
              <button
                type="button"
                onClick={() => onShowAddModalChange(false)}
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-5 sm:px-6">
              {formError && (
                <p
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                >
                  {formError}
                </p>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="rel-version" className="text-xs font-medium text-slate-700">
                    Version / Ref *
                  </label>
                  <input
                    ref={versionInputRef}
                    id="rel-version"
                    type="text"
                    value={newForm.version}
                    onChange={(e) => setNewForm((f) => ({ ...f, version: e.target.value }))}
                    placeholder="e.g. v4.4.0"
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rel-effective" className="text-xs font-medium text-slate-700">
                    Effective date
                  </label>
                  <input
                    id="rel-effective"
                    type="date"
                    value={newForm.effectiveDate}
                    onChange={(e) => setNewForm((f) => ({ ...f, effectiveDate: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="rel-title" className="text-xs font-medium text-slate-700">
                    Title *
                  </label>
                  <input
                    id="rel-title"
                    type="text"
                    value={newForm.title}
                    onChange={(e) => setNewForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Short description of the release or mandate"
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rel-channel" className="text-xs font-medium text-slate-700">
                    Channel
                  </label>
                  <select
                    id="rel-channel"
                    value={newForm.channel}
                    onChange={(e) =>
                      setNewForm((f) => ({ ...f, channel: e.target.value as ReleaseItem['channel'] }))
                    }
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value="Android App Release">Android App Release</option>
                    <option value="Regulatory Mandate">Regulatory Mandate</option>
                    <option value="Security Bulletin">Security Bulletin</option>
                    <option value="SOP Update">SOP Update</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rel-impact" className="text-xs font-medium text-slate-700">
                    Initial impact
                  </label>
                  <select
                    id="rel-impact"
                    value={newForm.impact}
                    onChange={(e) =>
                      setNewForm((f) => ({ ...f, impact: e.target.value as ImpactLevel }))
                    }
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="rel-authority" className="text-xs font-medium text-slate-700">
                    Authority / Team
                  </label>
                  <input
                    id="rel-authority"
                    type="text"
                    value={newForm.authority}
                    onChange={(e) => setNewForm((f) => ({ ...f, authority: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="rel-summary" className="text-xs font-medium text-slate-700">
                    Summary
                  </label>
                  <textarea
                    id="rel-summary"
                    rows={3}
                    value={newForm.summary}
                    onChange={(e) => setNewForm((f) => ({ ...f, summary: e.target.value }))}
                    placeholder="Key technical or compliance implications..."
                    className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => onShowAddModalChange(false)}
                className="min-h-[44px] rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF]"
              >
                Save release
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
