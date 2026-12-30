import { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { ChangeControlAssessment, ReleaseItem } from '../types';
import {
  calculateRpn,
  formatShortDate,
  getImpactTextClass,
  getRiskLevel,
  getStatusTextClass,
  isOverdue,
} from '../utils/risk';

interface OverviewViewProps {
  releases: ReleaseItem[];
  assessments: ChangeControlAssessment[];
  onOpenAssessment: (assessmentId: string) => void;
  onStartAssessmentFromRelease: (release: ReleaseItem) => void;
  onNavigateTab: (tab: 'releases' | 'change-control' | 'history') => void;
}

const RISK_BAR_COLORS: Record<string, string> = {
  Low: 'bg-[#64748B]',
  Medium: 'bg-[#1D4ED8]',
  High: 'bg-[#D97706]',
  Critical: 'bg-[#DC2626]',
};

export function OverviewView({
  releases,
  assessments,
  onOpenAssessment,
  onStartAssessmentFromRelease,
  onNavigateTab,
}: OverviewViewProps) {
  const metrics = useMemo(() => {
    const activeReleases = releases.filter((r) => r.status !== 'Archived').length;
    const newReleases = releases.filter((r) => r.status === 'New').length;
    const openAssessments = assessments.filter((a) => a.status !== 'Closed');
    const underReviewCount = assessments.filter((a) => a.status === 'Under Review').length;
    const highRiskOpen = openAssessments.filter((a) => {
      const level = getRiskLevel(calculateRpn(a.risk));
      return level === 'High' || level === 'Critical';
    }).length;

    let pendingActions = 0;
    let overdueActions = 0;
    for (const a of openAssessments) {
      for (const item of a.checklist) {
        if (!item.completed) {
          pendingActions += 1;
          if (isOverdue(item.dueDate, false)) overdueActions += 1;
        }
      }
    }

    const riskBuckets = { Low: 0, Medium: 0, High: 0, Critical: 0 };
    const statusBuckets: Record<string, number> = {
      Draft: 0,
      'Under Review': 0,
      Approved: 0,
      Deferred: 0,
      Closed: 0,
    };

    for (const a of assessments) {
      riskBuckets[getRiskLevel(calculateRpn(a.risk))] += 1;
      statusBuckets[a.status] = (statusBuckets[a.status] ?? 0) + 1;
    }

    const riskData = [
      { name: 'Low', count: riskBuckets.Low },
      { name: 'Medium', count: riskBuckets.Medium },
      { name: 'High', count: riskBuckets.High },
      { name: 'Critical', count: riskBuckets.Critical },
    ];
    const statusData = Object.entries(statusBuckets).map(([name, count]) => ({ name, count }));

    return {
      activeReleases,
      newReleases,
      openCount: openAssessments.length,
      underReviewCount,
      highRiskOpen,
      pendingActions,
      overdueActions,
      riskData,
      maxRisk: Math.max(1, ...riskData.map((d) => d.count)),
      statusData,
      maxStatus: Math.max(1, ...statusData.map((d) => d.count)),
    };
  }, [releases, assessments]);

  const priorityAssessments = useMemo(() => {
    return assessments
      .filter((a) => a.status !== 'Closed')
      .map((a) => ({
        assessment: a,
        rpn: calculateRpn(a.risk),
        done: a.checklist.filter((c) => c.completed).length,
        total: a.checklist.length,
      }))
      .sort((a, b) => b.rpn - a.rpn)
      .slice(0, 5);
  }, [assessments]);

  const pendingReleases = useMemo(() => {
    const linkedIds = new Set(
      assessments.map((a) => a.linkedReleaseId).filter((id): id is string => Boolean(id)),
    );
    return releases
      .filter((r) => r.status !== 'Archived')
      .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
      .slice(0, 5)
      .map((r) => ({ release: r, hasAssessment: linkedIds.has(r.id) }));
  }, [releases, assessments]);

  return (
    <div className="space-y-6">
      {/* 4-column flat hairline KPI strip */}
      <section aria-label="Workspace summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Active releases</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.activeReleases}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.newReleases} awaiting triage
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Open change controls</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.openCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.underReviewCount} under review
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">High or critical RPN</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.highRiskOpen}
          </p>
          <p className="mt-1 text-xs text-slate-500">RPN threshold 46 or higher</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Open action items</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.pendingActions}
          </p>
          <p className={`mt-1 text-xs tabular-nums ${metrics.overdueActions > 0 ? 'font-medium text-[#B91C1C]' : 'text-slate-500'}`}>
            {metrics.overdueActions > 0 ? `${metrics.overdueActions} past due date` : 'All within due dates'}
          </p>
        </div>
      </section>

      {/* Lightweight, accessible distribution charts (zero chart library overhead) */}
      <section className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Change control risk profile
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                FMEA risk priority bands across all assessments
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('change-control')}
              className="inline-flex min-h-[44px] items-center px-2 text-xs font-medium text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              Open register
            </button>
          </div>

          <div
            role="list"
            aria-label="Assessments grouped by risk band"
            className="mt-5 grid h-[176px] grid-cols-4 items-end gap-3 border-b border-slate-200 px-1 pb-0.5 sm:gap-5 sm:px-3"
          >
            {metrics.riskData.map((entry) => {
              const pct = entry.count > 0 ? Math.max(12, Math.round((entry.count / metrics.maxRisk) * 100)) : 0;
              return (
                <div
                  key={entry.name}
                  role="listitem"
                  aria-label={`${entry.name}: ${entry.count} ${entry.count === 1 ? 'assessment' : 'assessments'}`}
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                >
                  <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                    {entry.count}
                  </span>
                  <div className="flex w-full flex-1 items-end justify-center">
                    <div
                      className={`w-full max-w-[52px] rounded-t transition-[height] duration-200 ${
                        RISK_BAR_COLORS[entry.name] ?? 'bg-slate-500'
                      }`}
                      style={{ height: entry.count === 0 ? '2px' : `${pct}%`, opacity: entry.count === 0 ? 0.2 : 1 }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-3 px-1 text-center text-xs text-slate-600 sm:gap-5 sm:px-3">
            {metrics.riskData.map((entry) => (
              <span key={entry.name} className="truncate">
                {entry.name}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Workflow stage breakdown
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Current distribution by approval status
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {assessments.length} total
            </span>
          </div>

          <ul
            aria-label="Assessments grouped by workflow status"
            className="mt-5 space-y-3"
          >
            {metrics.statusData.map((entry) => {
              const pct = entry.count > 0 ? Math.max(6, Math.round((entry.count / metrics.maxStatus) * 100)) : 0;
              return (
                <li
                  key={entry.name}
                  className="grid grid-cols-[100px_1fr_28px] items-center gap-3 text-xs sm:grid-cols-[112px_1fr_32px]"
                >
                  <span className="truncate text-slate-700">{entry.name}</span>
                  <div className="h-5 w-full overflow-hidden rounded bg-slate-100" aria-hidden="true">
                    <div
                      className="h-full rounded bg-[#0F172A] transition-[width] duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-right font-mono font-medium text-slate-900 tabular-nums">
                    {entry.count}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Priority Queue & Upcoming Effective Dates */}
      <section className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-2.5">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Priority change control queue
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('change-control')}
              className="inline-flex min-h-[44px] items-center gap-1 px-2 text-xs font-medium text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              View all
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {priorityAssessments.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No open change control assessments. Create one in the Change Control tab.
            </div>
          ) : (
            <>
              {/* Mobile card list */}
              <ul className="divide-y divide-slate-100 md:hidden">
                {priorityAssessments.map(({ assessment, rpn, done, total }) => {
                  const level = getRiskLevel(rpn);
                  return (
                    <li key={assessment.id}>
                      <button
                        type="button"
                        onClick={() => onOpenAssessment(assessment.id)}
                        className="flex min-h-[56px] w-full flex-col gap-1 px-5 py-3 text-left transition-colors active:bg-slate-50"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-medium text-slate-600 tabular-nums">
                            {assessment.id}
                          </span>
                          <span className={`font-mono tabular-nums ${getImpactTextClass(level)}`}>
                            {rpn} · {level}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-900">{assessment.title}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          <span className={getStatusTextClass(assessment.status)}>{assessment.status}</span>
                          <span aria-hidden="true"> · </span>
                          <span>Actions {done}/{total}</span>
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pl-5 pr-3">ID</th>
                      <th className="py-2.5 px-3">Assessment</th>
                      <th className="py-2.5 px-3 text-right">RPN</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pl-3 pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {priorityAssessments.map(({ assessment, rpn, done, total }) => {
                      const level = getRiskLevel(rpn);
                      return (
                        <tr
                          key={assessment.id}
                          onClick={() => onOpenAssessment(assessment.id)}
                          className="h-11 cursor-pointer transition-colors hover:bg-slate-50"
                        >
                          <td className="py-2.5 pl-5 pr-3 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                            {assessment.id}
                          </td>
                          <td className="max-w-[260px] truncate py-2.5 px-3 font-medium text-slate-900">
                            {assessment.title}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-mono text-xs whitespace-nowrap tabular-nums ${getImpactTextClass(level)}`}>
                            {rpn} · {level}
                          </td>
                          <td className={`py-2.5 px-3 text-xs whitespace-nowrap ${getStatusTextClass(assessment.status)}`}>
                            {assessment.status}
                          </td>
                          <td className="py-2.5 pl-3 pr-5 text-right font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                            {done}/{total}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-2.5">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Upcoming effective dates
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('releases')}
              className="inline-flex min-h-[44px] items-center gap-1 px-2 text-xs font-medium text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              All releases
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {pendingReleases.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No active releases scheduled. All releases are currently archived.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pendingReleases.map(({ release, hasAssessment }) => (
                <li
                  key={release.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{release.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono">{release.version}</span>
                      <span aria-hidden="true"> · </span>
                      <span>Due {formatShortDate(release.effectiveDate)}</span>
                      <span aria-hidden="true"> · </span>
                      <span className={getImpactTextClass(release.impact)}>{release.impact}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartAssessmentFromRelease(release)}
                    className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
                  >
                    {hasAssessment ? 'Add CC' : 'Assess'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
