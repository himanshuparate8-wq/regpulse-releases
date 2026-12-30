export type TabId = 'overview' | 'releases' | 'change-control' | 'calendar' | 'history';

export type ImpactLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type ReleaseStatus = 'New' | 'In Review' | 'Assessed' | 'Archived';

export type ProductLifecycle =
  | 'Development'
  | 'Validation'
  | 'Production'
  | 'Post-Market'
  | 'Deprecated';

export type ChangeCategory = 'Major' | 'Minor' | 'Administrative' | 'Emergency';

export type ChangeStatus = 'Draft' | 'Under Review' | 'Approved' | 'Deferred' | 'Closed';

export interface ReleaseItem {
  id: string;
  version: string;
  title: string;
  authority: string;
  channel: 'Regulatory Mandate' | 'Android App Release' | 'Security Bulletin' | 'SOP Update';
  publishedDate: string;
  effectiveDate: string;
  impact: ImpactLevel;
  status: ReleaseStatus;
  summary: string;
  affectedModules: string[];
  sourceRef: string;
  country?: string;
  topic?: string;
  lifecycle?: ProductLifecycle;
}

export interface SavedSearchFilter {
  id: string;
  name: string;
  query: string;
  channel: 'All' | ReleaseItem['channel'];
  status: 'All' | ReleaseStatus;
  authority: string;
  country: string;
  topic: string;
  lifecycle: 'All' | ProductLifecycle;
  impact: 'All' | ImpactLevel;
  dateFrom: string;
  dateTo: string;
  bookmarkedOnly: boolean;
  createdAt: string;
}

export interface ActionItem {
  id: string;
  title: string;
  owner: string;
  dueDate: string;
  completed: boolean;
}

export interface ApprovalEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  note: string;
}

export interface RiskMatrix {
  severity: number; // 1–5
  likelihood: number; // 1–5
  detectability: number; // 1–5
}

export interface ChangeControlAssessment {
  id: string;
  title: string;
  linkedReleaseId: string | null;
  category: ChangeCategory;
  status: ChangeStatus;
  owner: string;
  reviewer: string;
  targetDate: string;
  createdDate: string;
  updatedAt: string;
  departments: string[];
  affectedSystems: string[];
  scopeSummary: string;
  justification: string;
  validationPlan: string;
  rollbackPlan: string;
  gxpRelevant: boolean;
  risk: RiskMatrix;
  checklist: ActionItem[];
  approvals: ApprovalEntry[];
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  entityType: 'Release' | 'Change Control' | 'System';
  entityId: string;
  action: string;
  actor: string;
  details: string;
}

export interface AppState {
  releases: ReleaseItem[];
  assessments: ChangeControlAssessment[];
  auditLog: AuditEvent[];
  currentUser: string;
  bookmarkedReleaseIds?: string[];
  savedSearches?: SavedSearchFilter[];
  recentReleaseIds?: string[];
}
