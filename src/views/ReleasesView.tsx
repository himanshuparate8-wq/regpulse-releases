import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Bookmark,
  BookOpen,
  Clock,
  Download,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  ChangeControlAssessment,
  ImpactLevel,
  ProductLifecycle,
  ReleaseItem,
  ReleaseStatus,
  SavedSearchFilter,
} from '../types';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { downloadCsv } from '../utils/csv';
import {
  OFFLINE_REGULATORY_LIBRARY,
  PRODUCT_LIFECYCLES,
  resolveCountry,
  resolveLifecycle,
  resolveTopic,
  type RegulatoryLibraryEntry,
} from '../utils/knowledge';
import {
  formatShortDate,
  getImpactTextClass,
  getStatusTextClass,
} from '../utils/risk';
import { OfflineLibraryPanel } from '../components/OfflineLibraryPanel';

interface ReleasesViewProps {
  releases: ReleaseItem[];
  assessments: ChangeControlAssessment[];
  bookmarkedIds: string[];
  savedSearches: SavedSearchFilter[];
  recentReleaseIds: string[];
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  showAddModal: boolean;
  onShowAddModalChange: (open: boolean) => void;
  onUpdateReleaseStatus: (releaseId: string, status: ReleaseStatus) => void;
  onAddRelease: (input: Omit<ReleaseItem, 'id'>) => void;
  onToggleBookmark: (id: string) => void;
  onRecordRecent: (releaseId: string) => void;
  onSaveSearch: (name: string, filter: Omit<SavedSearchFilter, 'id' | 'name' | 'createdAt'>) => string;
  onDeleteSavedSearch: (searchId: string) => void;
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

const IMPACT_OPTIONS: Array<'All' | ImpactLevel> = ['All', 'Critical', 'High', 'Medium', 'Low'];

interface ReleaseRowProps {
  release: ReleaseItem;
  linkedCount: number;
  selected: boolean;
  bookmarked: boolean;
  onSelect: (id: string) => void;
  onToggleBookmark: (id: string) => void;
}

const ReleaseRow = memo(function ReleaseRow({
  release,
  linkedCount,
  selected,
  bookmarked,
  onSelect,
  onToggleBookmark,
}: ReleaseRowProps) {
  return (
    <tr
      onClick={() => onSelect(release.id)}
      className={`h-12 cursor-pointer transition-colors ${
        selected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
      }`}
    >
      <td className="py-2.5 pl-3 pr-1 w-10">
        <button
          type="button"
          aria-label={bookmarked ? `Remove bookmark for ${release.version}` : `Bookmark ${release.version}`}
          aria-pressed={bookmarked}
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark(release.id);
          }}
          className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-slate-100 ${
            bookmarked ? 'text-[#1D4ED8]' : 'text-slate-400 hover:text-slate-700'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" fill={bookmarked ? 'currentColor' : 'none'} />
        </button>
      </td>
      <td className="py-2.5 px-2 font-mono text-xs font-medium text-slate-800 whitespace-nowrap tabular-nums">
        {release.version}
      </td>
      <td className="max-w-[360px] py-2.5 px-3">
        <div className="truncate text-sm font-medium text-slate-900">{release.title}</div>
        <div className="truncate text-xs text-slate-500">
          {release.authority}
          <span aria-hidden="true"> · </span>
          {resolveCountry(release)}
          <span aria-hidden="true"> · </span>
          {resolveTopic(release)}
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
  bookmarked,
  onSelect,
  onToggleBookmark,
}: ReleaseRowProps) {
  return (
    <li className={selected ? 'bg-blue-50/60' : ''}>
      <div className="flex items-start gap-1 pr-2">
        <button
          type="button"
          onClick={() => onSelect(release.id)}
          className="flex min-h-[64px] min-w-0 flex-1 flex-col gap-1.5 px-4 py-3.5 text-left transition-colors active:bg-slate-50"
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
            <span>{resolveCountry(release)}</span>
            <span aria-hidden="true"> · </span>
            <span>Effective {formatShortDate(release.effectiveDate)}</span>
            <span aria-hidden="true"> · </span>
            <span>{linkedCount} CC</span>
          </p>
        </button>
        <button
          type="button"
          aria-label={bookmarked ? `Remove bookmark for ${release.version}` : `Bookmark ${release.version}`}
          aria-pressed={bookmarked}
          onClick={() => onToggleBookmark(release.id)}
          className={`mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-slate-100 ${
            bookmarked ? 'text-[#1D4ED8]' : 'text-slate-400'
          }`}
        >
          <Bookmark className="h-4 w-4" fill={bookmarked ? 'currentColor' : 'none'} />
        </button>
      </div>
    </li>
  );
});

export function ReleasesView({
  releases,
  assessments,
  bookmarkedIds,
  savedSearches,
  recentReleaseIds,
  selectedId,
  onSelectId,
  showAddModal,
  onShowAddModalChange,
  onUpdateReleaseStatus,
  onAddRelease,
  onToggleBookmark,
  onRecordRecent,
  onSaveSearch,
  onDeleteSavedSearch,
  onStartAssessmentFromRelease,
  onOpenAssessment,
  onToast,
}: ReleasesViewProps) {
  const [subTab, setSubTab] = useState<'updates' | 'library'>('updates');
  const [selectedLibraryId, setSelectedLibraryId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 120);
  const [channel, setChannel] = useState<'All' | ReleaseItem['channel']>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ReleaseStatus>('All');
  const [authorityFilter, setAuthorityFilter] = useState('All');
  const [countryFilter, setCountryFilter] = useState('All');
  const [topicFilter, setTopicFilter] = useState('All');
  const [lifecycleFilter, setLifecycleFilter] = useState<'All' | ProductLifecycle>('All');
  const [impactFilter, setImpactFilter] = useState<'All' | ImpactLevel>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [savingSearch, setSavingSearch] = useState(false);
  const [searchName, setSearchName] = useState('');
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
    country: 'Global',
    topic: 'Software Release',
    lifecycle: 'Development' as ProductLifecycle,
  });
  const [formError, setFormError] = useState('');

  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);
  const versionInputRef = useRef<HTMLInputElement | null>(null);

  useBodyScrollLock(Boolean(selectedId) || showAddModal);

  useEffect(() => {
    if (selectedId) onRecordRecent(selectedId);
  }, [selectedId, onRecordRecent]);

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

  const bookmarkSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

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

  const facetOptions = useMemo(() => {
    const authorities = new Set<string>();
    const countries = new Set<string>();
    const topics = new Set<string>();
    for (const r of releases) {
      authorities.add(r.authority);
      countries.add(resolveCountry(r));
      topics.add(resolveTopic(r));
    }
    for (const lib of OFFLINE_REGULATORY_LIBRARY) {
      authorities.add(lib.authority);
      countries.add(lib.country);
      topics.add(lib.topic);
    }
    return {
      authorities: Array.from(authorities).sort((a, b) => a.localeCompare(b)),
      countries: Array.from(countries).sort((a, b) => a.localeCompare(b)),
      topics: Array.from(topics).sort((a, b) => a.localeCompare(b)),
    };
  }, [releases]);

  const recentReleases = useMemo(() => {
    const byId = new Map(releases.map((r) => [r.id, r]));
    return recentReleaseIds
      .map((id) => byId.get(id))
      .filter((r): r is ReleaseItem => Boolean(r))
      .slice(0, 6);
  }, [releases, recentReleaseIds]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const list = releases.filter((r) => {
      if (channel !== 'All' && r.channel !== channel) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (authorityFilter !== 'All' && r.authority !== authorityFilter) return false;
      if (countryFilter !== 'All' && resolveCountry(r) !== countryFilter) return false;
      if (topicFilter !== 'All' && resolveTopic(r) !== topicFilter) return false;
      if (lifecycleFilter !== 'All' && resolveLifecycle(r) !== lifecycleFilter) return false;
      if (impactFilter !== 'All' && r.impact !== impactFilter) return false;
      if (dateFrom && r.effectiveDate < dateFrom) return false;
      if (dateTo && r.effectiveDate > dateTo) return false;
      if (bookmarkedOnly && !bookmarkSet.has(r.id)) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.version.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.authority.toLowerCase().includes(q) ||
        resolveCountry(r).toLowerCase().includes(q) ||
        resolveTopic(r).toLowerCase().includes(q) ||
        resolveLifecycle(r).toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.sourceRef.toLowerCase().includes(q) ||
        r.affectedModules.some((m) => m.toLowerCase().includes(q))
      );
    });

    const factor = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'impact') {
        return (IMPACT_WEIGHT[a.impact] - IMPACT_WEIGHT[b.impact]) * factor;
      }
      return a[sortKey].localeCompare(b[sortKey]) * factor;
    });
  }, [
    releases,
    channel,
    statusFilter,
    authorityFilter,
    countryFilter,
    topicFilter,
    lifecycleFilter,
    impactFilter,
    dateFrom,
    dateTo,
    bookmarkedOnly,
    bookmarkSet,
    debouncedQuery,
    sortKey,
    sortDir,
  ]);

  const filteredLibrary = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return OFFLINE_REGULATORY_LIBRARY.filter((entry) => {
      if (authorityFilter !== 'All' && entry.authority !== authorityFilter) return false;
      if (countryFilter !== 'All' && entry.country !== countryFilter) return false;
      if (topicFilter !== 'All' && entry.topic !== topicFilter) return false;
      if (lifecycleFilter !== 'All' && entry.lifecycle !== lifecycleFilter) return false;
      if (impactFilter !== 'All' && entry.impact !== impactFilter) return false;
      if (bookmarkedOnly && !bookmarkSet.has(entry.id)) return false;
      if (!q) return true;
      return (
        entry.code.toLowerCase().includes(q) ||
        entry.title.toLowerCase().includes(q) ||
        entry.authority.toLowerCase().includes(q) ||
        entry.country.toLowerCase().includes(q) ||
        entry.topic.toLowerCase().includes(q) ||
        entry.lifecycle.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.sourceRef.toLowerCase().includes(q) ||
        entry.keyRequirements.some((req) => req.toLowerCase().includes(q))
      );
    });
  }, [
    authorityFilter,
    countryFilter,
    topicFilter,
    lifecycleFilter,
    impactFilter,
    bookmarkedOnly,
    bookmarkSet,
    debouncedQuery,
  ]);

  const selected = useMemo(
    () => releases.find((r) => r.id === selectedId) ?? null,
    [releases, selectedId],
  );

  const activeAdvancedFilterCount =
    (authorityFilter !== 'All' ? 1 : 0) +
    (countryFilter !== 'All' ? 1 : 0) +
    (topicFilter !== 'All' ? 1 : 0) +
    (lifecycleFilter !== 'All' ? 1 : 0) +
    (impactFilter !== 'All' ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0) +
    (bookmarkedOnly ? 1 : 0);

  const hasFilters = Boolean(
    query || channel !== 'All' || statusFilter !== 'All' || activeAdvancedFilterCount > 0,
  );

  const resetFilters = () => {
    setQuery('');
    setChannel('All');
    setStatusFilter('All');
    setAuthorityFilter('All');
    setCountryFilter('All');
    setTopicFilter('All');
    setLifecycleFilter('All');
    setImpactFilter('All');
    setDateFrom('');
    setDateTo('');
    setBookmarkedOnly(false);
  };

  const applySavedSearch = (saved: SavedSearchFilter) => {
    setSubTab('updates');
    setQuery(saved.query);
    setChannel(saved.channel);
    setStatusFilter(saved.status);
    setAuthorityFilter(saved.authority);
    setCountryFilter(saved.country);
    setTopicFilter(saved.topic);
    setLifecycleFilter(saved.lifecycle);
    setImpactFilter(saved.impact);
    setDateFrom(saved.dateFrom);
    setDateTo(saved.dateTo);
    setBookmarkedOnly(saved.bookmarkedOnly);
    onToast(`Applied "${saved.name}"`);
  };

  const handleSaveCurrentSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const name = searchName.trim();
    if (!name) return;
    onSaveSearch(name, {
      query,
      channel,
      status: statusFilter,
      authority: authorityFilter,
      country: countryFilter,
      topic: topicFilter,
      lifecycle: lifecycleFilter,
      impact: impactFilter,
      dateFrom,
      dateTo,
      bookmarkedOnly,
    });
    setSearchName('');
    setSavingSearch(false);
    onToast(`Saved search "${name}"`);
  };

  const handleImportFromLibrary = (entry: RegulatoryLibraryEntry) => {
    setNewForm({
      version: entry.code,
      title: entry.title,
      authority: entry.authority,
      channel: 'Regulatory Mandate',
      impact: entry.impact,
      effectiveDate: new Date().toISOString().slice(0, 10),
      summary: entry.summary,
      sourceRef: entry.sourceRef,
      country: entry.country,
      topic: entry.topic,
      lifecycle: entry.lifecycle,
    });
    setFormError('');
    onShowAddModalChange(true);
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
      [
        'ID',
        'Version',
        'Title',
        'Authority',
        'Country',
        'Topic',
        'Lifecycle',
        'Channel',
        'Impact',
        'Status',
        'Published',
        'Effective',
        'Linked CCs',
        'Source',
      ],
      filtered.map((r) => [
        r.id,
        r.version,
        r.title,
        r.authority,
        resolveCountry(r),
        resolveTopic(r),
        resolveLifecycle(r),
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
      country: newForm.country.trim() || 'Global',
      topic: newForm.topic.trim() || 'Compliance & Governance',
      lifecycle: newForm.lifecycle,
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
      country: 'Global',
      topic: 'Software Release',
      lifecycle: 'Development',
    });
    onToast('Added release entry');
  };

  return (
    <div className="space-y-4">
      {/* Sub-tab switch: Updates vs Offline Regulatory Library */}
      <div
        role="tablist"
        aria-label="Regulatory knowledge sections"
        className="inline-flex rounded-lg bg-slate-100 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'updates'}
          onClick={() => setSubTab('updates')}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
            subTab === 'updates'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Releases & Updates</span>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {releases.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'library'}
          onClick={() => setSubTab('library')}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
            subTab === 'library'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Offline Library</span>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {OFFLINE_REGULATORY_LIBRARY.length}
          </span>
        </button>
      </div>

      {/* Search & toolbar */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:min-w-[220px] sm:flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                data-global-search="true"
                aria-label={
                  subTab === 'updates'
                    ? 'Search releases and mandates'
                    : 'Search offline regulatory library'
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  subTab === 'updates'
                    ? 'Search versions, topics, countries...'
                    : 'Search standards, requirements...'
                }
                className="h-11 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {subTab === 'updates' && (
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
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              aria-expanded={filtersExpanded}
              onClick={() => setFiltersExpanded((v) => !v)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                filtersExpanded || activeAdvancedFilterCount > 0
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Filters
              {activeAdvancedFilterCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums">
                  ({activeAdvancedFilterCount})
                </span>
              )}
            </button>
            <button
              type="button"
              aria-pressed={bookmarkedOnly}
              onClick={() => setBookmarkedOnly((v) => !v)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                bookmarkedOnly
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark
                className="h-3.5 w-3.5"
                fill={bookmarkedOnly ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              Bookmarked
            </button>
            {subTab === 'updates' && (
              <>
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
              </>
            )}
          </div>
        </div>

        {/* Collapsible multi-facet regulatory filters */}
        {filtersExpanded && (
          <div className="grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="flt-authority" className="text-[11px] font-medium text-slate-500">
                Authority
              </label>
              <select
                id="flt-authority"
                value={authorityFilter}
                onChange={(e) => setAuthorityFilter(e.target.value)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="All">All authorities</option>
                {facetOptions.authorities.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="flt-country" className="text-[11px] font-medium text-slate-500">
                Country / Region
              </label>
              <select
                id="flt-country"
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="All">All countries</option>
                {facetOptions.countries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="flt-topic" className="text-[11px] font-medium text-slate-500">
                Topic
              </label>
              <select
                id="flt-topic"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="All">All topics</option>
                {facetOptions.topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="flt-lifecycle" className="text-[11px] font-medium text-slate-500">
                Product lifecycle
              </label>
              <select
                id="flt-lifecycle"
                value={lifecycleFilter}
                onChange={(e) => setLifecycleFilter(e.target.value as 'All' | ProductLifecycle)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="All">All lifecycle stages</option>
                {PRODUCT_LIFECYCLES.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="flt-impact" className="text-[11px] font-medium text-slate-500">
                Impact level
              </label>
              <select
                id="flt-impact"
                value={impactFilter}
                onChange={(e) => setImpactFilter(e.target.value as 'All' | ImpactLevel)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
              >
                {IMPACT_OPTIONS.map((level) => (
                  <option key={level} value={level}>
                    {level === 'All' ? 'All impact levels' : level}
                  </option>
                ))}
              </select>
            </div>
            {subTab === 'updates' && (
              <>
                <div>
                  <label htmlFor="flt-date-from" className="text-[11px] font-medium text-slate-500">
                    Effective from
                  </label>
                  <input
                    id="flt-date-from"
                    type="date"
                    value={dateFrom}
                    max={dateTo || undefined}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="flt-date-to" className="text-[11px] font-medium text-slate-500">
                    Effective to
                  </label>
                  <input
                    id="flt-date-to"
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* Saved searches bar */}
        {subTab === 'updates' && (savedSearches.length > 0 || hasFilters) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <span className="text-[11px] font-medium text-slate-500">Saved:</span>
            {savedSearches.map((saved) => (
              <span
                key={saved.id}
                className="inline-flex min-h-[36px] items-center rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-700"
              >
                <button
                  type="button"
                  onClick={() => applySavedSearch(saved)}
                  className="min-h-[36px] px-2.5 font-medium hover:text-[#1D4ED8]"
                >
                  {saved.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete saved search ${saved.name}`}
                  onClick={() => onDeleteSavedSearch(saved.id)}
                  className="flex h-9 w-8 items-center justify-center rounded-r-md text-slate-400 hover:bg-slate-200 hover:text-slate-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}

            {hasFilters && !savingSearch && (
              <button
                type="button"
                onClick={() => setSavingSearch(true)}
                className="min-h-[36px] rounded-md px-2 text-xs font-medium text-[#1D4ED8] hover:underline"
              >
                + Save current search
              </button>
            )}
            {savingSearch && (
              <form onSubmit={handleSaveCurrentSearch} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  placeholder="Search name..."
                  aria-label="Name for saved search"
                  autoFocus
                  className="h-9 w-40 rounded-md border border-slate-200 bg-white px-2.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-9 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavingSearch(false);
                    setSearchName('');
                  }}
                  className="h-9 rounded-md px-2 text-xs text-slate-500 hover:text-slate-900"
                >
                  Cancel
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Recently viewed updates strip */}
      {subTab === 'updates' && recentReleases.length > 0 && (
        <div
          aria-label="Recently viewed updates"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-slate-500">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Recent:
          </span>
          {recentReleases.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectId(item.id)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-50 hover:text-[#1D4ED8]"
            >
              <span className="font-mono font-medium">{item.version}</span>
              <span className="max-w-[140px] truncate text-slate-500">{item.title}</span>
            </button>
          ))}
        </div>
      )}

      {subTab === 'library' ? (
        <OfflineLibraryPanel
          entries={filteredLibrary}
          totalCount={OFFLINE_REGULATORY_LIBRARY.length}
          selectedEntryId={selectedLibraryId}
          onSelectEntryId={setSelectedLibraryId}
          bookmarkedIds={bookmarkSet}
          onToggleBookmark={onToggleBookmark}
          onImportToReleases={handleImportFromLibrary}
          hasFilters={hasFilters}
          onResetFilters={resetFilters}
        />
      ) : (
        <>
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
                  bookmarked={bookmarkSet.has(release.id)}
                  onSelect={onSelectId}
                  onToggleBookmark={onToggleBookmark}
                />
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="w-10 py-2.5 pl-3 pr-1">
                      <span className="sr-only">Bookmark</span>
                    </th>
                    <th className="py-2.5 px-2" aria-sort={getAriaSort('version')}>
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
                      bookmarked={bookmarkSet.has(release.id)}
                      onSelect={onSelectId}
                      onToggleBookmark={onToggleBookmark}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
        </>
      )}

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
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  aria-label={
                    bookmarkSet.has(selected.id)
                      ? `Remove bookmark for ${selected.version}`
                      : `Bookmark ${selected.version}`
                  }
                  aria-pressed={bookmarkSet.has(selected.id)}
                  onClick={() => onToggleBookmark(selected.id)}
                  className={`flex h-11 w-11 items-center justify-center rounded-md hover:bg-slate-100 ${
                    bookmarkSet.has(selected.id) ? 'text-[#1D4ED8]' : 'text-slate-500'
                  }`}
                >
                  <Bookmark
                    className="h-4 w-4"
                    fill={bookmarkSet.has(selected.id) ? 'currentColor' : 'none'}
                  />
                </button>
                <button
                  ref={drawerCloseRef}
                  type="button"
                  onClick={() => onSelectId(null)}
                  aria-label="Close panel"
                  className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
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
                  <span className="text-slate-500">Country / Region</span>
                  <p className="mt-1 font-medium text-slate-900">{resolveCountry(selected)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Topic</span>
                  <p className="mt-1 font-medium text-slate-900">{resolveTopic(selected)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Product lifecycle</span>
                  <p className="mt-1 font-medium text-slate-900">{resolveLifecycle(selected)}</p>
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
                <div>
                  <label htmlFor="rel-country" className="text-xs font-medium text-slate-700">
                    Country / Region
                  </label>
                  <input
                    id="rel-country"
                    type="text"
                    value={newForm.country}
                    onChange={(e) => setNewForm((f) => ({ ...f, country: e.target.value }))}
                    placeholder="e.g. Global, United States"
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rel-topic" className="text-xs font-medium text-slate-700">
                    Topic
                  </label>
                  <input
                    id="rel-topic"
                    type="text"
                    value={newForm.topic}
                    onChange={(e) => setNewForm((f) => ({ ...f, topic: e.target.value }))}
                    placeholder="e.g. Cybersecurity"
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="rel-lifecycle" className="text-xs font-medium text-slate-700">
                    Product lifecycle
                  </label>
                  <select
                    id="rel-lifecycle"
                    value={newForm.lifecycle}
                    onChange={(e) =>
                      setNewForm((f) => ({ ...f, lifecycle: e.target.value as ProductLifecycle }))
                    }
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {PRODUCT_LIFECYCLES.map((stage) => (
                      <option key={stage} value={stage}>
                        {stage}
                      </option>
                    ))}
                  </select>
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
