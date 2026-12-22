import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cloneLectures, formatTimeRangeShort, INITIAL_TIMETABLE } from '../shared/campusData.ts';
import {
  computeDashboardMetrics,
  generateStudentNotices,
  isValidLectureShape,
  validateTimetable,
} from '../shared/engine.ts';
import type {
  AIHealthStatus,
  CampusState,
  ConditionalAlternative,
  DisruptionRecord,
  HistorySnapshot,
  Lecture,
  RecoveryPlan,
} from '../shared/types.ts';

const STORAGE_KEY = 'classrescue_ai_state_v1';
const THEME_KEY = 'classrescue_ai_theme_v1';
const PARSER_MODE_KEY = 'classrescue_ai_parser_mode_v1';

export type ParserMode = 'auto' | 'fallback_only';

function makeSnapshotId(): string {
  return `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function isValidDisruptionShape(val: unknown): val is DisruptionRecord {
  if (!val || typeof val !== 'object') return false;
  const v = val as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.resourceName === 'string' &&
    (v.resourceType === 'faculty' || v.resourceType === 'room' || v.resourceType === 'lab') &&
    typeof v.startMin === 'number' &&
    Number.isFinite(v.startMin) &&
    typeof v.endMin === 'number' &&
    Number.isFinite(v.endMin) &&
    v.startMin < v.endMin &&
    (v.status === 'applied' || v.status === 'reverted') &&
    Array.isArray(v.affectedLectureIds) &&
    Array.isArray(v.changes)
  );
}

function createInitialState(): CampusState {
  return {
    lectures: cloneLectures(INITIAL_TIMETABLE),
    disruptions: [],
    undoStack: [],
    lastUpdated: new Date().toISOString(),
  };
}

function loadPersistedState(): CampusState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<CampusState>;
    if (
      !Array.isArray(parsed.lectures) ||
      parsed.lectures.length === 0 ||
      !parsed.lectures.every(isValidLectureShape)
    ) {
      return createInitialState();
    }
    const validDisruptions = Array.isArray(parsed.disruptions)
      ? parsed.disruptions.filter(isValidDisruptionShape)
      : [];
    const validUndo = Array.isArray(parsed.undoStack)
      ? parsed.undoStack.filter(
          (snap): snap is HistorySnapshot =>
            Boolean(snap) &&
            typeof snap === 'object' &&
            typeof (snap as HistorySnapshot).id === 'string' &&
            Array.isArray((snap as HistorySnapshot).lectures) &&
            (snap as HistorySnapshot).lectures.every(isValidLectureShape) &&
            Array.isArray((snap as HistorySnapshot).disruptions)
        )
      : [];
    return {
      lectures: parsed.lectures,
      disruptions: validDisruptions,
      undoStack: validUndo,
      lastUpdated: typeof parsed.lastUpdated === 'string' ? parsed.lastUpdated : new Date().toISOString(),
    };
  } catch {
    return createInitialState();
  }
}

export function useClassRescue() {
  const [state, setState] = useState<CampusState>(() => loadPersistedState());
  const stateRef = useRef<CampusState>(state);
  stateRef.current = state;

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage failures
    }
    return 'dark';
  });
  const [parserMode, setParserMode] = useState<ParserMode>(() => {
    try {
      const saved = window.localStorage.getItem(PARSER_MODE_KEY);
      if (saved === 'fallback_only' || saved === 'auto') return saved;
    } catch {
      // ignore
    }
    return 'auto';
  });

  const [aiHealth, setAiHealth] = useState<AIHealthStatus>({
    online: false,
    aiConfigured: false,
    model: 'gemini-helium',
    checkedAt: new Date().toISOString(),
  });

  const [toast, setToast] = useState<{ id: number; message: string; tone: 'success' | 'warning' | 'error' | 'info' } | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'warning' | 'error' | 'info' = 'info') => {
      setToast({ id: Date.now(), message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist campus state to localStorage on every update
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota failures gracefully
    }
  }, [state]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PARSER_MODE_KEY, parserMode);
    } catch {
      // ignore
    }
  }, [parserMode]);

  const checkHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error('Health endpoint unavailable');
      const data = await res.json();
      setAiHealth({
        online: true,
        aiConfigured: Boolean(data.aiConfigured),
        model: typeof data.model === 'string' ? data.model : 'gemini-helium',
        checkedAt: new Date().toISOString(),
      });
    } catch {
      setAiHealth({
        online: false,
        aiConfigured: false,
        model: 'gemini-helium',
        checkedAt: new Date().toISOString(),
      });
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const applyRecoveryPlan = useCallback(
    (plan: RecoveryPlan, confirmAllSuitability: boolean) => {
      setState((prev) => {
        const snapshot: HistorySnapshot = {
          id: makeSnapshotId(),
          timestamp: new Date().toISOString(),
          label: `${plan.disruption.resourceName} (${formatTimeRangeShort(plan.disruption.startMin, plan.disruption.endMin)})`,
          lectures: cloneLectures(prev.lectures),
          disruptions: prev.disruptions.map((d) => ({ ...d, affectedLectureIds: [...d.affectedLectureIds], changes: [...d.changes] })),
        };

        const nextLectures: Lecture[] = plan.proposedLectures.map((lec) => {
          if (confirmAllSuitability && lec.status === 'pending_confirmation') {
            return {
              ...lec,
              status: 'rescued' as const,
              subjectSuitabilityConfirmed: true,
              pendingConditionalAlternative: undefined,
              resolutionSummary: lec.resolutionSummary
                ? lec.resolutionSummary.replace(
                    'requires coordinator confirmation.',
                    'confirmed by coordinator.'
                  )
                : 'Substitute availability and subject suitability confirmed by coordinator.',
            };
          }
          return { ...lec, disruptionIds: [...lec.disruptionIds] };
        });

        const decisionSummary =
          plan.affectedCount === 0
            ? 'No active lectures impacted; disruption logged for future protection.'
            : `${plan.resolvedCount + (confirmAllSuitability ? plan.pendingCount : 0)} confirmed, ${confirmAllSuitability ? 0 : plan.pendingCount} pending confirmation, ${plan.unresolvedCount} unresolved.`;

        const newRecord: DisruptionRecord = {
          id: plan.disruption.id,
          timestamp: new Date().toISOString(),
          rawMessage: plan.disruption.rawMessage,
          parserEngine: plan.disruption.parserEngine,
          parserModel: plan.disruption.parserModel,
          fallbackReason: plan.disruption.fallbackReason,
          resourceType: plan.disruption.resourceType,
          resourceName: plan.disruption.resourceName,
          startMin: plan.disruption.startMin,
          endMin: plan.disruption.endMin,
          reason: plan.disruption.reason,
          affectedLectureIds: plan.decisions.map((d) => d.lectureId),
          status: 'applied',
          decisionSummary,
          changes: plan.decisions,
        };

        return {
          lectures: nextLectures,
          disruptions: [newRecord, ...prev.disruptions],
          undoStack: [...prev.undoStack.slice(-19), snapshot],
          lastUpdated: new Date().toISOString(),
        };
      });

      if (plan.unresolvedCount > 0) {
        showToast(
          `Applied disruption record — ${plan.unresolvedCount} session remains unresolved.`,
          'warning'
        );
      } else if (!confirmAllSuitability && plan.pendingCount > 0) {
        showToast(
          `Recovery applied — ${plan.pendingCount} substitute awaits subject suitability confirmation.`,
          'info'
        );
      } else {
        showToast('Recovery plan applied and timetable updated.', 'success');
      }
    },
    [showToast]
  );

  const applyPlanAndConditional = useCallback(
    (plan: RecoveryPlan, alt: ConditionalAlternative) => {
      const prev = stateRef.current;
      const target = plan.proposedLectures.find((l) => l.id === alt.lectureId);
      if (!target) {
        showToast('Could not locate target lecture for conditional reschedule.', 'error');
        return;
      }

      const nextLectures: Lecture[] = plan.proposedLectures.map((lec) =>
        lec.id === alt.lectureId
          ? {
              ...lec,
              previousStartMin: lec.startMin,
              previousEndMin: lec.endMin,
              previousFaculty: lec.faculty,
              previousRoom: lec.room,
              startMin: alt.suggestedStartMin,
              endMin: alt.suggestedEndMin,
              faculty: alt.suggestedFaculty,
              room: alt.suggestedRoom,
              status: 'rescued' as const,
              rescheduledTime: true,
              subjectSuitabilityConfirmed: true,
              pendingConditionalAlternative: undefined,
              resolutionSummary: `Conditionally rescheduled to ${formatTimeRangeShort(alt.suggestedStartMin, alt.suggestedEndMin)} in ${alt.suggestedRoom} with ${alt.suggestedFaculty} after coordinator confirmed ${target.className} availability.`,
            }
          : { ...lec, disruptionIds: [...lec.disruptionIds] }
      );

      const newRecord: DisruptionRecord = {
        id: plan.disruption.id,
        timestamp: new Date().toISOString(),
        rawMessage: plan.disruption.rawMessage,
        parserEngine: plan.disruption.parserEngine,
        parserModel: plan.disruption.parserModel,
        fallbackReason: plan.disruption.fallbackReason,
        resourceType: plan.disruption.resourceType,
        resourceName: plan.disruption.resourceName,
        startMin: plan.disruption.startMin,
        endMin: plan.disruption.endMin,
        reason: plan.disruption.reason,
        affectedLectureIds: plan.decisions.map((d) => d.lectureId),
        status: 'applied',
        decisionSummary: `${target.className} ${target.subject} conditionally rescheduled to ${formatTimeRangeShort(alt.suggestedStartMin, alt.suggestedEndMin)} in ${alt.suggestedRoom} with ${alt.suggestedFaculty}.`,
        changes: plan.decisions,
      };

      const activeDis = [newRecord, ...prev.disruptions].filter((d) => d.status === 'applied');
      const check = validateTimetable(nextLectures, activeDis);
      if (!check.allChecksPassed) {
        showToast('Conditional reschedule blocked by a scheduling conflict.', 'error');
        return;
      }

      const snapshot: HistorySnapshot = {
        id: makeSnapshotId(),
        timestamp: new Date().toISOString(),
        label: `${plan.disruption.resourceName} → Conditional ${formatTimeRangeShort(alt.suggestedStartMin, alt.suggestedEndMin)}`,
        lectures: cloneLectures(prev.lectures),
        disruptions: prev.disruptions.map((d) => ({ ...d, affectedLectureIds: [...d.affectedLectureIds], changes: [...d.changes] })),
      };

      setState({
        lectures: nextLectures,
        disruptions: [newRecord, ...prev.disruptions],
        undoStack: [...prev.undoStack.slice(-19), snapshot],
        lastUpdated: new Date().toISOString(),
      });

      showToast(
        `${target.className} ${target.subject} rescheduled to ${formatTimeRangeShort(alt.suggestedStartMin, alt.suggestedEndMin)} in ${alt.suggestedRoom}.`,
        'success'
      );
    },
    [showToast]
  );

  const confirmSuitability = useCallback(
    (lectureId: string) => {
      const target = stateRef.current.lectures.find((l) => l.id === lectureId);
      if (!target || target.status !== 'pending_confirmation') return;

      setState((prev) => {
        const currentTarget = prev.lectures.find((l) => l.id === lectureId);
        if (!currentTarget || currentTarget.status !== 'pending_confirmation') return prev;

        const snapshot: HistorySnapshot = {
          id: makeSnapshotId(),
          timestamp: new Date().toISOString(),
          label: `Confirm suitability for ${currentTarget.className} ${currentTarget.subject}`,
          lectures: cloneLectures(prev.lectures),
          disruptions: prev.disruptions.map((d) => ({ ...d, affectedLectureIds: [...d.affectedLectureIds], changes: [...d.changes] })),
        };

        const nextLectures = prev.lectures.map((lec) =>
          lec.id === lectureId
            ? {
                ...lec,
                status: 'rescued' as const,
                subjectSuitabilityConfirmed: true,
                resolutionSummary: lec.resolutionSummary
                  ? lec.resolutionSummary.replace(
                      'requires coordinator confirmation.',
                      'confirmed by coordinator.'
                    )
                  : `Subject suitability for ${lec.subject} confirmed by coordinator.`,
              }
            : lec
        );

        return {
          ...prev,
          lectures: nextLectures,
          undoStack: [...prev.undoStack.slice(-19), snapshot],
          lastUpdated: new Date().toISOString(),
        };
      });
      showToast('Subject suitability confirmed — session marked as rescued.', 'success');
    },
    [showToast]
  );

  const applyConditionalAlternative = useCallback(
    (alt: ConditionalAlternative) => {
      const prev = stateRef.current;
      const target = prev.lectures.find((l) => l.id === alt.lectureId);
      if (!target) return;

      // Validate safety before applying conditional move (keep side effects outside setState updater)
      const candidateLectures = prev.lectures.map((lec) =>
        lec.id === alt.lectureId
          ? {
              ...lec,
              previousStartMin: lec.startMin,
              previousEndMin: lec.endMin,
              previousFaculty: lec.faculty,
              previousRoom: lec.room,
              startMin: alt.suggestedStartMin,
              endMin: alt.suggestedEndMin,
              faculty: alt.suggestedFaculty,
              room: alt.suggestedRoom,
              status: 'rescued' as const,
              rescheduledTime: true,
              subjectSuitabilityConfirmed: true,
              pendingConditionalAlternative: undefined,
              resolutionSummary: `Conditionally rescheduled to ${formatTimeRangeShort(alt.suggestedStartMin, alt.suggestedEndMin)} in ${alt.suggestedRoom} with ${alt.suggestedFaculty} after coordinator confirmed ${target.className} availability.`,
            }
          : lec
      );

      const activeDis = prev.disruptions.filter((d) => d.status === 'applied');
      const check = validateTimetable(candidateLectures, activeDis);
      if (!check.allChecksPassed) {
        showToast('Conditional move blocked by a scheduling conflict.', 'error');
        return;
      }

      const snapshot: HistorySnapshot = {
        id: makeSnapshotId(),
        timestamp: new Date().toISOString(),
        label: `Reschedule ${target.className} ${target.subject} to ${formatTimeRangeShort(alt.suggestedStartMin, alt.suggestedEndMin)}`,
        lectures: cloneLectures(prev.lectures),
        disruptions: prev.disruptions.map((d) => ({ ...d, affectedLectureIds: [...d.affectedLectureIds], changes: [...d.changes] })),
      };

      setState({
        ...prev,
        lectures: candidateLectures,
        undoStack: [...prev.undoStack.slice(-19), snapshot],
        lastUpdated: new Date().toISOString(),
      });

      showToast(
        `${target.className} ${target.subject} rescheduled to ${formatTimeRangeShort(alt.suggestedStartMin, alt.suggestedEndMin)} in ${alt.suggestedRoom}.`,
        'success'
      );
    },
    [showToast]
  );

  const undoLastChange = useCallback(() => {
    if (stateRef.current.undoStack.length === 0) return;
    setState((prev) => {
      if (prev.undoStack.length === 0) return prev;
      const nextUndo = [...prev.undoStack];
      const lastSnapshot = nextUndo.pop()!;
      return {
        lectures: cloneLectures(lastSnapshot.lectures),
        disruptions: lastSnapshot.disruptions,
        undoStack: nextUndo,
        lastUpdated: new Date().toISOString(),
      };
    });
    showToast('Restored timetable and disruption state to previous snapshot.', 'info');
  }, [showToast]);

  const resetDemo = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    showToast('Demo reset to the official competition timetable.', 'info');
  }, [showToast]);

  const importStateJson = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<CampusState>;
        if (
          !Array.isArray(parsed.lectures) ||
          parsed.lectures.length === 0 ||
          !parsed.lectures.every(isValidLectureShape) ||
          !Array.isArray(parsed.disruptions) ||
          !parsed.disruptions.every(isValidDisruptionShape)
        ) {
          showToast('Invalid state file — lectures or disruptions failed schema validation.', 'error');
          return false;
        }
        const activeDis = parsed.disruptions.filter((d) => d.status === 'applied');
        const check = validateTimetable(parsed.lectures, activeDis);
        if (!check.allChecksPassed) {
          showToast('Import blocked — file contains scheduling conflicts or invalid lab assignments.', 'error');
          return false;
        }
        const validUndo = Array.isArray(parsed.undoStack)
          ? parsed.undoStack.filter(
              (snap): snap is HistorySnapshot =>
                Boolean(snap) &&
                typeof snap === 'object' &&
                typeof (snap as HistorySnapshot).id === 'string' &&
                Array.isArray((snap as HistorySnapshot).lectures) &&
                (snap as HistorySnapshot).lectures.every(isValidLectureShape) &&
                Array.isArray((snap as HistorySnapshot).disruptions)
            )
          : [];
        setState({
          lectures: parsed.lectures,
          disruptions: parsed.disruptions,
          undoStack: validUndo,
          lastUpdated: new Date().toISOString(),
        });
        showToast('Imported saved timetable state successfully.', 'success');
        return true;
      } catch {
        showToast('Could not parse JSON file.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(state.lectures, state.disruptions),
    [state.lectures, state.disruptions]
  );

  const notices = useMemo(
    () => generateStudentNotices(state.lectures),
    [state.lectures]
  );

  return {
    state,
    metrics,
    notices,
    theme,
    toggleTheme,
    parserMode,
    setParserMode,
    aiHealth,
    checkHealth,
    applyRecoveryPlan,
    applyPlanAndConditional,
    confirmSuitability,
    applyConditionalAlternative,
    undoLastChange,
    resetDemo,
    importStateJson,
    toast,
    showToast,
    canUndo: state.undoStack.length > 0,
  };
}
