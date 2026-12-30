import { useEffect, useRef, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { AVAILABLE_DEPARTMENTS, AVAILABLE_SYSTEMS } from '../data/seed';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type {
  ActionItem,
  ChangeCategory,
  ChangeControlAssessment,
  ChangeStatus,
  ReleaseItem,
  RiskMatrix,
} from '../types';
import {
  DETECTABILITY_LABELS,
  LIKELIHOOD_LABELS,
  SEVERITY_LABELS,
  calculateRpn,
  formatDateTime,
  formatShortDate,
  getImpactTextClass,
  getRiskLevel,
  getStatusTextClass,
  isOverdue,
} from '../utils/risk';
import { ConfirmDialog } from './ConfirmDialog';

type PanelTab = 'details' | 'risk' | 'checklist' | 'approvals';

interface AssessmentDetailPanelProps {
  assessment: ChangeControlAssessment;
  releases: ReleaseItem[];
  currentUser: string;
  confirmDeleteOpen: boolean;
  onConfirmDeleteOpenChange: (open: boolean) => void;
  onClose: () => void;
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
  onToast: (msg: string) => void;
}

const NEXT_STATUS_OPTIONS: Record<ChangeStatus, ChangeStatus[]> = {
  Draft: ['Under Review', 'Deferred'],
  'Under Review': ['Approved', 'Draft', 'Deferred'],
  Approved: ['Closed', 'Under Review'],
  Deferred: ['Draft', 'Under Review', 'Closed'],
  Closed: ['Draft'],
};

export function AssessmentDetailPanel({
  assessment,
  releases,
  currentUser,
  confirmDeleteOpen,
  onConfirmDeleteOpenChange,
  onClose,
  onUpdate,
  onTransitionStatus,
  onAddChecklistItem,
  onToggleChecklistItem,
  onDeleteChecklistItem,
  onDelete,
  onToast,
}: AssessmentDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('details');
  const [draft, setDraft] = useState(assessment);
  const [detailsError, setDetailsError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskOwner, setNewTaskOwner] = useState(currentUser);
  const [newTaskDue, setNewTaskDue] = useState(assessment.targetDate || '2027-01-30');
  const [taskError, setTaskError] = useState('');

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useBodyScrollLock(true);

  // Reset form draft ONLY when switching to a different assessment ID so live Risk Matrix
  // updates never wipe out unsaved edits inside the Details & Scope tab.
  useEffect(() => {
    setDraft(assessment);
    setDetailsError('');
    setTaskError('');
    setStatusNote('');
    setNewTaskDue(assessment.targetDate || '2027-01-30');
  }, [assessment.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    return () => {
      previousFocusRef.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmDeleteOpen) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, confirmDeleteOpen]);

  const linkedRelease = releases.find((r) => r.id === draft.linkedReleaseId) ?? null;
  const rpn = calculateRpn(assessment.risk);
  const riskLevel = getRiskLevel(rpn);
  const doneCount = assessment.checklist.filter((c) => c.completed).length;
  const totalCount = assessment.checklist.length;
  const completionPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const isDetailsDirty =
    draft.title !== assessment.title ||
    draft.category !== assessment.category ||
    draft.owner !== assessment.owner ||
    draft.reviewer !== assessment.reviewer ||
    draft.targetDate !== assessment.targetDate ||
    draft.gxpRelevant !== assessment.gxpRelevant ||
    draft.scopeSummary !== assessment.scopeSummary ||
    draft.justification !== assessment.justification ||
    draft.validationPlan !== assessment.validationPlan ||
    draft.rollbackPlan !== assessment.rollbackPlan ||
    draft.linkedReleaseId !== assessment.linkedReleaseId ||
    JSON.stringify(draft.departments) !== JSON.stringify(assessment.departments) ||
    JSON.stringify(draft.affectedSystems) !== JSON.stringify(assessment.affectedSystems);

  const handleSaveDetails = () => {
    if (!draft.title.trim()) {
      setDetailsError('Assessment title cannot be empty.');
      return;
    }
    setDetailsError('');
    onUpdate(
      assessment.id,
      {
        title: draft.title.trim(),
        category: draft.category,
        owner: draft.owner.trim() || assessment.owner,
        reviewer: draft.reviewer.trim() || assessment.reviewer,
        targetDate: draft.targetDate,
        gxpRelevant: draft.gxpRelevant,
        linkedReleaseId: draft.linkedReleaseId || null,
        departments: draft.departments,
        affectedSystems: draft.affectedSystems,
        scopeSummary: draft.scopeSummary.trim(),
        justification: draft.justification.trim(),
        validationPlan: draft.validationPlan.trim(),
        rollbackPlan: draft.rollbackPlan.trim(),
      },
      `Saved updated scope and metadata for ${assessment.id}.`,
    );
    onToast(`Saved changes to ${assessment.id}`);
  };

  const handleRiskChange = (key: keyof RiskMatrix, value: number) => {
    onUpdate(assessment.id, { risk: { ...assessment.risk, [key]: value } });
  };

  const handleAddAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) {
      setTaskError('Enter an action description before adding.');
      return;
    }
    setTaskError('');
    onAddChecklistItem(assessment.id, {
      title: newTaskTitle.trim(),
      owner: newTaskOwner.trim() || currentUser,
      dueDate: newTaskDue,
    });
    setNewTaskTitle('');
    onToast('Added action item');
  };

  const toggleMulti = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/30"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cc-detail-heading"
        className="animate-panel-in safe-top safe-bottom flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-slate-200 px-5 pt-4 pb-0 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                <span className="font-mono font-medium text-slate-700">{assessment.id}</span>
                <span aria-hidden="true">·</span>
                <span>{assessment.category}</span>
                <span aria-hidden="true">·</span>
                <span className={getStatusTextClass(assessment.status)}>{assessment.status}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-mono tabular-nums ${getImpactTextClass(riskLevel)}`}>
                  RPN {rpn} ({riskLevel})
                </span>
              </div>
              <h2
                id="cc-detail-heading"
                className="mt-1 font-display text-base font-semibold leading-snug text-slate-900"
              >
                {assessment.title}
              </h2>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close assessment panel"
              className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Sub-navigation tabs */}
          <div
            role="tablist"
            aria-label="Assessment sections"
            className="mt-3 flex items-center gap-4 overflow-x-auto text-xs font-medium sm:gap-5"
          >
            {[
              { id: 'details' as const, label: 'Details & Scope' },
              { id: 'risk' as const, label: `Risk Matrix (${rpn})` },
              { id: 'checklist' as const, label: `Actions (${doneCount}/${totalCount})` },
              { id: 'approvals' as const, label: `Approvals (${assessment.approvals.length})` },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  aria-controls={`cc-tabpanel-${tab.id}`}
                  id={`cc-tab-${tab.id}`}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] border-b-2 px-0.5 py-2.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    active
                      ? 'border-[#1D4ED8] text-[#1D4ED8]'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable body */}
        <div
          role="tabpanel"
          id={`cc-tabpanel-${activeTab}`}
          aria-labelledby={`cc-tab-${activeTab}`}
          className="flex-1 overflow-y-auto px-5 py-5 sm:px-6"
        >
          {activeTab === 'details' && (
            <div className="space-y-5">
              {detailsError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  {detailsError}
                </div>
              )}

              <div>
                <label htmlFor="detail-title" className="text-xs font-medium text-slate-700">
                  Assessment title *
                </label>
                <input
                  id="detail-title"
                  type="text"
                  value={draft.title}
                  onChange={(e) => {
                    setDraft((d) => ({ ...d, title: e.target.value }));
                    if (detailsError && e.target.value.trim()) setDetailsError('');
                  }}
                  className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="detail-category" className="text-xs font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    id="detail-category"
                    value={draft.category}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, category: e.target.value as ChangeCategory }))
                    }
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value="Major">Major</option>
                    <option value="Minor">Minor</option>
                    <option value="Administrative">Administrative</option>
                    <option value="Emergency">Emergency</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="detail-owner" className="text-xs font-medium text-slate-700">
                    Owner
                  </label>
                  <input
                    id="detail-owner"
                    type="text"
                    value={draft.owner}
                    onChange={(e) => setDraft((d) => ({ ...d, owner: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="detail-reviewer" className="text-xs font-medium text-slate-700">
                    Reviewer
                  </label>
                  <input
                    id="detail-reviewer"
                    type="text"
                    value={draft.reviewer}
                    onChange={(e) => setDraft((d) => ({ ...d, reviewer: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="detail-release" className="text-xs font-medium text-slate-700">
                    Linked release
                  </label>
                  <select
                    id="detail-release"
                    value={draft.linkedReleaseId ?? ''}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, linkedReleaseId: e.target.value || null }))
                    }
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value="">Standalone (no linked release)</option>
                    {releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.version} — {r.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="detail-target-date" className="text-xs font-medium text-slate-700">
                    Target effective date
                  </label>
                  <input
                    id="detail-target-date"
                    type="date"
                    value={draft.targetDate}
                    onChange={(e) => setDraft((d) => ({ ...d, targetDate: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              {linkedRelease && (
                <p className="text-xs text-slate-500">
                  Linked reference: <span className="font-mono text-slate-700">{linkedRelease.id}</span> · {linkedRelease.authority} · Effective {formatShortDate(linkedRelease.effectiveDate)}
                </p>
              )}

              <fieldset>
                <legend className="text-xs font-medium text-slate-700">Affected departments</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {AVAILABLE_DEPARTMENTS.map((dept) => {
                    const active = draft.departments.includes(dept);
                    return (
                      <button
                        key={dept}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((d) => ({ ...d, departments: toggleMulti(d.departments, dept) }))
                        }
                        className={`min-h-[40px] rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                          active
                            ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {dept}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-xs font-medium text-slate-700">Affected systems</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {AVAILABLE_SYSTEMS.map((sys) => {
                    const active = draft.affectedSystems.includes(sys);
                    return (
                      <button
                        key={sys}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            affectedSystems: toggleMulti(d.affectedSystems, sys),
                          }))
                        }
                        className={`min-h-[40px] rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {sys}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.gxpRelevant}
                  onChange={(e) => setDraft((d) => ({ ...d, gxpRelevant: e.target.checked }))}
                  className="h-5 w-5 rounded border-slate-300 accent-[#1D4ED8]"
                />
                GxP / regulated record impact applies
              </label>

              <div>
                <label htmlFor="detail-scope" className="text-xs font-medium text-slate-700">
                  Scope summary
                </label>
                <textarea
                  id="detail-scope"
                  rows={3}
                  value={draft.scopeSummary}
                  onChange={(e) => setDraft((d) => ({ ...d, scopeSummary: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm leading-relaxed focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="detail-justification" className="text-xs font-medium text-slate-700">
                  Justification
                </label>
                <textarea
                  id="detail-justification"
                  rows={2}
                  value={draft.justification}
                  onChange={(e) => setDraft((d) => ({ ...d, justification: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm leading-relaxed focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="detail-validation" className="text-xs font-medium text-slate-700">
                    Validation & testing plan
                  </label>
                  <textarea
                    id="detail-validation"
                    rows={3}
                    value={draft.validationPlan}
                    onChange={(e) => setDraft((d) => ({ ...d, validationPlan: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm leading-relaxed focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="detail-rollback" className="text-xs font-medium text-slate-700">
                    Rollback plan
                  </label>
                  <textarea
                    id="detail-rollback"
                    rows={3}
                    value={draft.rollbackPlan}
                    onChange={(e) => setDraft((d) => ({ ...d, rollbackPlan: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm leading-relaxed focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'risk' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">Calculated Risk Priority Number (FMEA)</p>
                  <p className="mt-1 flex items-baseline gap-2.5 font-mono">
                    <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
                      {rpn}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">/ 125</span>
                    <span className={`font-sans text-sm ${getImpactTextClass(riskLevel)}`}>
                      {riskLevel} risk
                    </span>
                  </p>
                </div>
                <div className="font-mono text-xs text-slate-500 tabular-nums">
                  S({assessment.risk.severity}) × L({assessment.risk.likelihood}) × D({assessment.risk.detectability})
                </div>
              </div>

              {(
                [
                  {
                    key: 'severity' as const,
                    title: 'Severity',
                    value: assessment.risk.severity,
                    labels: SEVERITY_LABELS,
                  },
                  {
                    key: 'likelihood' as const,
                    title: 'Likelihood',
                    value: assessment.risk.likelihood,
                    labels: LIKELIHOOD_LABELS,
                  },
                  {
                    key: 'detectability' as const,
                    title: 'Detectability (higher = harder to catch)',
                    value: assessment.risk.detectability,
                    labels: DETECTABILITY_LABELS,
                  },
                ] as const
              ).map((dim) => (
                <fieldset key={dim.key} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <legend className="font-semibold text-slate-900">{dim.title}</legend>
                    <span className="font-mono text-slate-600 tabular-nums">Score {dim.value} / 5</span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map((rating) => {
                      const active = dim.value === rating;
                      return (
                        <button
                          key={rating}
                          type="button"
                          aria-pressed={active}
                          aria-label={`${dim.title} ${rating} of 5`}
                          onClick={() => handleRiskChange(dim.key, rating)}
                          className={`min-h-[44px] rounded-md border font-mono text-sm font-medium transition-colors tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                            active
                              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {rating}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-600">{dim.labels[dim.value]}</p>
                </fieldset>
              ))}

              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-xs font-semibold text-slate-900">Scoring thresholds</h3>
                <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-600 sm:grid-cols-4">
                  <span className="tabular-nums">
                    <strong className="font-semibold text-[#475569]">Low</strong> · 1–18
                  </span>
                  <span className="tabular-nums">
                    <strong className="font-semibold text-[#1D4ED8]">Medium</strong> · 19–45
                  </span>
                  <span className="tabular-nums">
                    <strong className="font-semibold text-[#B45309]">High</strong> · 46–75
                  </span>
                  <span className="tabular-nums">
                    <strong className="font-semibold text-[#B91C1C]">Critical</strong> · 76–125
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'checklist' && (
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Action completion</span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {doneCount} of {totalCount} complete ({completionPct}%)
                  </span>
                </div>
                <div
                  className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-valuenow={completionPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Action item completion"
                >
                  <div
                    className="h-full bg-[#1D4ED8] transition-all duration-200"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
              </div>

              <form onSubmit={handleAddAction} className="grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12">
                {taskError && (
                  <p role="alert" className="text-xs font-medium text-red-700 sm:col-span-12">
                    {taskError}
                  </p>
                )}
                <div className="sm:col-span-6">
                  <label htmlFor="new-action-title" className="sr-only">
                    Action item description
                  </label>
                  <input
                    id="new-action-title"
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => {
                      setNewTaskTitle(e.target.value);
                      if (taskError && e.target.value.trim()) setTaskError('');
                    }}
                    placeholder="Add verification or CAPA action item..."
                    className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="new-action-owner" className="sr-only">
                    Action owner
                  </label>
                  <input
                    id="new-action-owner"
                    type="text"
                    value={newTaskOwner}
                    onChange={(e) => setNewTaskOwner(e.target.value)}
                    placeholder="Owner"
                    className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-xs focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="new-action-due" className="sr-only">
                    Action due date
                  </label>
                  <input
                    id="new-action-due"
                    type="date"
                    value={newTaskDue}
                    onChange={(e) => setNewTaskDue(e.target.value)}
                    className="h-11 w-full rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end sm:col-span-12">
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    Add action
                  </button>
                </div>
              </form>

              {assessment.checklist.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No action items added yet. Log required QA, engineering, or documentation tasks above.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {assessment.checklist.map((item) => {
                    const overdue = isOverdue(item.dueDate, item.completed);
                    return (
                      <li key={item.id} className="flex items-center gap-1 px-2 py-2 hover:bg-slate-50">
                        <button
                          type="button"
                          onClick={() => onToggleChecklistItem(assessment.id, item.id)}
                          aria-label={item.completed ? `Mark "${item.title}" incomplete` : `Mark "${item.title}" complete`}
                          aria-pressed={item.completed}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                        >
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                              item.completed
                                ? 'border-[#15803D] bg-[#15803D] text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {item.completed && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                        <div className="min-w-0 flex-1 py-1">
                          <p
                            className={`text-sm ${
                              item.completed ? 'text-slate-400 line-through' : 'font-medium text-slate-900'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            <span>{item.owner}</span>
                            <span aria-hidden="true"> · </span>
                            <span className={overdue ? 'font-medium text-[#B91C1C]' : ''}>
                              Due {formatShortDate(item.dueDate)}{overdue ? ' (overdue)' : ''}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteChecklistItem(assessment.id, item.id)}
                          aria-label={`Delete action "${item.title}"`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-[#B91C1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'approvals' && (
            <div className="space-y-6">
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="approval-status-note" className="font-semibold text-slate-900">
                    Workflow transition
                  </label>
                  <span className={getStatusTextClass(assessment.status)}>
                    Current: {assessment.status}
                  </span>
                </div>
                <textarea
                  id="approval-status-note"
                  rows={2}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional reviewer rationale or sign-off note..."
                  className="w-full rounded-md border border-slate-200 bg-white p-2.5 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  {NEXT_STATUS_OPTIONS[assessment.status].map((next) => (
                    <button
                      key={next}
                      type="button"
                      onClick={() => {
                        onTransitionStatus(assessment.id, next, statusNote);
                        setStatusNote('');
                        onToast(`${assessment.id} moved to ${next}`);
                      }}
                      className={`min-h-[44px] rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        next === 'Approved' || next === 'Under Review' || next === 'Closed'
                          ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Move to {next}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900">Recorded trail</h3>
                <ol className="mt-3 divide-y divide-slate-100 border-t border-slate-200">
                  {assessment.approvals.map((entry) => (
                    <li key={entry.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900">{entry.action}</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {formatDateTime(entry.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{entry.note}</p>
                      <p className="mt-1 text-xs text-slate-500">By {entry.actor}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3 sm:px-6 sm:py-3.5">
          <button
            type="button"
            onClick={() => onConfirmDeleteOpenChange(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            {activeTab === 'details' && (
              <button
                type="button"
                disabled={!isDetailsDirty}
                onClick={handleSaveDetails}
                className="min-h-[44px] rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Save changes
              </button>
            )}
          </div>
        </div>
      </aside>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete ${assessment.id}?`}
        description="This removes the change control assessment and its checklist permanently from your local workspace. An audit log entry will record the deletion."
        confirmLabel="Delete assessment"
        destructive
        onCancel={() => onConfirmDeleteOpenChange(false)}
        onConfirm={() => {
          onConfirmDeleteOpenChange(false);
          onDelete(assessment.id);
          onClose();
          onToast(`Deleted ${assessment.id}`);
        }}
      />
    </div>
  );
}
