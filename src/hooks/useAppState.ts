import { useCallback, useEffect, useRef, useState } from 'react';
import { INITIAL_STATE } from '../data/seed';
import type {
  ActionItem,
  AppState,
  AuditEvent,
  ChangeControlAssessment,
  ChangeStatus,
  ReleaseItem,
  ReleaseStatus,
  RiskMatrix,
} from '../types';
import { calculateRpn, getRiskLevel } from '../utils/risk';

const STORAGE_KEY = 'regpulse_workspace_v1';

interface LoadedState {
  state: AppState;
  storageWarning: string | null;
  blockAutosave: boolean;
}

function loadInitialState(): LoadedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: INITIAL_STATE, storageWarning: null, blockAutosave: false };
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.releases) ||
      !Array.isArray(parsed.assessments) ||
      !Array.isArray(parsed.auditLog)
    ) {
      return {
        state: INITIAL_STATE,
        storageWarning:
          'Saved data format could not be verified. Showing sample data without overwriting your existing local storage entry. Use "Reset sample data" in Audit History to replace it.',
        blockAutosave: true,
      };
    }
    return {
      state: {
        releases: parsed.releases,
        assessments: parsed.assessments,
        auditLog: parsed.auditLog,
        currentUser:
          typeof parsed.currentUser === 'string' && parsed.currentUser.trim()
            ? parsed.currentUser
            : INITIAL_STATE.currentUser,
      },
      storageWarning: null,
      blockAutosave: false,
    };
  } catch {
    return {
      state: INITIAL_STATE,
      storageWarning:
        'Saved workspace data could not be parsed. Showing sample data without overwriting local storage. Use "Reset sample data" in Audit History to start fresh.',
      blockAutosave: true,
    };
  }
}

let uniqueCounter = 0;

function makeUniqueStamp(prefix: string): string {
  uniqueCounter += 1;
  return `${prefix}-${Date.now()}-${uniqueCounter}`;
}

function makeId(prefix: string, existingIds: string[], pad = 3): string {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}-(\\d+)$`);
  const maxNum = existingIds.reduce((acc, id) => {
    const match = id.match(pattern) ?? id.match(/(\d+)$/);
    return match ? Math.max(acc, Number.parseInt(match[1], 10)) : acc;
  }, 0);
  let candidate = `${prefix}-${String(maxNum + 1).padStart(pad, '0')}`;
  let bump = 2;
  const taken = new Set(existingIds);
  while (taken.has(candidate)) {
    candidate = `${prefix}-${String(maxNum + bump).padStart(pad, '0')}`;
    bump += 1;
  }
  return candidate;
}

function buildAuditEvent(
  entityType: AuditEvent['entityType'],
  entityId: string,
  action: string,
  actor: string,
  details: string,
  existingIds: string[],
): AuditEvent {
  return {
    id: makeId('LOG', existingIds, 4),
    timestamp: new Date().toISOString(),
    entityType,
    entityId,
    action,
    actor,
    details,
  };
}

export interface NewAssessmentInput {
  title: string;
  linkedReleaseId: string | null;
  category: ChangeControlAssessment['category'];
  owner: string;
  reviewer: string;
  targetDate: string;
  departments: string[];
  affectedSystems: string[];
  scopeSummary: string;
  justification: string;
  validationPlan: string;
  rollbackPlan: string;
  gxpRelevant: boolean;
  risk: RiskMatrix;
}

export function useAppState() {
  const initialRef = useRef<LoadedState | null>(null);
  if (initialRef.current === null) {
    initialRef.current = loadInitialState();
  }

  const [state, setState] = useState<AppState>(initialRef.current.state);
  const [storageWarning, setStorageWarning] = useState<string | null>(
    initialRef.current.storageWarning,
  );
  const blockAutosaveRef = useRef<boolean>(initialRef.current.blockAutosave);

  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  const saveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);

  const persistNow = useCallback((snapshot: AppState) => {
    if (blockAutosaveRef.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      dirtyRef.current = false;
    } catch (err) {
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
      setStorageWarning(
        isQuota
          ? 'Local storage is full. Export CSV backups and delete older records so new changes can be saved.'
          : 'Unable to save changes to local storage on this device.',
      );
    }
  }, []);

  // Debounced persistence with guaranteed flush on hide/pagehide/unmount
  useEffect(() => {
    if (blockAutosaveRef.current) return;
    dirtyRef.current = true;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      persistNow(state);
    }, 150);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [state, persistNow]);

  useEffect(() => {
    const flushIfDirty = () => {
      if (!dirtyRef.current || blockAutosaveRef.current) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      persistNow(stateRef.current);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushIfDirty();
    };

    window.addEventListener('pagehide', flushIfDirty);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushIfDirty);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushIfDirty();
    };
  }, [persistNow]);

  const dismissStorageWarning = useCallback(() => {
    setStorageWarning(null);
  }, []);

  const updateReleaseStatus = useCallback((releaseId: string, status: ReleaseStatus) => {
    setState((prev) => {
      const target = prev.releases.find((r) => r.id === releaseId);
      if (!target || target.status === status) return prev;
      const releases = prev.releases.map((r) => (r.id === releaseId ? { ...r, status } : r));
      const logEntry = buildAuditEvent(
        'Release',
        releaseId,
        `Status → ${status}`,
        prev.currentUser,
        `Updated release ${target.version} status from ${target.status} to ${status}.`,
        prev.auditLog.map((e) => e.id),
      );
      return { ...prev, releases, auditLog: [logEntry, ...prev.auditLog] };
    });
  }, []);

  const addRelease = useCallback((input: Omit<ReleaseItem, 'id'>): string => {
    const createdId = makeId(
      'REL-2026',
      stateRef.current.releases.map((r) => r.id),
      2,
    );
    const prevState = stateRef.current;
    const newRelease: ReleaseItem = { ...input, id: createdId };
    const logEntry = buildAuditEvent(
      'Release',
      createdId,
      'Added Release',
      prevState.currentUser,
      `Registered ${input.version}: ${input.title}`,
      prevState.auditLog.map((e) => e.id),
    );
    const nextState: AppState = {
      ...prevState,
      releases: [newRelease, ...prevState.releases],
      auditLog: [logEntry, ...prevState.auditLog],
    };
    stateRef.current = nextState;
    setState(nextState);
    return createdId;
  }, []);

  const createAssessment = useCallback((input: NewAssessmentInput): string => {
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const prevState = stateRef.current;
    const createdId = makeId(
      'CC-2026',
      prevState.assessments.map((a) => a.id),
      3,
    );
    const rpn = calculateRpn(input.risk);
    const level = getRiskLevel(rpn);
    const newAssessment: ChangeControlAssessment = {
      ...input,
      id: createdId,
      status: 'Draft',
      createdDate: today,
      updatedAt: now,
      checklist: [],
      approvals: [
        {
          id: makeUniqueStamp('APR'),
          timestamp: now,
          actor: prevState.currentUser,
          action: 'Created',
          note: input.linkedReleaseId
            ? `Opened assessment linked to ${input.linkedReleaseId} (initial RPN ${rpn} · ${level}).`
            : `Opened standalone change control assessment (initial RPN ${rpn} · ${level}).`,
        },
      ],
    };

    const releases = input.linkedReleaseId
      ? prevState.releases.map((r) =>
          r.id === input.linkedReleaseId && r.status === 'New'
            ? { ...r, status: 'In Review' as ReleaseStatus }
            : r,
        )
      : prevState.releases;

    const logEntry = buildAuditEvent(
      'Change Control',
      createdId,
      'Created Assessment',
      prevState.currentUser,
      `${input.title} (${input.category}, RPN ${rpn} · ${level}).`,
      prevState.auditLog.map((e) => e.id),
    );

    const nextState: AppState = {
      ...prevState,
      releases,
      assessments: [newAssessment, ...prevState.assessments],
      auditLog: [logEntry, ...prevState.auditLog],
    };
    stateRef.current = nextState;
    setState(nextState);

    return createdId;
  }, []);

  const updateAssessment = useCallback(
    (
      id: string,
      patch: Partial<Omit<ChangeControlAssessment, 'id' | 'approvals' | 'checklist'>>,
      logReason?: string,
    ) => {
      setState((prev) => {
        const current = prev.assessments.find((a) => a.id === id);
        if (!current) return prev;
        const now = new Date().toISOString();
        const updated: ChangeControlAssessment = {
          ...current,
          ...patch,
          updatedAt: now,
        };

        const rpnChanged =
          patch.risk &&
          (patch.risk.severity !== current.risk.severity ||
            patch.risk.likelihood !== current.risk.likelihood ||
            patch.risk.detectability !== current.risk.detectability);

        let auditLog = prev.auditLog;
        if (logReason || rpnChanged) {
          const rpn = calculateRpn(updated.risk);
          const details = rpnChanged
            ? `Risk updated to S${updated.risk.severity} × L${updated.risk.likelihood} × D${updated.risk.detectability} (RPN ${rpn} · ${getRiskLevel(rpn)}).`
            : (logReason ?? 'Updated assessment fields.');
          const logEntry = buildAuditEvent(
            'Change Control',
            id,
            rpnChanged ? 'Updated Risk Matrix' : 'Updated Details',
            prev.currentUser,
            details,
            prev.auditLog.map((e) => e.id),
          );
          auditLog = [logEntry, ...auditLog];
        }

        return {
          ...prev,
          assessments: prev.assessments.map((a) => (a.id === id ? updated : a)),
          auditLog,
        };
      });
    },
    [],
  );

  const transitionAssessmentStatus = useCallback(
    (id: string, nextStatus: ChangeStatus, note: string) => {
      setState((prev) => {
        const current = prev.assessments.find((a) => a.id === id);
        if (!current || current.status === nextStatus) return prev;
        const now = new Date().toISOString();
        const approvalEntry = {
          id: makeUniqueStamp('APR'),
          timestamp: now,
          actor: prev.currentUser,
          action: `Status → ${nextStatus}`,
          note: note.trim() || `Transitioned workflow status from ${current.status} to ${nextStatus}.`,
        };

        const assessments = prev.assessments.map((a) =>
          a.id === id
            ? {
                ...a,
                status: nextStatus,
                updatedAt: now,
                approvals: [approvalEntry, ...a.approvals],
              }
            : a,
        );

        const releases =
          current.linkedReleaseId && (nextStatus === 'Approved' || nextStatus === 'Closed')
            ? prev.releases.map((r) =>
                r.id === current.linkedReleaseId ? { ...r, status: 'Assessed' as ReleaseStatus } : r,
              )
            : prev.releases;

        const logEntry = buildAuditEvent(
          'Change Control',
          id,
          `Status → ${nextStatus}`,
          prev.currentUser,
          approvalEntry.note,
          prev.auditLog.map((e) => e.id),
        );

        return {
          ...prev,
          releases,
          assessments,
          auditLog: [logEntry, ...prev.auditLog],
        };
      });
    },
    [],
  );

  const addChecklistItem = useCallback(
    (assessmentId: string, item: Omit<ActionItem, 'id' | 'completed'>) => {
      setState((prev) => {
        const current = prev.assessments.find((a) => a.id === assessmentId);
        if (!current) return prev;
        const newItem: ActionItem = {
          ...item,
          id: makeUniqueStamp('ACT'),
          completed: false,
        };
        const now = new Date().toISOString();
        const logEntry = buildAuditEvent(
          'Change Control',
          assessmentId,
          'Added Action Item',
          prev.currentUser,
          `Added "${item.title}" assigned to ${item.owner}.`,
          prev.auditLog.map((e) => e.id),
        );
        return {
          ...prev,
          assessments: prev.assessments.map((a) =>
            a.id === assessmentId
              ? { ...a, updatedAt: now, checklist: [...a.checklist, newItem] }
              : a,
          ),
          auditLog: [logEntry, ...prev.auditLog],
        };
      });
    },
    [],
  );

  const toggleChecklistItem = useCallback((assessmentId: string, itemId: string) => {
    setState((prev) => {
      const current = prev.assessments.find((a) => a.id === assessmentId);
      const item = current?.checklist.find((i) => i.id === itemId);
      if (!current || !item) return prev;
      const nextDone = !item.completed;
      const now = new Date().toISOString();
      const logEntry = buildAuditEvent(
        'Change Control',
        assessmentId,
        nextDone ? 'Completed Action' : 'Reopened Action',
        prev.currentUser,
        item.title,
        prev.auditLog.map((e) => e.id),
      );
      return {
        ...prev,
        assessments: prev.assessments.map((a) =>
          a.id === assessmentId
            ? {
                ...a,
                updatedAt: now,
                checklist: a.checklist.map((i) =>
                  i.id === itemId ? { ...i, completed: nextDone } : i,
                ),
              }
            : a,
        ),
        auditLog: [logEntry, ...prev.auditLog],
      };
    });
  }, []);

  const deleteChecklistItem = useCallback((assessmentId: string, itemId: string) => {
    setState((prev) => {
      const current = prev.assessments.find((a) => a.id === assessmentId);
      const item = current?.checklist.find((i) => i.id === itemId);
      if (!current || !item) return prev;
      const now = new Date().toISOString();
      const logEntry = buildAuditEvent(
        'Change Control',
        assessmentId,
        'Removed Action Item',
        prev.currentUser,
        `Removed "${item.title}".`,
        prev.auditLog.map((e) => e.id),
      );
      return {
        ...prev,
        assessments: prev.assessments.map((a) =>
          a.id === assessmentId
            ? {
                ...a,
                updatedAt: now,
                checklist: a.checklist.filter((i) => i.id !== itemId),
              }
            : a,
        ),
        auditLog: [logEntry, ...prev.auditLog],
      };
    });
  }, []);

  const deleteAssessment = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.assessments.find((a) => a.id === id);
      if (!target) return prev;
      const logEntry = buildAuditEvent(
        'Change Control',
        id,
        'Deleted Assessment',
        prev.currentUser,
        `Removed assessment "${target.title}".`,
        prev.auditLog.map((e) => e.id),
      );
      return {
        ...prev,
        assessments: prev.assessments.filter((a) => a.id !== id),
        auditLog: [logEntry, ...prev.auditLog],
      };
    });
  }, []);

  const resetDemoData = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    blockAutosaveRef.current = false;
    setStorageWarning(null);
    const logEntry = buildAuditEvent(
      'System',
      'WORKSPACE',
      'Reset Workspace',
      INITIAL_STATE.currentUser,
      'Restored sample releases and change control assessments.',
      INITIAL_STATE.auditLog.map((e) => e.id),
    );
    const nextState: AppState = {
      ...INITIAL_STATE,
      auditLog: [logEntry, ...INITIAL_STATE.auditLog],
    };
    stateRef.current = nextState;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      dirtyRef.current = false;
    } catch {
      dirtyRef.current = true;
    }
    setState(nextState);
  }, []);

  return {
    state,
    storageWarning,
    dismissStorageWarning,
    updateReleaseStatus,
    addRelease,
    createAssessment,
    updateAssessment,
    transitionAssessmentStatus,
    addChecklistItem,
    toggleChecklistItem,
    deleteChecklistItem,
    deleteAssessment,
    resetDemoData,
  };
}
