import type { ImpactLevel, RiskMatrix } from '../types';

export function calculateRpn(risk: RiskMatrix): number {
  const s = clampRating(risk.severity);
  const l = clampRating(risk.likelihood);
  const d = clampRating(risk.detectability);
  return s * l * d;
}

export function clampRating(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(5, Math.max(1, Math.round(value)));
}

export function getRiskLevel(rpn: number): ImpactLevel {
  if (rpn >= 76) return 'Critical';
  if (rpn >= 46) return 'High';
  if (rpn >= 19) return 'Medium';
  return 'Low';
}

export const SEVERITY_LABELS: Record<number, string> = {
  1: 'Negligible — no compliance or user impact',
  2: 'Minor — cosmetic or localized workflow friction',
  3: 'Moderate — partial process disruption or SOP update',
  4: 'Major — potential audit finding or data integrity risk',
  5: 'Severe — statutory breach, recall, or outage risk',
};

export const LIKELIHOOD_LABELS: Record<number, string> = {
  1: 'Rare — isolated edge case',
  2: 'Unlikely — infrequent occurrence',
  3: 'Possible — may occur during normal rollout',
  4: 'Likely — expected across multiple teams',
  5: 'Almost certain — affects every release or batch',
};

export const DETECTABILITY_LABELS: Record<number, string> = {
  1: 'Very high — caught automatically before release',
  2: 'High — caught during standard QA review',
  3: 'Moderate — detected via targeted audit or sampling',
  4: 'Low — requires manual cross-system inspection',
  5: 'Very low — unlikely to be detected prior to impact',
};

export function getImpactTextClass(level: ImpactLevel): string {
  switch (level) {
    case 'Critical':
      return 'text-[#B91C1C] font-semibold';
    case 'High':
      return 'text-[#B45309] font-semibold';
    case 'Medium':
      return 'text-[#1D4ED8] font-medium';
    case 'Low':
      return 'text-[#475569] font-medium';
  }
}

export function getStatusTextClass(status: string): string {
  switch (status) {
    case 'Approved':
    case 'Assessed':
    case 'Closed':
      return 'text-[#15803D] font-medium';
    case 'Under Review':
    case 'In Review':
      return 'text-[#1D4ED8] font-medium';
    case 'Deferred':
    case 'New':
      return 'text-[#B45309] font-medium';
    case 'Draft':
    case 'Archived':
    default:
      return 'text-[#475569] font-medium';
  }
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isOverdue(dateStr: string, closed: boolean): boolean {
  if (closed || !dateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dateStr}T00:00:00`);
  return !Number.isNaN(due.getTime()) && due.getTime() < today.getTime();
}
