import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar as CalendarIcon,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  PackageCheck,
} from 'lucide-react';
import type { ChangeControlAssessment, ReleaseItem } from '../types';
import { calculateRpn, formatShortDate, getRiskLevel, isOverdue } from '../utils/risk';

interface CalendarViewProps {
  releases: ReleaseItem[];
  assessments: ChangeControlAssessment[];
  onOpenAssessment: (assessmentId: string) => void;
  onOpenRelease: (releaseId: string) => void;
}

type EventKind = 'release' | 'assessment' | 'action';
type EventFilter = 'all' | EventKind;

interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  kind: EventKind;
  title: string;
  subtitle: string;
  meta: string;
  overdue: boolean;
  highPriority: boolean;
  targetId: string; // releaseId for release, assessmentId for assessment/action
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMonthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

function parseIsoDay(iso: string): Date | null {
  if (!iso || iso.length < 10) return null;
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getDotClass(event: CalendarEvent): string {
  if (event.overdue) return 'bg-[#DC2626]';
  if (event.kind === 'release') return 'bg-[#1D4ED8]';
  if (event.kind === 'assessment') {
    return event.highPriority ? 'bg-[#D97706]' : 'bg-[#15803D]';
  }
  return 'bg-[#64748B]';
}

function getKindLabel(kind: EventKind): string {
  switch (kind) {
    case 'release':
      return 'Release';
    case 'assessment':
      return 'Assessment';
    case 'action':
      return 'Action';
  }
}

export function CalendarView({
  releases,
  assessments,
  onOpenAssessment,
  onOpenRelease,
}: CalendarViewProps) {
  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const allEvents = useMemo<CalendarEvent[]>(() => {
    const items: CalendarEvent[] = [];

    for (const r of releases) {
      if (r.status === 'Archived' || !parseIsoDay(r.effectiveDate)) continue;
      items.push({
        id: `rel-${r.id}`,
        date: r.effectiveDate.slice(0, 10),
        kind: 'release',
        title: r.title,
        subtitle: `${r.id} · ${r.authority}`,
        meta: r.status,
        overdue: false,
        highPriority: r.impact === 'High' || r.impact === 'Critical',
        targetId: r.id,
      });
    }

    for (const a of assessments) {
      if (a.status === 'Closed') continue;
      const riskLevel = getRiskLevel(calculateRpn(a.risk));
      const highPriority = riskLevel === 'High' || riskLevel === 'Critical';

      if (parseIsoDay(a.targetDate)) {
        items.push({
          id: `cc-${a.id}`,
          date: a.targetDate.slice(0, 10),
          kind: 'assessment',
          title: a.title,
          subtitle: `${a.id} · ${a.owner}`,
          meta: `${riskLevel} risk · ${a.status}`,
          overdue: isOverdue(a.targetDate, false),
          highPriority,
          targetId: a.id,
        });
      }

      for (const action of a.checklist) {
        if (action.completed || !parseIsoDay(action.dueDate)) continue;
        items.push({
          id: `act-${a.id}-${action.id}`,
          date: action.dueDate.slice(0, 10),
          kind: 'action',
          title: action.title,
          subtitle: `${a.id} · ${action.owner}`,
          meta: 'Checklist action',
          overdue: isOverdue(action.dueDate, false),
          highPriority,
          targetId: a.id,
        });
      }
    }

    items.sort((x, y) => {
      const dateCmp = x.date.localeCompare(y.date);
      if (dateCmp !== 0) return dateCmp;
      if (x.overdue !== y.overdue) return x.overdue ? -1 : 1;
      return x.title.localeCompare(y.title);
    });

    return items;
  }, [releases, assessments]);

  const initialMonth = useMemo(() => {
    const now = new Date();
    const currentMonthKey = getMonthKey(now.getFullYear(), now.getMonth());
    if (allEvents.some((e) => e.date.startsWith(currentMonthKey))) {
      return { year: now.getFullYear(), month: now.getMonth() };
    }
    const nextUpcoming = allEvents.find((e) => e.date >= todayKey) ?? allEvents[0];
    if (nextUpcoming) {
      const parsed = parseIsoDay(nextUpcoming.date);
      if (parsed) {
        return { year: parsed.getFullYear(), month: parsed.getMonth() };
      }
    }
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [allEvents, todayKey]);

  const [viewYear, setViewYear] = useState(initialMonth.year);
  const [viewMonth, setViewMonth] = useState(initialMonth.month);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [filter, setFilter] = useState<EventFilter>('all');

  const filteredEvents = useMemo(
    () => (filter === 'all' ? allEvents : allEvents.filter((e) => e.kind === filter)),
    [allEvents, filter],
  );

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of filteredEvents) {
      const bucket = map.get(ev.date);
      if (bucket) bucket.push(ev);
      else map.set(ev.date, [ev]);
    }
    return map;
  }, [filteredEvents]);

  const counts = useMemo(() => {
    let release = 0;
    let assessment = 0;
    let action = 0;
    let overdue = 0;
    for (const ev of allEvents) {
      if (ev.kind === 'release') release += 1;
      else if (ev.kind === 'assessment') assessment += 1;
      else action += 1;
      if (ev.overdue) overdue += 1;
    }
    return { all: allEvents.length, release, assessment, action, overdue };
  }, [allEvents]);

  const activeMonthKey = getMonthKey(viewYear, viewMonth);
  const monthLabel = MONTH_FORMATTER.format(new Date(viewYear, viewMonth, 1));

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{ key: string; day: number; inCurrentMonth: boolean }> = [];

    for (let i = startWeekday - 1; i >= 0; i -= 1) {
      const prevDate = new Date(viewYear, viewMonth - 1, daysInPrevMonth - i);
      cells.push({ key: toDateKey(prevDate), day: prevDate.getDate(), inCurrentMonth: false });
    }

    for (let d = 1; d <= daysInMonth; d += 1) {
      const curDate = new Date(viewYear, viewMonth, d);
      cells.push({ key: toDateKey(curDate), day: d, inCurrentMonth: true });
    }

    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const trailing = 7 - remainder;
      for (let d = 1; d <= trailing; d += 1) {
        const nextDate = new Date(viewYear, viewMonth + 1, d);
        cells.push({ key: toDateKey(nextDate), day: d, inCurrentMonth: false });
      }
    }

    return cells;
  }, [viewYear, viewMonth]);

  const monthEvents = useMemo(
    () => filteredEvents.filter((e) => e.date.startsWith(activeMonthKey)),
    [filteredEvents, activeMonthKey],
  );

  const displayedEvents = useMemo(() => {
    if (selectedDay) {
      return eventsByDay.get(selectedDay) ?? [];
    }
    return monthEvents;
  }, [selectedDay, eventsByDay, monthEvents]);

  const goPrevMonth = () => {
    setSelectedDay(null);
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    setSelectedDay(null);
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDay(todayKey);
  };

  const jumpToNextEvent = () => {
    const target = filteredEvents.find((e) => e.date >= todayKey) ?? filteredEvents[0];
    if (!target) return;
    const parsed = parseIsoDay(target.date);
    if (!parsed) return;
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
    setSelectedDay(target.date);
  };

  const handleOpenEvent = (event: CalendarEvent) => {
    if (event.kind === 'release') {
      onOpenRelease(event.targetId);
    } else {
      onOpenAssessment(event.targetId);
    }
  };

  const filterOptions: Array<{ id: EventFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'release', label: 'Releases', count: counts.release },
    { id: 'assessment', label: 'Assessments', count: counts.assessment },
    { id: 'action', label: 'Actions', count: counts.action },
  ];

  return (
    <div className="space-y-5">
      {/* Filter strip */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
          role="group"
          aria-label="Filter calendar items"
        >
          {filterOptions.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(opt.id)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  active
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span>{opt.label}</span>
                <span className="font-mono text-[11px] opacity-80 tabular-nums">{opt.count}</span>
              </button>
            );
          })}
        </div>

        {counts.overdue > 0 && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">{counts.overdue} overdue item{counts.overdue === 1 ? '' : 's'}</span>
          </p>
        )}
      </div>

      {/* Main calendar + agenda split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Month Grid */}
        <section
          aria-label={`Calendar for ${monthLabel}`}
          className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-7"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goToday}
                className="min-h-[40px] rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="flex h-11 w-11 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="flex h-11 w-11 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="mb-1 grid grid-cols-7 gap-1 text-center" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-1 text-[11px] font-medium uppercase tracking-wide text-slate-400"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-1" role="group" aria-label={`Days in ${monthLabel}`}>
            {calendarCells.map((cell) => {
              const dayEvents = eventsByDay.get(cell.key) ?? [];
              const isToday = cell.key === todayKey;
              const isSelected = cell.key === selectedDay;
              const hasOverdue = dayEvents.some((e) => e.overdue);
              const labelText =
                dayEvents.length > 0
                  ? `${formatShortDate(cell.key)}, ${dayEvents.length} item${dayEvents.length === 1 ? '' : 's'}${hasOverdue ? ', includes overdue' : ''}`
                  : formatShortDate(cell.key);

              return (
                <button
                  key={cell.key}
                  type="button"
                  aria-label={labelText}
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (!cell.inCurrentMonth) {
                      const parsed = parseIsoDay(cell.key);
                      if (parsed) {
                        setViewYear(parsed.getFullYear());
                        setViewMonth(parsed.getMonth());
                      }
                    }
                    setSelectedDay((prev) => (prev === cell.key ? null : cell.key));
                  }}
                  className={`flex min-h-[48px] flex-col items-center justify-between rounded-md border p-1.5 transition-colors sm:min-h-[60px] sm:items-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    isSelected
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                      : isToday
                        ? 'border-blue-300 bg-blue-50/40'
                        : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
                  } ${cell.inCurrentMonth ? 'text-slate-900' : 'text-slate-400'}`}
                >
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isToday ? 'font-bold text-[#1D4ED8]' : isSelected ? 'font-semibold text-[#1D4ED8]' : ''
                    }`}
                  >
                    {cell.day}
                  </span>

                  {dayEvents.length > 0 && (
                    <span className="mt-1 flex items-center gap-0.5 sm:gap-1" aria-hidden="true">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <span
                          key={ev.id}
                          className={`h-1.5 w-1.5 rounded-full ${getDotClass(ev)}`}
                        />
                      ))}
                      {dayEvents.length > 3 && (
                        <span className="hidden font-mono text-[10px] leading-none text-slate-500 sm:inline">
                          +{dayEvents.length - 3}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#1D4ED8]" aria-hidden="true" />
              Release effective
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#15803D]" aria-hidden="true" />
              Assessment target
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" aria-hidden="true" />
              High/Critical target
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#64748B]" aria-hidden="true" />
              Checklist action
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#DC2626]" aria-hidden="true" />
              Overdue
            </span>
          </div>
        </section>

        {/* Agenda list */}
        <section
          aria-label={selectedDay ? `Schedule for ${formatShortDate(selectedDay)}` : `Schedule for ${monthLabel}`}
          className="flex flex-col rounded-lg border border-slate-200 bg-white lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-slate-900">
                {selectedDay ? formatShortDate(selectedDay) : monthLabel}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {displayedEvents.length} scheduled item{displayedEvents.length === 1 ? '' : 's'}
              </p>
            </div>
            {selectedDay && (
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="min-h-[40px] shrink-0 rounded-md px-2.5 text-xs font-medium text-[#1D4ED8] hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                Show month
              </button>
            )}
          </div>

          {displayedEvents.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
              <CalendarIcon className="mb-3 h-7 w-7 text-slate-300" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-800">
                {selectedDay ? 'No items due on this date' : `No scheduled items in ${monthLabel}`}
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                {filteredEvents.length > 0
                  ? 'Try another month or clear the active filter.'
                  : 'Active release effective dates, assessment targets, and open checklist due dates appear here automatically.'}
              </p>
              {filteredEvents.length > 0 && (
                <button
                  type="button"
                  onClick={jumpToNextEvent}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Jump to next scheduled item
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {displayedEvents.map((ev) => {
                const KindIcon =
                  ev.kind === 'release'
                    ? PackageCheck
                    : ev.kind === 'assessment'
                      ? ClipboardCheck
                      : CheckSquare;
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => handleOpenEvent(ev)}
                      className="flex min-h-[64px] w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 sm:px-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700"
                    >
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${getDotClass(ev)}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                            <KindIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {getKindLabel(ev.kind)}
                          </span>
                          <span className="font-mono tabular-nums">{formatShortDate(ev.date)}</span>
                          {ev.overdue && (
                            <span className="font-semibold text-[#B91C1C]">Overdue</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm font-medium leading-snug text-slate-900">
                          {ev.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {ev.subtitle} · {ev.meta}
                        </p>
                      </div>
                      <ArrowRight
                        className="mt-1 h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
