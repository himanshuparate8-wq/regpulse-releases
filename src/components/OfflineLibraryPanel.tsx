import { useEffect, useRef } from 'react';
import { Bookmark, BookOpen, CheckCircle2, Plus, X } from 'lucide-react';
import type { RegulatoryLibraryEntry } from '../utils/knowledge';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { getImpactTextClass } from '../utils/risk';

interface OfflineLibraryPanelProps {
  entries: RegulatoryLibraryEntry[];
  totalCount: number;
  selectedEntryId: string | null;
  onSelectEntryId: (id: string | null) => void;
  bookmarkedIds: Set<string>;
  onToggleBookmark: (id: string) => void;
  onImportToReleases: (entry: RegulatoryLibraryEntry) => void;
  hasFilters: boolean;
  onResetFilters: () => void;
}

export function OfflineLibraryPanel({
  entries,
  totalCount,
  selectedEntryId,
  onSelectEntryId,
  bookmarkedIds,
  onToggleBookmark,
  onImportToReleases,
  hasFilters,
  onResetFilters,
}: OfflineLibraryPanelProps) {
  const selected = entries.find((e) => e.id === selectedEntryId) ?? null;
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useBodyScrollLock(Boolean(selected));

  useEffect(() => {
    if (!selected) return;
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onSelectEntryId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      prev?.focus?.();
    };
  }, [selected, onSelectEntryId]);

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 text-xs text-slate-500 sm:px-5">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <BookOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          Showing <strong className="font-semibold text-slate-900">{entries.length}</strong> of{' '}
          {totalCount} offline standards
        </span>
        {hasFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="min-h-[36px] px-1 font-medium text-[#1D4ED8] hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No offline standards match</p>
          <p className="mt-1 text-xs text-slate-500">
            Adjust your search query or clear the active filters to browse all {totalCount}{' '}
            bundled references.
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-2 md:divide-y-0 md:gap-px md:bg-slate-100">
          {entries.map((entry) => {
            const bookmarked = bookmarkedIds.has(entry.id);
            return (
              <li key={entry.id} className="flex flex-col bg-white">
                <div className="flex flex-1 items-start justify-between gap-2 p-4 sm:p-5">
                  <button
                    type="button"
                    onClick={() => onSelectEntryId(entry.id)}
                    className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-mono font-semibold text-[#1D4ED8]">{entry.code}</span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className={getImpactTextClass(entry.impact)}>{entry.impact}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold leading-snug text-slate-900">
                      {entry.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                      {entry.summary}
                    </p>
                    <p className="mt-2.5 text-[11px] text-slate-500">
                      {entry.authority} · {entry.country} · {entry.topic} · {entry.lifecycle}
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label={bookmarked ? `Remove bookmark for ${entry.code}` : `Bookmark ${entry.code}`}
                    aria-pressed={bookmarked}
                    onClick={() => onToggleBookmark(entry.id)}
                    className={`-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                      bookmarked ? 'text-[#1D4ED8]' : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <Bookmark className="h-4 w-4" fill={bookmarked ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
          onClick={() => onSelectEntryId(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-detail-heading"
            className="animate-panel-in safe-top safe-bottom flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="font-mono text-xs font-medium text-[#1D4ED8]">
                  {selected.code} · Offline reference
                </p>
                <h2
                  id="library-detail-heading"
                  className="mt-1 font-display text-base font-semibold leading-snug text-slate-900"
                >
                  {selected.title}
                </h2>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  aria-label={
                    bookmarkedIds.has(selected.id)
                      ? `Remove bookmark for ${selected.code}`
                      : `Bookmark ${selected.code}`
                  }
                  aria-pressed={bookmarkedIds.has(selected.id)}
                  onClick={() => onToggleBookmark(selected.id)}
                  className={`flex h-11 w-11 items-center justify-center rounded-md hover:bg-slate-100 ${
                    bookmarkedIds.has(selected.id) ? 'text-[#1D4ED8]' : 'text-slate-500'
                  }`}
                >
                  <Bookmark
                    className="h-4 w-4"
                    fill={bookmarkedIds.has(selected.id) ? 'currentColor' : 'none'}
                  />
                </button>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => onSelectEntryId(null)}
                  aria-label="Close reference panel"
                  className="-mr-2 flex h-11 w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500">Authority</span>
                  <p className="mt-1 font-medium text-slate-900">{selected.authority}</p>
                </div>
                <div>
                  <span className="text-slate-500">Country / Region</span>
                  <p className="mt-1 font-medium text-slate-900">{selected.country}</p>
                </div>
                <div>
                  <span className="text-slate-500">Topic</span>
                  <p className="mt-1 font-medium text-slate-900">{selected.topic}</p>
                </div>
                <div>
                  <span className="text-slate-500">Product lifecycle</span>
                  <p className="mt-1 font-medium text-slate-900">{selected.lifecycle}</p>
                </div>
                <div>
                  <span className="text-slate-500">Typical impact</span>
                  <p className={`mt-1 ${getImpactTextClass(selected.impact)}`}>{selected.impact}</p>
                </div>
                <div>
                  <span className="text-slate-500">Reference status</span>
                  <p className="mt-1 font-medium text-slate-900">{selected.effectiveRef}</p>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-900">Overview</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{selected.summary}</p>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-900">Key requirements</h3>
                <ul className="mt-2 space-y-2">
                  {selected.keyRequirements.map((req) => (
                    <li key={req} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]"
                        aria-hidden="true"
                      />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="border-t border-slate-100 pt-3 font-mono text-xs text-slate-500">
                Source: {selected.sourceRef}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 sm:px-6 sm:py-3.5">
              <button
                type="button"
                onClick={() => onSelectEntryId(null)}
                className="min-h-[44px] rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selected;
                  onSelectEntryId(null);
                  onImportToReleases(target);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Track as mandate
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
