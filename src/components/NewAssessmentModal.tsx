import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AVAILABLE_DEPARTMENTS, AVAILABLE_SYSTEMS } from '../data/seed';
import type { NewAssessmentInput } from '../hooks/useAppState';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { ChangeCategory, ReleaseItem } from '../types';
import { calculateRpn, getImpactTextClass, getRiskLevel } from '../utils/risk';

interface NewAssessmentModalProps {
  open: boolean;
  initialRelease: ReleaseItem | null;
  releases: ReleaseItem[];
  currentUser: string;
  onClose: () => void;
  onCreate: (input: NewAssessmentInput) => void;
}

export function NewAssessmentModal({
  open,
  initialRelease,
  releases,
  currentUser,
  onClose,
  onCreate,
}: NewAssessmentModalProps) {
  const [title, setTitle] = useState('');
  const [linkedReleaseId, setLinkedReleaseId] = useState<string>('');
  const [category, setCategory] = useState<ChangeCategory>('Major');
  const [owner, setOwner] = useState(currentUser);
  const [reviewer, setReviewer] = useState('Ananya Deshmukh');
  const [targetDate, setTargetDate] = useState('2027-01-30');
  const [gxpRelevant, setGxpRelevant] = useState(true);
  const [departments, setDepartments] = useState<string[]>(['Quality Assurance']);
  const [affectedSystems, setAffectedSystems] = useState<string[]>(['RegPulse Android Client']);
  const [scopeSummary, setScopeSummary] = useState('');
  const [justification, setJustification] = useState('');
  const [validationPlan, setValidationPlan] = useState('');
  const [rollbackPlan, setRollbackPlan] = useState('');
  const [severity, setSeverity] = useState(3);
  const [likelihood, setLikelihood] = useState(3);
  const [detectability, setDetectability] = useState(3);
  const [error, setError] = useState('');

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    if (initialRelease) {
      setTitle(`Assess ${initialRelease.version}: ${initialRelease.title}`);
      setLinkedReleaseId(initialRelease.id);
      setCategory(
        initialRelease.impact === 'Critical'
          ? 'Emergency'
          : initialRelease.impact === 'High'
            ? 'Major'
            : initialRelease.impact === 'Medium'
              ? 'Minor'
              : 'Administrative',
      );
      setTargetDate(initialRelease.effectiveDate);
      setAffectedSystems(
        initialRelease.affectedModules.length > 0
          ? initialRelease.affectedModules
          : ['RegPulse Android Client'],
      );
      setScopeSummary(initialRelease.summary);
      setJustification(`Required compliance assessment for ${initialRelease.version} (${initialRelease.authority}).`);
      setSeverity(
        initialRelease.impact === 'Critical' ? 5 : initialRelease.impact === 'High' ? 4 : initialRelease.impact === 'Medium' ? 3 : 2,
      );
      setLikelihood(initialRelease.impact === 'Critical' ? 4 : 3);
      setDetectability(3);
    } else {
      setTitle('');
      setLinkedReleaseId('');
      setCategory('Major');
      setOwner(currentUser);
      setReviewer('Ananya Deshmukh');
      setTargetDate('2027-01-30');
      setGxpRelevant(true);
      setDepartments(['Quality Assurance']);
      setAffectedSystems(['RegPulse Android Client']);
      setScopeSummary('');
      setJustification('');
      setValidationPlan('');
      setRollbackPlan('');
      setSeverity(3);
      setLikelihood(3);
      setDetectability(3);
    }
    setError('');
    window.setTimeout(() => titleInputRef.current?.focus(), 0);

    return () => {
      previousFocusRef.current?.focus?.();
    };
  }, [open, initialRelease, currentUser]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const rpn = calculateRpn({ severity, likelihood, detectability });
  const level = getRiskLevel(rpn);

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a clear title for this change control assessment.');
      titleInputRef.current?.focus();
      return;
    }
    if (!scopeSummary.trim()) {
      setError('Provide a short scope summary describing what is changing.');
      return;
    }
    if (departments.length === 0) {
      setError('Select at least one affected department.');
      return;
    }
    onCreate({
      title: title.trim(),
      linkedReleaseId: linkedReleaseId || null,
      category,
      owner: owner.trim() || currentUser,
      reviewer: reviewer.trim() || 'Ananya Deshmukh',
      targetDate,
      departments,
      affectedSystems,
      scopeSummary: scopeSummary.trim(),
      justification: justification.trim() || 'Operational and compliance alignment.',
      validationPlan: validationPlan.trim() || 'Pending QA verification protocol.',
      rollbackPlan: rollbackPlan.trim() || 'Revert release artifact and restore previous configuration.',
      gxpRelevant,
      risk: { severity, likelihood, detectability },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-cc-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in safe-top safe-bottom flex h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-xl border border-slate-200 bg-white shadow-xl sm:h-auto sm:max-h-[90vh] sm:rounded-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 id="new-cc-title" className="font-display text-base font-semibold text-slate-900">
              New change control assessment
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Draft scope, affected teams, and initial FMEA risk rating.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="cc-title" className="text-xs font-medium text-slate-700">
              Change title *
            </label>
            <input
              ref={titleInputRef}
              id="cc-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Enable certificate backup pin rotation for v4.3.1"
              className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="cc-release" className="text-xs font-medium text-slate-700">
                Linked release or mandate
              </label>
              <select
                id="cc-release"
                value={linkedReleaseId}
                onChange={(e) => setLinkedReleaseId(e.target.value)}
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
              <label htmlFor="cc-category" className="text-xs font-medium text-slate-700">
                Category
              </label>
              <select
                id="cc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ChangeCategory)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
                <option value="Administrative">Administrative</option>
                <option value="Emergency">Emergency</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="cc-owner" className="text-xs font-medium text-slate-700">
                Owner
              </label>
              <input
                id="cc-owner"
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cc-reviewer" className="text-xs font-medium text-slate-700">
                Assigned reviewer
              </label>
              <input
                id="cc-reviewer"
                type="text"
                value={reviewer}
                onChange={(e) => setReviewer(e.target.value)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cc-date" className="text-xs font-medium text-slate-700">
                Target effective date
              </label>
              <input
                id="cc-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>

          {/* Initial Risk Rating — stacked on narrow phones for comfortable slider dragging */}
          <div className="border-y border-slate-100 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Initial risk estimate (S × L × D)
              </span>
              <span className={`font-mono text-xs tabular-nums ${getImpactTextClass(level)}`}>
                RPN {rpn} · {level}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cc-severity" className="flex justify-between text-xs text-slate-700">
                  <span>Severity</span>
                  <span className="font-mono tabular-nums">{severity}/5</span>
                </label>
                <input
                  id="cc-severity"
                  type="range"
                  min={1}
                  max={5}
                  value={severity}
                  onChange={(e) => setSeverity(Number(e.target.value))}
                  className="mt-2 h-8 w-full accent-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="cc-likelihood" className="flex justify-between text-xs text-slate-700">
                  <span>Likelihood</span>
                  <span className="font-mono tabular-nums">{likelihood}/5</span>
                </label>
                <input
                  id="cc-likelihood"
                  type="range"
                  min={1}
                  max={5}
                  value={likelihood}
                  onChange={(e) => setLikelihood(Number(e.target.value))}
                  className="mt-2 h-8 w-full accent-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="cc-detectability" className="flex justify-between text-xs text-slate-700">
                  <span>Detectability</span>
                  <span className="font-mono tabular-nums">{detectability}/5</span>
                </label>
                <input
                  id="cc-detectability"
                  type="range"
                  min={1}
                  max={5}
                  value={detectability}
                  onChange={(e) => setDetectability(Number(e.target.value))}
                  className="mt-2 h-8 w-full accent-[#1D4ED8]"
                />
              </div>
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-medium text-slate-700">Affected departments *</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {AVAILABLE_DEPARTMENTS.map((dept) => {
                const active = departments.includes(dept);
                return (
                  <button
                    key={dept}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleItem(departments, dept, setDepartments)}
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
            <legend className="text-xs font-medium text-slate-700">Affected systems / modules</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {AVAILABLE_SYSTEMS.map((sys) => {
                const active = affectedSystems.includes(sys);
                return (
                  <button
                    key={sys}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleItem(affectedSystems, sys, setAffectedSystems)}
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
              checked={gxpRelevant}
              onChange={(e) => setGxpRelevant(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 accent-[#1D4ED8]"
            />
            GxP / regulatory record impact applies to this change
          </label>

          <div>
            <label htmlFor="cc-scope" className="text-xs font-medium text-slate-700">
              Scope summary *
            </label>
            <textarea
              id="cc-scope"
              rows={3}
              value={scopeSummary}
              onChange={(e) => setScopeSummary(e.target.value)}
              placeholder="Describe precisely what systems, documents, or processes are changing."
              className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cc-validation" className="text-xs font-medium text-slate-700">
                Validation & testing plan
              </label>
              <textarea
                id="cc-validation"
                rows={2}
                value={validationPlan}
                onChange={(e) => setValidationPlan(e.target.value)}
                placeholder="Key tests or IQ/OQ verification steps..."
                className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cc-rollback" className="text-xs font-medium text-slate-700">
                Rollback / contingency plan
              </label>
              <textarea
                id="cc-rollback"
                rows={2}
                value={rollbackPlan}
                onChange={(e) => setRollbackPlan(e.target.value)}
                placeholder="How to revert safely if verification fails..."
                className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cc-justification" className="text-xs font-medium text-slate-700">
              Business / compliance justification
            </label>
            <textarea
              id="cc-justification"
              rows={2}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Why is this change necessary?"
              className="mt-1 w-full rounded-md border border-slate-200 p-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 sm:px-6 sm:py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF]"
          >
            Create assessment
          </button>
        </div>
      </form>
    </div>
  );
}
