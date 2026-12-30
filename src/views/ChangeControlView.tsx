import { memo, useMemo, useState } from 'react';
import { ArrowUpDown, Download, Plus, Search } from 'lucide-react';
import type {
  ActionItem,
  ChangeCategory,
  ChangeControlAssessment,
  ChangeStatus,
  ImpactLevel,
  ReleaseItem,
} from '../types';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { downloadCsv } from '../utils/csv';
import {
  calculateRpn,
  formatShortDate,
  getImpactTextClass,
  getRiskLevel,
  getStatusTextClass,
  isOverdue,
} from '../utils/risk';
import { AssessmentDetailPanel } from '../components/AssessmentDetailPanel';

interface ChangeControlViewProps {
  assessments: ChangeControlAssessment[];
  releases: ReleaseItem[];
  currentUser: string;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  confirmDeleteOpen: boolean;
  onConfirmDeleteOpenChange: (open: boolean) => void;
  onOpenNewModal: () => void;
  onUpdate: (
    id: string,
    patch: Partial<Omit<ChangeControlAssessment, 'id' | 'approvals' | 'checklist'>>,
    logReason?: string,
  ) => void;
  onTransitionStatus: (id: string, nextStatus: ChangeStatus, note: string) => void;
  onAddChecklistItem: (assessmentId: string, item: Omit<ActionItem, 'id' | 'completed'>) => void;
  onToggleChecklistItem: (assessmentId: string, itemId: string) => void;
  onDeleteChecklistItem: (assessmentId: string, itemId: string) => void;
  onDelete: (id: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type SortKey = 'updatedAt' | 'rpn' | 'targetDate' | 'id';

const STATUS_TABS: Array<'All' | ChangeStatus> = [
  'All',
  'Draft',
  'Under Review',
  'Approved',
  'Deferred',
  'Closed',
];

interface AssessmentRowProps {
  assessment: ChangeControlAssessment;
  releaseVersion: string | null;
  selected: boolean;
  onSelect: (id: string) => void;
}

const AssessmentRow = memo(function AssessmentRow({
  assessment,
  releaseVersion,
  selected,
  onSelect,
}: AssessmentRowProps) {
  const rpn = calculateRpn(assessment.risk);
  const level = getRiskLevel(rpn);
  const done = assessment.checklist.filter((i) => i.completed).length;
  const total = assessment.checklist.length;
  const overdue = isOverdue(assessment.targetDate, assessment.status === 'Closed');

  return (
    <tr
      onClick={() => onSelect(assessment.id)}
      className={`h-12 cursor-pointer transition-colors ${
        selected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
      }`}
    >
      <td className="py-2.5 pl-5 pr-3 font-mono text-xs font-medium text-slate-800 whitespace-nowrap tabular-nums">
        {assessment.id}
      </td>
      <td className="max-w-[320px] py-2.5 px-3">
        <div className="truncate text-sm font-medium text-slate-900">{assessment.title}</div>
        <div className="truncate text-xs text-slate-500">
          {assessment.category}
          {releaseVersion && (
            <>
              <span aria-hidden="true"> · </span>
              <span className="font-mono">{releaseVersion}</span>
            </>
          )}
          {assessment.gxpRelevant && (
            <>
              <span aria-hidden="true"> · </span>
              <span>GxP</span>
            </>
          )}
        </div>
      </td>
      <td className={`py-2.5 px-3 text-right font-mono text-xs whitespace-nowrap tabular-nums ${getImpactTextClass(level)}`}>
        {rpn} · {level}
      </td>
      <td className={`py-2.5 px-3 text-xs whitespace-nowrap ${getStatusTextClass(assessment.status)}`}>
        {assessment.status}
      </td>
      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
        {total === 0 ? '—' : `${done}/${total}`}
      </td>
      <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap">{assessment.owner}</td>
      <td
        className={`py-2.5 pl-3 pr-5 text-right font-mono text-xs whitespace-nowrap tabular-nums ${
          overdue ? 'font-semibold text-[#B91C1C]' : 'text-slate-600'
        }`}
      >
        {formatShortDate(assessment.targetDate)}
      </td>
    </tr>
  );
});

const AssessmentCard = memo(function AssessmentCard({
  assessment,
  releaseVersion,
  selected,
  onSelect,
}: AssessmentRowProps) {
  const rpn = calculateRpn(assessment.risk);
  const level = getRiskLevel(rpn);
  const done = assessment.checklist.filter((i) => i.completed).length;
  const total = assessment.checklist.length;
  const overdue = isOverdue(assessment.targetDate, assessment.status === 'Closed');

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(assessment.id)}
        className={`flex min-h-[68px] w-full flex-col gap-1.5 px-4 py-3.5 text-left transition-colors ${
          selected ? 'bg-blue-50/60' : 'active:bg-slate-50'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-mono font-medium text-slate-700 tabular-nums">
            {assessment.id}
            {releaseVersion ? ` · ${releaseVersion}` : ''}
          </span>
          <span className={`font-mono tabular-nums ${getImpactTextClass(level)}`}>
            {rpn} · {level}
          </span>
        </div>
        <p className="text-sm font-medium leading-snug text-slate-900">{assessment.title}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
          <span className={getStatusTextClass(assessment.status)}>{assessment.status}</span>
          <span aria-hidden="true">·</span>
          <span>{assessment.category}</span>
          <span aria-hidden="true">·</span>
          <span>{total === 0 ? 'No actions' : `${done}/${total} done`}</span>
          <span aria-hidden="true">·</span>
          <span className={overdue ? 'font-semibold text-[#B91C1C]' : ''}>
            Due {formatShortDate(assessment.targetDate)}
          </span>
        </div>
      </button>
    </li>
  );
});

export function ChangeControlView({
  assessments,
  releases,
  currentUser,
  selectedId,
  onSelectId,
  confirmDeleteOpen,
  onConfirmDeleteOpenChange,
  onOpenNewModal,
  onUpdate,
  onTransitionStatus,
  onAddChecklistItem,
  onToggleChecklistItem,
  onDeleteChecklistItem,
  onDelete,
  onToast,
}: ChangeControlViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | ChangeStatus>('All');
  const [riskFilter, setRiskFilter] = useState<'All' | ImpactLevel>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ChangeCategory>('All');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 120);
  const [sortKey, setSortKey] = useState<SortKey>('rpn');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const releaseVersionMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of releases) map.set(r.id, r.version);
    return map;
  }, [releases]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { All: assessments.length };
    for (const a of assessments) {
      counts[a.status] = (counts[a.status] ?? 0) + 1;
    }
    return counts;
  }, [assessments]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const list = assessments.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && a.category !== categoryFilter) return false;
      if (riskFilter !== 'All' && getRiskLevel(calculateRpn(a.risk)) !== riskFilter) return false;
      if (!q) return true;
      const linkedVer = a.linkedReleaseId ? (releaseVersionMap.get(a.linkedReleaseId) ?? '') : '';
      return (
        a.id.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.owner.toLowerCase().includes(q) ||
        a.reviewer.toLowerCase().includes(q) ||
        linkedVer.toLowerCase().includes(q) ||
        a.departments.some((d) => d.toLowerCase().includes(q)) ||
        a.affectedSystems.some((s) => s.toLowerCase().includes(q))
      );
    });

    const factor = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'rpn') {
        return (calculateRpn(a.risk) - calculateRpn(b.risk)) * factor;
      }
      return a[sortKey].localeCompare(b[sortKey]) * factor;
    });
  }, [
    assessments,
    statusFilter,
    categoryFilter,
    riskFilter,
    debouncedQuery,
    releaseVersionMap,
    sortKey,
    sortDir,
  ]);

  const selected = useMemo(
    () => assessments.find((a) => a.id === selectedId) ?? null,
    [assessments, selectedId],
  );

  const summary = useMemo(() => {
    const open = assessments.filter((a) => a.status !== 'Closed');
    const highCritical = open.filter((a) => calculateRpn(a.risk) >= 46).length;
    const totalTasks = assessments.reduce((sum, a) => sum + a.checklist.length, 0);
    const doneTasks = assessments.reduce(
      (sum, a) => sum + a.checklist.filter((c) => c.completed).length,
      0,
    );
    const avgRpn =
      open.length > 0
        ? Math.round(open.reduce((sum, a) => sum + calculateRpn(a.risk), 0) / open.length)
        : 0;
    return { openCount: open.length, highCritical, totalTasks, doneTasks, avgRpn };
  }, [assessments]);

  const hasFilters = Boolean(
    query || statusFilter !== 'All' || riskFilter !== 'All' || categoryFilter !== 'All',
  );

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('All');
    setRiskFilter('All');
    setCategoryFilter('All');
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'targetDate' ? 'asc' : 'desc');
    }
  };

  const getAriaSort = (key: SortKey): 'ascending' | 'descending' | 'none' => {
    if (sortKey !== key) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  const handleExport = () => {
    const result = downloadCsv(
      `regpulse-change-control-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID',
        'Title',
        'Linked Release',
        'Category',
        'Status',
        'Severity',
        'Likelihood',
        'Detectability',
        'RPN',
        'Risk Level',
        'GxP',
        'Owner',
        'Reviewer',
        'Target Date',
        'Actions Done',
        'Actions Total',
        'Departments',
        'Systems',
      ],
      filtered.map((a) => {
        const rpn = calculateRpn(a.risk);
        return [
          a.id,
          a.title,
          a.linkedReleaseId ?? '',
          a.category,
          a.status,
          a.risk.severity,
          a.risk.likelihood,
          a.risk.detectability,
          rpn,
          getRiskLevel(rpn),
          a.gxpRelevant ? 'Yes' : 'No',
          a.owner,
          a.reviewer,
          a.targetDate,
          a.checklist.filter((c) => c.completed).length,
          a.checklist.length,
          a.departments.join('; '),
          a.affectedSystems.join('; '),
        ];
      }),
    );
    if (result.ok) {
      onToast(`Exported ${filtered.length} change control assessments`);
    } else {
      onToast(result.error ?? 'CSV export failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Flat KPI strip specific to Change Control */}
      <section aria-label="Change control summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">Open assessments</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.openCount}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">High or critical risk</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.highCritical}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">Mean open RPN</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.avgRpn}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">Checklist completion</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.doneTasks}/{summary.totalTasks}
          </p>
        </div>
      </section>

      {/* Workflow segmented control + filters + actions */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Filter assessments by workflow status"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 flex-nowrap"
          >
            {STATUS_TABS.map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status} ({statusCounts[status] ?? 0})
                </button>
              );
            })}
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
              onClick={onOpenNewModal}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New assessment
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:min-w-[220px] sm:flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              data-global-search="true"
              aria-label="Search change control assessments"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search CC ID, title, owner, system..."
              className="h-11 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <select
              aria-label="Filter by risk level"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as 'All' | ImpactLevel)}
              className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#1D4ED8] focus:outline-none sm:w-auto"
            >
              <option value="All">All risk levels</option>
              <option value="Critical">Critical (76–125)</option>
              <option value="High">High (46–75)</option>
              <option value="Medium">Medium (19–45)</option>
              <option value="Low">Low (1–18)</option>
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | ChangeCategory)}
              className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#1D4ED8] focus:outline-none sm:w-auto"
            >
              <option value="All">All categories</option>
              <option value="Emergency">Emergency</option>
              <option value="Major">Major</option>
              <option value="Minor">Minor</option>
              <option value="Administrative">Administrative</option>
            </select>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[40px] self-start px-2 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 sm:self-auto"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Register table / mobile cards */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center sm:p-12">
            <p className="text-sm font-medium text-slate-900">
              {assessments.length === 0
                ? 'No change control assessments yet'
                : 'No assessments match the active filters'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {assessments.length === 0
                ? 'Create your first assessment to evaluate risk, assign actions, and record approvals.'
                : 'Adjust your search query or clear status, risk, and category filters.'}
            </p>
            {assessments.length === 0 ? (
              <button
                type="button"
                onClick={onOpenNewModal}
                className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF]"
              >
                <Plus className="h-4 w-4" />
                Create first assessment
              </button>
            ) : (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile card list */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {filtered.map((a) => (
                <AssessmentCard
                  key={a.id}
                  assessment={a}
                  releaseVersion={a.linkedReleaseId ? (releaseVersionMap.get(a.linkedReleaseId) ?? null) : null}
                  selected={selectedId === a.id}
                  onSelect={onSelectId}
                />
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-2.5 pl-5 pr-3" aria-sort={getAriaSort('id')}>
                      <button
                        type="button"
                        onClick={() => handleSort('id')}
                        className="inline-flex min-h-[36px] items-center gap-1 hover:text-slate-900"
                      >
                        CC ID
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3">Change summary</th>
                    <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('rpn')}>
                      <button
                        type="button"
                        onClick={() => handleSort('rpn')}
                        className="inline-flex min-h-[36px] items-center gap-1 hover:text-slate-900"
                      >
                        Risk (RPN)
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                    <th className="py-2.5 px-3">Owner</th>
                    <th className="py-2.5 pl-3 pr-5 text-right" aria-sort={getAriaSort('targetDate')}>
                      <button
                        type="button"
                        onClick={() => handleSort('targetDate')}
                        className="inline-flex min-h-[36px] items-center gap-1 hover:text-slate-900"
                      >
                        Target date
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((a) => (
                    <AssessmentRow
                      key={a.id}
                      assessment={a}
                      releaseVersion={a.linkedReleaseId ? (releaseVersionMap.get(a.linkedReleaseId) ?? null) : null}
                      selected={selectedId === a.id}
                      onSelect={onSelectId}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Inspection & Editing Slide-Over */}
      {selected && (
        <AssessmentDetailPanel
          assessment={selected}
          releases={releases}
          currentUser={currentUser}
          confirmDeleteOpen={confirmDeleteOpen}
          onConfirmDeleteOpenChange={onConfirmDeleteOpenChange}
          onClose={() => onSelectId(null)}
          onUpdate={onUpdate}
          onTransitionStatus={onTransitionStatus}
          onAddChecklistItem={onAddChecklistItem}
          onToggleChecklistItem={onToggleChecklistItem}
          onDeleteChecklistItem={onDeleteChecklistItem}
          onDelete={onDelete}
          onToast={onToast}
        />
      )}
    </div>
  );
}
