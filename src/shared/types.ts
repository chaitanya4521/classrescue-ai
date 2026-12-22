export type ResourceType = 'faculty' | 'room' | 'lab';

export type LectureStatus =
  | 'scheduled'
  | 'rescued'
  | 'pending_confirmation'
  | 'unresolved';

export type ParserEngine = 'gemini' | 'fallback';

export type NavSection =
  | 'overview'
  | 'timetable'
  | 'assistant'
  | 'availability'
  | 'conflicts'
  | 'history'
  | 'notices'
  | 'architecture'
  | 'settings';

export interface TimeInterval {
  /** Minutes since midnight (e.g. 600 = 10:00 AM, 720 = 12:00 PM, 780 = 1:00 PM) */
  startMin: number;
  endMin: number;
}

export interface PeriodSlot extends TimeInterval {
  id: string;
  label: string;
  longLabel: string;
}

export interface ResourceEntry {
  id: string;
  name: string;
  displayName: string;
  type: ResourceType;
  aliases: string[];
  explicitFreePeriods: TimeInterval[];
}

export interface Lecture {
  id: string;
  /** Original official assignment (never overwritten) */
  originalStartMin: number;
  originalEndMin: number;
  originalFaculty: string;
  originalRoom: string;
  /** Active current assignment */
  startMin: number;
  endMin: number;
  className: string;
  subject: string;
  faculty: string;
  room: string;
  isLab: boolean;
  /** Current status in the timetable */
  status: LectureStatus;
  /** Whether subject suitability has been explicitly confirmed by the coordinator */
  subjectSuitabilityConfirmed: boolean;
  /** Whether this session was conditionally rescheduled to a different time */
  rescheduledTime: boolean;
  /** Tracked disruption IDs that affected this lecture */
  disruptionIds: string[];
  /** Previous assigned faculty/room before the latest change (for strikethrough diff) */
  previousFaculty?: string;
  previousRoom?: string;
  previousStartMin?: number;
  previousEndMin?: number;
  /** Human-readable evidence generated deterministically */
  resolutionSummary?: string;
  /** Optional conditional alternative saved on unresolved sessions for later coordinator approval */
  pendingConditionalAlternative?: ConditionalAlternative;
}

export interface ParsedDisruption {
  resourceType: ResourceType | 'unknown' | null;
  resourceName: string | null;
  startHour: number | null; // 24-hour format (10, 11, 12, 13)
  endHour: number | null;   // 24-hour format (11, 12, 13)
  reason: string;
  clarificationRequired: boolean;
  clarificationQuestion: string | null;
  unknownResource?: boolean;
  detectedLanguage?: string;
}

export interface DisruptionRecord {
  id: string;
  timestamp: string;
  rawMessage: string;
  parserEngine: ParserEngine;
  parserModel?: string;
  fallbackReason?: string;
  resourceType: ResourceType;
  resourceName: string;
  startMin: number;
  endMin: number;
  reason: string;
  affectedLectureIds: string[];
  status: 'applied' | 'reverted';
  decisionSummary: string;
  changes: LectureDecision[];
}

export interface CandidateEvaluation {
  resourceName: string;
  resourceType: ResourceType;
  timeRange: string;
  accepted: boolean;
  reason: string;
  requiresSuitabilityCheck: boolean;
  checks: {
    explicitlyFree: boolean;
    noOverlap: boolean;
    notDisrupted: boolean;
    typeCompatible: boolean;
  };
}

export interface ConditionalAlternative {
  lectureId: string;
  suggestedStartMin: number;
  suggestedEndMin: number;
  suggestedFaculty: string;
  suggestedRoom: string;
  requirementNote: string;
  explanation: string;
  availabilityEvidence: string[];
}

export interface LectureDecision {
  lectureId: string;
  className: string;
  subject: string;
  isLab: boolean;
  originalPeriodLabel: string;
  originalFaculty: string;
  originalRoom: string;
  previousFaculty: string;
  previousRoom: string;
  previousStartMin: number;
  previousEndMin: number;
  proposedFaculty: string | null;
  proposedRoom: string | null;
  proposedStartMin: number;
  proposedEndMin: number;
  outcome: 'rescued' | 'pending_confirmation' | 'unresolved';
  changeKind: 'faculty_substitution' | 'room_reallocation' | 'both' | 'none';
  invalidatedPreviousRecovery: boolean;
  invalidatedResource?: string;
  requiresSuitabilityConfirmation: boolean;
  reasonForSelection: string;
  availabilityEvidence: string[];
  validationChecks: string[];
  candidates: CandidateEvaluation[];
  conditionalAlternative?: ConditionalAlternative;
  unresolvedExplanation?: string;
  confirmationHint?: string;
}

export interface ConflictItem {
  id: string;
  category: 'faculty' | 'student_group' | 'room' | 'disruption' | 'lab_compatibility';
  resourceOrGroup: string;
  timeLabel: string;
  lectureIds: string[];
  explanation: string;
}

export interface ValidationReport {
  allChecksPassed: boolean;
  facultyConflicts: ConflictItem[];
  studentGroupConflicts: ConflictItem[];
  roomConflicts: ConflictItem[];
  disruptionViolations: ConflictItem[];
  labViolations: ConflictItem[];
  unresolvedLectureIds: string[];
  pendingConfirmationLectureIds: string[];
}

export interface RecoveryPlan {
  disruption: {
    id: string;
    rawMessage: string;
    parserEngine: ParserEngine;
    parserModel?: string;
    fallbackReason?: string;
    resourceType: ResourceType;
    resourceName: string;
    startMin: number;
    endMin: number;
    reason: string;
  };
  decisions: LectureDecision[];
  proposedLectures: Lecture[];
  validationBefore: ValidationReport;
  validationAfter: ValidationReport;
  affectedCount: number;
  resolvedCount: number;
  pendingCount: number;
  unresolvedCount: number;
  invalidatedCount: number;
  noImpactMessage?: string;
}

export interface HistorySnapshot {
  id: string;
  timestamp: string;
  label: string;
  lectures: Lecture[];
  disruptions: DisruptionRecord[];
}

export interface CampusState {
  lectures: Lecture[];
  disruptions: DisruptionRecord[];
  undoStack: HistorySnapshot[];
  lastUpdated: string;
}

export interface StudentNotice {
  id: string;
  lectureId: string;
  className: string;
  subject: string;
  timeLabel: string;
  updatedFaculty: string;
  updatedRoom: string;
  status: LectureStatus;
  message: string;
  createdAt: string;
}

export interface DemoScenario {
  id: string;
  title: string;
  label: string;
  prompt: string;
  hint: string;
}

export interface AIHealthStatus {
  online: boolean;
  aiConfigured: boolean;
  model: string;
  checkedAt: string;
}
