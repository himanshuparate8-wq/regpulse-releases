import { memo, useMemo, useState } from 'react';
import { Download, RotateCcw, Search } from 'lucide-react';
import type { AuditEvent } from '../types';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { downloadCsv } from '../utils/csv';
import { formatDateTime } from '../utils/risk';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface HistoryViewProps {
  auditLog: AuditEvent[];
  existingAssessmentIds: string[];
  confirmResetOpen: boolean;
  onConfirmResetOpenChange: (open: boolean) => void;
  onResetDemoData: () => void;
  onOpenAssessment: (id: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const ENTITY_FILTERS: Array<'All' | AuditEvent['entityType']> = [
  'All',
  'Change Control',
  'Release',
  'System',
];

const PAGE_SIZE = 25;

interface AuditRowProps {
  event: AuditEvent;
  canLink: boolean;
  onOpenAssessment: (id: string) => void;
}

const AuditRow = memo(function AuditRow({ event: ev, canLink, onOpenAssessment }: AuditRowProps) {
  return (
    <tr className="h-11 hover:bg-slate-50">
      <td className="py-2.5 pl-5 pr-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
        {formatDateTime(ev.timestamp)}
      </td>
      <td className="py-2.5 px-3 whitespace-nowrap">
        {canLink ? (
          <button
            type="button"
            onClick={() => onOpenAssessment(ev.entityId)}
            className="font-mono text-xs font-medium text-[#1D4ED8] hover:underline tabular-nums"
          >
            {ev.entityId}
          </button>
        ) : (
          <span className="font-mono text-xs text-slate-700 tabular-nums">{ev.entityId}</span>
        )}
        <span className="ml-1.5 text-xs text-slate-400">· {ev.entityType}</span>
      </td>
      <td className="py-2.5 px-3 text-xs font-medium text-slate-900 whitespace-nowrap">
        {ev.action}
      </td>
      <td className="max-w-[380px] truncate py-2.5 px-3 text-xs text-slate-600">
        {ev.details}
      </td>
      <td className="py-2.5 pl-3 pr-5 text-xs text-slate-700 whitespace-nowrap">
        {ev.actor}
      </td>
    </tr>
  );
});

export function HistoryView({
  auditLog,
  existingAssessmentIds,
  confirmResetOpen,
  onConfirmResetOpenChange,
  onResetDemoData,
  onOpenAssessment,
  onToast,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 120);
  const [entityFilter, setEntityFilter] = useState<'All' | AuditEvent['entityType']>('All');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const assessmentIdSet = useMemo(
    () => new Set(existingAssessmentIds),
    [existingAssessmentIds],
  );

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return auditLog.filter((ev) => {
      if (entityFilter !== 'All' && ev.entityType !== entityFilter) return false;
      if (!q) return true;
      return (
        ev.id.toLowerCase().includes(q) ||
        ev.entityId.toLowerCase().includes(q) ||
        ev.action.toLowerCase().includes(q) ||
        ev.actor.toLowerCase().includes(q) ||
        ev.details.toLowerCase().includes(q)
      );
    });
  }, [auditLog, entityFilter, debouncedQuery]);

  const visibleEvents = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );

  const hasFilters = Boolean(query || entityFilter !== 'All');

  const resetFilters = () => {
    setQuery('');
    setEntityFilter('All');
    setVisibleCount(PAGE_SIZE);
  };

  const handleExport = () => {
    const result = downloadCsv(
      `regpulse-audit-history-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Event ID', 'Timestamp', 'Entity Type', 'Record ID', 'Action', 'Actor', 'Details'],
      filtered.map((e) => [
        e.id,
        e.timestamp,
        e.entityType,
        e.entityId,
        e.action,
        e.actor,
        e.details,
      ]),
    );
    if (result.ok) {
      onToast(`Exported ${filtered.length} audit entries`);
    } else {
      onToast(result.error ?? 'CSV export failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:min-w-[220px] sm:flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              data-global-search="true"
              aria-label="Search audit history"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search record ID, actor, action..."
              className="h-11 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div
            role="group"
            aria-label="Filter by record type"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 flex-nowrap"
          >
            {ENTITY_FILTERS.map((entity) => {
              const active = entityFilter === entity;
              return (
                <button
                  key={entity}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setEntityFilter(entity);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {entity}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => onConfirmResetOpenChange(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset sample data
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 text-xs text-slate-500 tabular-nums sm:px-5">
          <span>
            Showing <strong className="font-semibold text-slate-900">{visibleEvents.length}</strong> of {filtered.length} events (stored locally)
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[36px] px-1 font-medium text-[#1D4ED8] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              No audit events match the active filter
            </p>
            {hasFilters && (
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
              {visibleEvents.map((ev) => {
                const canLink =
                  ev.entityType === 'Change Control' && assessmentIdSet.has(ev.entityId);
                return (
                  <li key={ev.id} className="space-y-1 px-4 py-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{ev.action}</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {formatDateTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">{ev.details}</p>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      {canLink ? (
                        <button
                          type="button"
                          onClick={() => onOpenAssessment(ev.entityId)}
                          className="min-h-[36px] font-mono font-medium text-[#1D4ED8] hover:underline tabular-nums"
                        >
                          {ev.entityId}
                        </button>
                      ) : (
                        <span className="font-mono text-slate-700 tabular-nums">{ev.entityId}</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{ev.entityType}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ev.actor}</span>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-2.5 pl-5 pr-3">Timestamp</th>
                    <th className="py-2.5 px-3">Record</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Details</th>
                    <th className="py-2.5 pl-3 pr-5">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleEvents.map((ev) => (
                    <AuditRow
                      key={ev.id}
                      event={ev}
                      canLink={
                        ev.entityType === 'Change Control' && assessmentIdSet.has(ev.entityId)
                      }
                      onOpenAssessment={onOpenAssessment}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {filtered.length > visibleCount && (
              <div className="border-t border-slate-100 p-3 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                  className="min-h-[44px] rounded-md border border-slate-200 bg-white px-5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Show more ({filtered.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset workspace sample data?"
        description="This restores the default RegPulse releases and change control assessments in local storage. Any custom records you added will be replaced."
        confirmLabel="Reset data"
        destructive
        onCancel={() => onConfirmResetOpenChange(false)}
        onConfirm={() => {
          onConfirmResetOpenChange(false);
          onResetDemoData();
          onToast('Sample workspace data restored');
        }}
      />
    </div>
  );
}
