import {
  CAMPUS_DAY_END_MIN,
  CAMPUS_DAY_START_MIN,
  cloneLectures,
  findResourceByName,
  formatTimeRangeLong,
  formatTimeRangeShort,
  KNOWN_FACULTY,
  KNOWN_LABS,
  KNOWN_ROOMS,
  PERIOD_SLOTS,
  RESOURCE_REGISTRY,
} from './campusData.ts';
import type {
  CandidateEvaluation,
  ConditionalAlternative,
  ConflictItem,
  DisruptionRecord,
  Lecture,
  LectureDecision,
  ParserEngine,
  RecoveryPlan,
  ResourceEntry,
  ResourceType,
  StudentNotice,
  ValidationReport,
} from './types.ts';

/**
 * Half-open interval overlap check: [aStart, aEnd) overlaps [bStart, bEnd).
 * Adjacent periods like 10–11 [600, 660) and 11–12 [660, 720) do NOT overlap.
 */
export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** Checks whether [startMin, endMin) is completely covered by a list of free intervals */
export function isCoveredByExplicitFree(
  resource: ResourceEntry,
  startMin: number,
  endMin: number
): boolean {
  if (resource.explicitFreePeriods.length === 0) return false;
  return resource.explicitFreePeriods.some(
    (slot) => slot.startMin <= startMin && slot.endMin >= endMin
  );
}

/** Checks whether a resource is unavailable due to any active disruption during [startMin, endMin) */
export function getBlockingDisruption(
  resourceName: string,
  startMin: number,
  endMin: number,
  disruptions: Array<{
    resourceName: string;
    startMin: number;
    endMin: number;
    reason?: string;
    status?: string;
  }>
) {
  return disruptions.find(
    (d) =>
      d.status !== 'reverted' &&
      d.resourceName.toLowerCase() === resourceName.toLowerCase() &&
      intervalsOverlap(startMin, endMin, d.startMin, d.endMin)
  );
}

/**
 * Independent full-timetable validator covering:
 * - Faculty conflicts
 * - Student-group conflicts
 * - Room conflicts
 * - Active disruption violations
 * - Laboratory compatibility violations
 * Unresolved sessions are reported separately so they are NEVER hidden.
 */
export function validateTimetable(
  lectures: Lecture[],
  activeDisruptions: Array<{
    resourceName: string;
    startMin: number;
    endMin: number;
    reason?: string;
    status?: string;
  }>
): ValidationReport {
  const facultyConflicts: ConflictItem[] = [];
  const studentGroupConflicts: ConflictItem[] = [];
  const roomConflicts: ConflictItem[] = [];
  const disruptionViolations: ConflictItem[] = [];
  const labViolations: ConflictItem[] = [];

  const activeLectures = lectures.filter((l) => l.status !== 'unresolved');
  const unresolvedLectureIds = lectures
    .filter((l) => l.status === 'unresolved')
    .map((l) => l.id);
  const pendingConfirmationLectureIds = lectures
    .filter((l) => l.status === 'pending_confirmation')
    .map((l) => l.id);

  // Pairwise interval-overlap checks across active scheduled lectures
  for (let i = 0; i < activeLectures.length; i++) {
    for (let j = i + 1; j < activeLectures.length; j++) {
      const a = activeLectures[i];
      const b = activeLectures[j];
      if (!intervalsOverlap(a.startMin, a.endMin, b.startMin, b.endMin)) continue;

      const overlapStart = Math.max(a.startMin, b.startMin);
      const overlapEnd = Math.min(a.endMin, b.endMin);
      const timeLabel = formatTimeRangeShort(overlapStart, overlapEnd);

      if (a.faculty.toLowerCase() === b.faculty.toLowerCase()) {
        facultyConflicts.push({
          id: `fac-${a.id}-${b.id}`,
          category: 'faculty',
          resourceOrGroup: a.faculty,
          timeLabel,
          lectureIds: [a.id, b.id],
          explanation: `${a.faculty} is assigned to both ${a.className} ${a.subject} and ${b.className} ${b.subject} during ${timeLabel}.`,
        });
      }

      if (a.className.toLowerCase() === b.className.toLowerCase()) {
        studentGroupConflicts.push({
          id: `cls-${a.id}-${b.id}`,
          category: 'student_group',
          resourceOrGroup: a.className,
          timeLabel,
          lectureIds: [a.id, b.id],
          explanation: `${a.className} has two overlapping sessions (${a.subject} and ${b.subject}) during ${timeLabel}.`,
        });
      }

      if (a.room.toLowerCase() === b.room.toLowerCase()) {
        roomConflicts.push({
          id: `rm-${a.id}-${b.id}`,
          category: 'room',
          resourceOrGroup: a.room,
          timeLabel,
          lectureIds: [a.id, b.id],
          explanation: `${a.room} is double-booked by ${a.className} ${a.subject} and ${b.className} ${b.subject} during ${timeLabel}.`,
        });
      }
    }
  }

  // Per-lecture disruption & lab compatibility checks
  for (const lec of activeLectures) {
    const facBlock = getBlockingDisruption(lec.faculty, lec.startMin, lec.endMin, activeDisruptions);
    if (facBlock) {
      disruptionViolations.push({
        id: `dis-fac-${lec.id}`,
        category: 'disruption',
        resourceOrGroup: lec.faculty,
        timeLabel: formatTimeRangeShort(lec.startMin, lec.endMin),
        lectureIds: [lec.id],
        explanation: `${lec.className} ${lec.subject} still uses unavailable faculty ${lec.faculty} (${formatTimeRangeShort(facBlock.startMin, facBlock.endMin)}).`,
      });
    }

    const roomBlock = getBlockingDisruption(lec.room, lec.startMin, lec.endMin, activeDisruptions);
    if (roomBlock) {
      disruptionViolations.push({
        id: `dis-room-${lec.id}`,
        category: 'disruption',
        resourceOrGroup: lec.room,
        timeLabel: formatTimeRangeShort(lec.startMin, lec.endMin),
        lectureIds: [lec.id],
        explanation: `${lec.className} ${lec.subject} still uses unavailable space ${lec.room} (${formatTimeRangeShort(roomBlock.startMin, roomBlock.endMin)}).`,
      });
    }

    if (lec.isLab) {
      const roomEntry = findResourceByName(lec.room);
      if (!roomEntry || roomEntry.type !== 'lab') {
        labViolations.push({
          id: `lab-${lec.id}`,
          category: 'lab_compatibility',
          resourceOrGroup: lec.room,
          timeLabel: formatTimeRangeShort(lec.startMin, lec.endMin),
          lectureIds: [lec.id],
          explanation: `${lec.className} ${lec.subject} requires a laboratory, but is assigned to ${lec.room}.`,
        });
      }
    }
  }

  const allChecksPassed =
    facultyConflicts.length === 0 &&
    studentGroupConflicts.length === 0 &&
    roomConflicts.length === 0 &&
    disruptionViolations.length === 0 &&
    labViolations.length === 0;

  return {
    allChecksPassed,
    facultyConflicts,
    studentGroupConflicts,
    roomConflicts,
    disruptionViolations,
    labViolations,
    unresolvedLectureIds,
    pendingConfirmationLectureIds,
  };
}

export interface NewDisruptionInput {
  rawMessage: string;
  parserEngine: ParserEngine;
  parserModel?: string;
  fallbackReason?: string;
  resourceType: ResourceType;
  resourceName: string;
  startMin: number;
  endMin: number;
  reason: string;
}

interface ResourceOption {
  faculty: string;
  room: string;
  facultyCandidate?: CandidateEvaluation;
  roomCandidate?: CandidateEvaluation;
  score: number;
}

/** Checks if a given faculty is free of overlapping active sessions in the schedule snapshot */
function facultyHasOverlap(
  facultyName: string,
  startMin: number,
  endMin: number,
  lectures: Lecture[],
  excludeId: string
): Lecture | undefined {
  return lectures.find(
    (l) =>
      l.id !== excludeId &&
      l.status !== 'unresolved' &&
      l.faculty.toLowerCase() === facultyName.toLowerCase() &&
      intervalsOverlap(startMin, endMin, l.startMin, l.endMin)
  );
}

/** Checks if a given room is free of overlapping active sessions in the schedule snapshot */
function roomHasOverlap(
  roomName: string,
  startMin: number,
  endMin: number,
  lectures: Lecture[],
  excludeId: string
): Lecture | undefined {
  return lectures.find(
    (l) =>
      l.id !== excludeId &&
      l.status !== 'unresolved' &&
      l.room.toLowerCase() === roomName.toLowerCase() &&
      intervalsOverlap(startMin, endMin, l.startMin, l.endMin)
  );
}

/** Checks if a given class has any overlapping active session in the schedule snapshot */
function classHasOverlap(
  className: string,
  startMin: number,
  endMin: number,
  lectures: Lecture[],
  excludeId: string
): Lecture | undefined {
  return lectures.find(
    (l) =>
      l.id !== excludeId &&
      l.status !== 'unresolved' &&
      l.className.toLowerCase() === className.toLowerCase() &&
      intervalsOverlap(startMin, endMin, l.startMin, l.endMin)
  );
}

function evaluateFacultyCandidates(
  lec: Lecture,
  allDisruptions: Array<{ resourceName: string; startMin: number; endMin: number; reason?: string; status?: string }>,
  baseLectures: Lecture[]
): CandidateEvaluation[] {
  const timeRange = formatTimeRangeShort(lec.startMin, lec.endMin);
  const evals: CandidateEvaluation[] = [];

  for (const fac of KNOWN_FACULTY) {
    const blocking = getBlockingDisruption(fac.name, lec.startMin, lec.endMin, allDisruptions);
    const overlap = facultyHasOverlap(fac.name, lec.startMin, lec.endMin, baseLectures, lec.id);
    const explicitlyFree = isCoveredByExplicitFree(fac, lec.startMin, lec.endMin);

    let accepted = false;
    let reason = '';

    if (blocking) {
      reason = `Unavailable due to active disruption (${blocking.reason || 'marked unavailable'} during ${formatTimeRangeShort(blocking.startMin, blocking.endMin)}).`;
    } else if (overlap) {
      reason = `Already scheduled for ${overlap.className} ${overlap.subject} in ${overlap.room} (${formatTimeRangeShort(overlap.startMin, overlap.endMin)}).`;
    } else if (!explicitlyFree) {
      const listed = fac.explicitFreePeriods.length
        ? fac.explicitFreePeriods.map((p) => formatTimeRangeShort(p.startMin, p.endMin)).join(', ')
        : 'none listed';
      reason = `Availability during ${timeRange} is not explicitly specified (listed free: ${listed}). Never assumed free.`;
    } else {
      accepted = true;
      reason = `Confirmed free during ${timeRange} with no overlapping lectures. Subject suitability requires coordinator confirmation.`;
    }

    evals.push({
      resourceName: fac.name,
      resourceType: 'faculty',
      timeRange,
      accepted,
      reason,
      requiresSuitabilityCheck: accepted && fac.name.toLowerCase() !== lec.originalFaculty.toLowerCase(),
      checks: {
        explicitlyFree,
        noOverlap: !overlap,
        notDisrupted: !blocking,
        typeCompatible: true,
      },
    });
  }

  return evals;
}

function evaluateRoomCandidates(
  lec: Lecture,
  allDisruptions: Array<{ resourceName: string; startMin: number; endMin: number; reason?: string; status?: string }>,
  baseLectures: Lecture[]
): CandidateEvaluation[] {
  const timeRange = formatTimeRangeShort(lec.startMin, lec.endMin);
  const allSpaces = lec.isLab ? [...KNOWN_LABS, ...KNOWN_ROOMS] : [...KNOWN_ROOMS, ...KNOWN_LABS];
  const evals: CandidateEvaluation[] = [];

  for (const space of allSpaces) {
    const typeCompatible = lec.isLab ? space.type === 'lab' : space.type === 'room';
    const blocking = getBlockingDisruption(space.name, lec.startMin, lec.endMin, allDisruptions);
    const overlap = roomHasOverlap(space.name, lec.startMin, lec.endMin, baseLectures, lec.id);
    const explicitlyFree = isCoveredByExplicitFree(space, lec.startMin, lec.endMin);

    let accepted = false;
    let reason = '';

    if (lec.isLab && space.type !== 'lab') {
      reason = `Ordinary classroom cannot host a laboratory session (${lec.subject}). Lab requirement preserved.`;
    } else if (!lec.isLab && space.type === 'lab') {
      reason = `Laboratory space reserved for lab sessions; ordinary classroom preferred for ${lec.subject}.`;
    } else if (blocking) {
      reason = `Unavailable due to active disruption (${blocking.reason || 'marked unavailable'} during ${formatTimeRangeShort(blocking.startMin, blocking.endMin)}).`;
    } else if (overlap) {
      reason = `Already occupied by ${overlap.className} ${overlap.subject} (${formatTimeRangeShort(overlap.startMin, overlap.endMin)}).`;
    } else if (!explicitlyFree) {
      const listed = space.explicitFreePeriods.length
        ? space.explicitFreePeriods.map((p) => formatTimeRangeShort(p.startMin, p.endMin)).join(', ')
        : 'none listed';
      reason = `Availability during ${timeRange} is not explicitly specified (listed free: ${listed}). Never assumed free.`;
    } else {
      accepted = true;
      reason = `Confirmed free during ${timeRange}, compatible room type, and no conflicting bookings.`;
    }

    evals.push({
      resourceName: space.name,
      resourceType: space.type,
      timeRange,
      accepted,
      reason,
      requiresSuitabilityCheck: false,
      checks: {
        explicitlyFree,
        noOverlap: !overlap,
        notDisrupted: !blocking,
        typeCompatible,
      },
    });
  }

  return evals;
}

/**
 * Look for a conditional alternative time slot (ONLY when no same-time solution exists).
 * Never auto-applied! Specifically handles cases like DBMS Lab 11–12 -> Lab 1 at 12–1
 * with Kulkarni, pending explicit SY-A availability confirmation.
 */
function findConditionalAlternative(
  lec: Lecture,
  allDisruptions: Array<{ resourceName: string; startMin: number; endMin: number; reason?: string; status?: string }>,
  otherLectures: Lecture[]
): ConditionalAlternative | undefined {
  const duration = lec.endMin - lec.startMin;

  for (const slot of PERIOD_SLOTS) {
    if (slot.startMin === lec.startMin && slot.endMin === lec.endMin) continue;
    if (slot.endMin - slot.startMin < duration) continue;

    const targetStart = slot.startMin;
    const targetEnd = slot.startMin + duration;
    const targetLabel = formatTimeRangeShort(targetStart, targetEnd);

    // Must not overlap an existing class assignment
    const classConflict = otherLectures.find(
      (o) =>
        o.id !== lec.id &&
        o.status !== 'unresolved' &&
        o.className.toLowerCase() === lec.className.toLowerCase() &&
        intervalsOverlap(targetStart, targetEnd, o.startMin, o.endMin)
    );
    if (classConflict) continue;

    // Evaluate faculty options at target slot
    const originalFac = findResourceByName(lec.originalFaculty);
    const facCandidates = originalFac
      ? [originalFac, ...KNOWN_FACULTY.filter((f) => f.name !== originalFac.name)]
      : [...KNOWN_FACULTY];

    const validFac = facCandidates.find((fac) => {
      if (getBlockingDisruption(fac.name, targetStart, targetEnd, allDisruptions)) return false;
      if (
        otherLectures.some(
          (o) =>
            o.id !== lec.id &&
            o.status !== 'unresolved' &&
            o.faculty.toLowerCase() === fac.name.toLowerCase() &&
            intervalsOverlap(targetStart, targetEnd, o.startMin, o.endMin)
        )
      ) {
        return false;
      }
      return isCoveredByExplicitFree(fac, targetStart, targetEnd);
    });
    if (!validFac) continue;

    // Evaluate room/lab options at target slot (strict lab compatibility)
    const spacePool = lec.isLab ? KNOWN_LABS : KNOWN_ROOMS;
    const validSpace = spacePool.find((space) => {
      if (getBlockingDisruption(space.name, targetStart, targetEnd, allDisruptions)) return false;
      if (
        otherLectures.some(
          (o) =>
            o.id !== lec.id &&
            o.status !== 'unresolved' &&
            o.room.toLowerCase() === space.name.toLowerCase() &&
            intervalsOverlap(targetStart, targetEnd, o.startMin, o.endMin)
        )
      ) {
        return false;
      }
      return isCoveredByExplicitFree(space, targetStart, targetEnd);
    });
    if (!validSpace) continue;

    const evidence = [
      `${validSpace.name} is explicitly listed as free during ${targetLabel} (${validSpace.explicitFreePeriods.map((p) => formatTimeRangeShort(p.startMin, p.endMin)).join(', ')}).`,
      `${validFac.name} is explicitly listed as free during ${targetLabel} (${validFac.explicitFreePeriods.map((p) => formatTimeRangeShort(p.startMin, p.endMin)).join(', ')}).`,
      `${lec.className} has no conflicting scheduled lecture during ${targetLabel} in the current timetable.`,
    ];

    return {
      lectureId: lec.id,
      suggestedStartMin: targetStart,
      suggestedEndMin: targetEnd,
      suggestedFaculty: validFac.name,
      suggestedRoom: validSpace.name,
      requirementNote: `Conditional only: ${lec.className}'s availability during ${formatTimeRangeLong(targetStart, targetEnd)} is not explicitly listed and must be confirmed before rescheduling.`,
      explanation: `${lec.subject} could conditionally move to ${targetLabel} in ${validSpace.name} with ${validFac.name}, because both ${validSpace.name} and ${validFac.name} are confirmed free during ${targetLabel}.`,
      availabilityEvidence: evidence,
    };
  }

  return undefined;
}

/**
 * Deterministic ranker for candidate faculty:
 * Prefer faculty with more remaining unscheduled free capacity / no immediately adjacent
 * lecture (so e.g. at 11–12, Deshmukh [free 11–1, no 12–1 lecture] ranks ahead of Joshi
 * [free 10–12, teaching SY-B Maths at 12–1]), keeping Joshi available for consecutive
 * disruptions like Scenario 3!
 */
function scoreFacultyCandidate(facName: string, lec: Lecture, allLectures: Lecture[]): number {
  let score = 100;
  // Prefer original faculty if somehow valid (e.g. room-only disruption)
  if (facName.toLowerCase() === lec.originalFaculty.toLowerCase()) score += 50;
  const entry = findResourceByName(facName);
  if (entry) {
    const totalFreeMinutes = entry.explicitFreePeriods.reduce(
      (sum, p) => sum + (p.endMin - p.startMin),
      0
    );
    const activeCount = allLectures.filter(
      (l) => l.id !== lec.id && l.status !== 'unresolved' && l.faculty.toLowerCase() === facName.toLowerCase()
    ).length;
    // Lower existing load & zero adjacent lectures = cleaner continuity
    score += totalFreeMinutes / 60 - activeCount * 20;
    const hasAdjacent = allLectures.some(
      (l) =>
        l.id !== lec.id &&
        l.status !== 'unresolved' &&
        l.faculty.toLowerCase() === facName.toLowerCase() &&
        (l.endMin === lec.startMin || l.startMin === lec.endMin)
    );
    if (hasAdjacent) score -= 15;
  }
  return score;
}

/**
 * Main deterministic constraint-based recovery solver.
 * Uses backtracking when multiple affected lectures compete for scarce resources.
 */
export function planDisruptionRecovery(
  currentLectures: Lecture[],
  existingDisruptions: DisruptionRecord[],
  newDisruption: NewDisruptionInput
): RecoveryPlan {
  const activeExisting = existingDisruptions.filter((d) => d.status === 'applied');
  const disruptionId = `dis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  // Validate current state BEFORE this disruption
  const validationBefore = validateTimetable(currentLectures, activeExisting);

  // Guard against inverted, zero-length, or out-of-window intervals if called directly
  if (
    !Number.isFinite(newDisruption.startMin) ||
    !Number.isFinite(newDisruption.endMin) ||
    newDisruption.startMin >= newDisruption.endMin ||
    newDisruption.startMin >= CAMPUS_DAY_END_MIN ||
    newDisruption.endMin <= CAMPUS_DAY_START_MIN
  ) {
    const proposedLectures = cloneLectures(currentLectures);
    return {
      disruption: {
        id: disruptionId,
        rawMessage: newDisruption.rawMessage,
        parserEngine: newDisruption.parserEngine,
        parserModel: newDisruption.parserModel,
        fallbackReason: newDisruption.fallbackReason,
        resourceType: newDisruption.resourceType,
        resourceName: newDisruption.resourceName,
        startMin: newDisruption.startMin,
        endMin: newDisruption.endMin,
        reason: newDisruption.reason,
      },
      decisions: [],
      proposedLectures,
      validationBefore,
      validationAfter: validationBefore,
      affectedCount: 0,
      resolvedCount: 0,
      pendingCount: 0,
      unresolvedCount: 0,
      invalidatedCount: 0,
      noImpactMessage: 'Disruption time window is invalid or outside official campus hours (10 AM – 1 PM). No changes were proposed.',
    };
  }

  const allDisruptions = [
    ...activeExisting,
    {
      id: disruptionId,
      resourceType: newDisruption.resourceType,
      resourceName: newDisruption.resourceName,
      startMin: newDisruption.startMin,
      endMin: newDisruption.endMin,
      reason: newDisruption.reason,
      status: 'applied' as const,
    },
  ];

  // Identify ALL lectures impacted by the new disruption OR still unresolved from previous disruptions
  const newlyAffected: Lecture[] = [];
  const invalidatedMap = new Map<string, string>(); // lectureId -> previously assigned substitute that broke

  for (const lec of currentLectures) {
    const matchesFaculty =
      newDisruption.resourceType === 'faculty' &&
      lec.faculty.toLowerCase() === newDisruption.resourceName.toLowerCase() &&
      intervalsOverlap(lec.startMin, lec.endMin, newDisruption.startMin, newDisruption.endMin);

    const matchesRoom =
      (newDisruption.resourceType === 'room' || newDisruption.resourceType === 'lab') &&
      lec.room.toLowerCase() === newDisruption.resourceName.toLowerCase() &&
      intervalsOverlap(lec.startMin, lec.endMin, newDisruption.startMin, newDisruption.endMin);

    // Also re-evaluate lectures that are currently unresolved ONLY if the resource is NOT what blocked them,
    // actually keep already-unresolved untouched unless directly matched so we stay minimal and focused.
    if (matchesFaculty || matchesRoom) {
      newlyAffected.push(lec);
      // Detect invalidated previous recovery: lecture was already rescued/pending using a substitute now disrupted
      if (
        (lec.status === 'rescued' || lec.status === 'pending_confirmation') &&
        ((matchesFaculty && lec.faculty.toLowerCase() !== lec.originalFaculty.toLowerCase()) ||
          (matchesRoom && lec.room.toLowerCase() !== lec.originalRoom.toLowerCase()))
      ) {
        invalidatedMap.set(lec.id, newDisruption.resourceName);
      }
    }
  }

  // If no lectures are affected by this disruption
  if (newlyAffected.length === 0) {
    const proposedLectures = cloneLectures(currentLectures);
    const validationAfter = validateTimetable(proposedLectures, allDisruptions);
    return {
      disruption: {
        id: disruptionId,
        rawMessage: newDisruption.rawMessage,
        parserEngine: newDisruption.parserEngine,
        parserModel: newDisruption.parserModel,
        fallbackReason: newDisruption.fallbackReason,
        resourceType: newDisruption.resourceType,
        resourceName: newDisruption.resourceName,
        startMin: newDisruption.startMin,
        endMin: newDisruption.endMin,
        reason: newDisruption.reason,
      },
      decisions: [],
      proposedLectures,
      validationBefore,
      validationAfter,
      affectedCount: 0,
      resolvedCount: 0,
      pendingCount: 0,
      unresolvedCount: 0,
      invalidatedCount: 0,
      noImpactMessage: `No scheduled lectures use ${newDisruption.resourceName} during ${formatTimeRangeLong(newDisruption.startMin, newDisruption.endMin)}. The disruption has been logged so future changes respect it.`,
    };
  }

  const affectedIds = new Set(newlyAffected.map((l) => l.id));
  const unaffectedLectures = currentLectures.filter((l) => !affectedIds.has(l.id));

  // Build candidate option lists per affected lecture (keeping unaffected lectures locked!)
  const optionsPerLecture = new Map<string, ResourceOption[]>();
  const facultyEvalsMap = new Map<string, CandidateEvaluation[]>();
  const roomEvalsMap = new Map<string, CandidateEvaluation[]>();

  for (const lec of newlyAffected) {
    const facBlocked = Boolean(
      getBlockingDisruption(lec.faculty, lec.startMin, lec.endMin, allDisruptions)
    );
    const roomBlocked = Boolean(
      getBlockingDisruption(lec.room, lec.startMin, lec.endMin, allDisruptions)
    );
    const needNewFac = facBlocked;
    const needNewRoom = roomBlocked;

    const facEvals = evaluateFacultyCandidates(lec, allDisruptions, unaffectedLectures);
    const roomEvals = evaluateRoomCandidates(lec, allDisruptions, unaffectedLectures);
    facultyEvalsMap.set(lec.id, facEvals);
    roomEvalsMap.set(lec.id, roomEvals);

    const validFacs = needNewFac
      ? facEvals
          .filter((c) => c.accepted)
          .sort((a, b) => scoreFacultyCandidate(b.resourceName, lec, currentLectures) - scoreFacultyCandidate(a.resourceName, lec, currentLectures))
      : [{ resourceName: lec.faculty, resourceType: 'faculty' as const, timeRange: formatTimeRangeShort(lec.startMin, lec.endMin), accepted: true, reason: 'Existing faculty unaffected.', requiresSuitabilityCheck: false, checks: { explicitlyFree: true, noOverlap: true, notDisrupted: true, typeCompatible: true } }];

    const validRooms = needNewRoom
      ? roomEvals.filter((c) => c.accepted)
      : [{ resourceName: lec.room, resourceType: (lec.isLab ? 'lab' : 'room') as ResourceType, timeRange: formatTimeRangeShort(lec.startMin, lec.endMin), accepted: true, reason: 'Existing room unaffected.', requiresSuitabilityCheck: false, checks: { explicitlyFree: true, noOverlap: true, notDisrupted: true, typeCompatible: true } }];

    const opts: ResourceOption[] = [];
    for (const f of validFacs) {
      for (const r of validRooms) {
        opts.push({
          faculty: f.resourceName,
          room: r.resourceName,
          facultyCandidate: needNewFac ? f : undefined,
          roomCandidate: needNewRoom ? r : undefined,
          score: scoreFacultyCandidate(f.resourceName, lec, currentLectures),
        });
      }
    }
    optionsPerLecture.set(lec.id, opts);
  }

  // Deterministic backtracking solver: maximize number of resolved lectures,
  // tie-break by highest total score (preferring minimal load & zero adjacent collisions)
  type PartialChoice = ResourceOption | null;
  let bestAssignment: PartialChoice[] = new Array(newlyAffected.length).fill(null);
  let bestResolvedCount = -1;
  let bestScore = -Infinity;

  const workingLectures = cloneLectures(unaffectedLectures);
  const currentAssignment: PartialChoice[] = new Array(newlyAffected.length).fill(null);

  function backtrack(idx: number, resolvedSoFar: number, scoreSoFar: number) {
    // Pruning: even if all remaining succeed, cannot beat best
    if (resolvedSoFar + (newlyAffected.length - idx) < bestResolvedCount) return;

    if (idx === newlyAffected.length) {
      if (
        resolvedSoFar > bestResolvedCount ||
        (resolvedSoFar === bestResolvedCount && scoreSoFar > bestScore)
      ) {
        bestResolvedCount = resolvedSoFar;
        bestScore = scoreSoFar;
        bestAssignment = [...currentAssignment];
      }
      return;
    }

    const lec = newlyAffected[idx];
    const opts = optionsPerLecture.get(lec.id) || [];

    for (const opt of opts) {
      // Check compatibility against already assigned affected lectures + unaffected
      if (facultyHasOverlap(opt.faculty, lec.startMin, lec.endMin, workingLectures, lec.id)) continue;
      if (roomHasOverlap(opt.room, lec.startMin, lec.endMin, workingLectures, lec.id)) continue;
      if (classHasOverlap(lec.className, lec.startMin, lec.endMin, workingLectures, lec.id)) continue;

      const assignedCopy: Lecture = {
        ...lec,
        faculty: opt.faculty,
        room: opt.room,
        status: 'rescued',
      };
      workingLectures.push(assignedCopy);
      currentAssignment[idx] = opt;
      backtrack(idx + 1, resolvedSoFar + 1, scoreSoFar + opt.score);
      workingLectures.pop();
    }

    // Option to leave this lecture unresolved (so backtracking can rescue others)
    currentAssignment[idx] = null;
    backtrack(idx + 1, resolvedSoFar, scoreSoFar);
  }

  backtrack(0, 0, 0);

  // Materialize proposed lectures and detailed explainable decisions
  const proposedLectures = cloneLectures(currentLectures);
  const decisions: LectureDecision[] = [];

  for (let i = 0; i < newlyAffected.length; i++) {
    const lec = newlyAffected[i];
    const chosen = bestAssignment[i];
    const targetIdx = proposedLectures.findIndex((p) => p.id === lec.id);
    const invalidatedResource = invalidatedMap.get(lec.id);
    const invalidatedPreviousRecovery = Boolean(invalidatedResource);
    const periodShort = formatTimeRangeShort(lec.startMin, lec.endMin);
    const periodLong = formatTimeRangeLong(lec.startMin, lec.endMin);

    const facChanged = chosen ? chosen.faculty.toLowerCase() !== lec.faculty.toLowerCase() : false;
    const roomChanged = chosen ? chosen.room.toLowerCase() !== lec.room.toLowerCase() : false;

    const facEvals = facultyEvalsMap.get(lec.id) || [];
    const roomEvals = roomEvalsMap.get(lec.id) || [];

    // Show relevant candidates (faculty disruption -> faculty candidates; room disruption -> room candidates; both -> merged)
    const needsFac = Boolean(getBlockingDisruption(lec.faculty, lec.startMin, lec.endMin, allDisruptions));
    const needsRoom = Boolean(getBlockingDisruption(lec.room, lec.startMin, lec.endMin, allDisruptions));
    const shownCandidates =
      needsFac && needsRoom
        ? [...facEvals, ...roomEvals]
        : needsFac
        ? facEvals
        : roomEvals;

    if (chosen) {
      const requiresSuitability =
        facChanged && chosen.faculty.toLowerCase() !== lec.originalFaculty.toLowerCase();
      const outcome = requiresSuitability ? 'pending_confirmation' : 'rescued';
      const changeKind =
        facChanged && roomChanged
          ? 'both'
          : facChanged
          ? 'faculty_substitution'
          : roomChanged
          ? 'room_reallocation'
          : 'none';

      const evidence: string[] = [];
      if (facChanged) {
        const fEntry = findResourceByName(chosen.faculty);
        const fListed = fEntry?.explicitFreePeriods
          .map((p) => formatTimeRangeLong(p.startMin, p.endMin))
          .join(', ');
        evidence.push(
          `${chosen.faculty} is explicitly free from ${fListed} and has no overlapping scheduled lecture during ${periodShort}.`
        );
      } else {
        evidence.push(`${chosen.faculty} remains assigned and unaffected during ${periodShort}.`);
      }

      if (roomChanged) {
        const rEntry = findResourceByName(chosen.room);
        const rListed = rEntry?.explicitFreePeriods
          .map((p) => formatTimeRangeLong(p.startMin, p.endMin))
          .join(', ');
        evidence.push(
          `${chosen.room} is explicitly free from ${rListed}, matches the ${lec.isLab ? 'laboratory' : 'classroom'} requirement, and has no overlapping booking.`
        );
      } else {
        evidence.push(`${chosen.room} remains available with no conflicting assignments.`);
      }

      evidence.push(`${lec.className} has no conflicting session during ${periodShort}.`);

      if (invalidatedPreviousRecovery && invalidatedResource) {
        evidence.unshift(
          `Previous substitute ${invalidatedResource} became unavailable, triggering automatic re-evaluation.`
        );
      }

      const reasonParts: string[] = [];
      if (facChanged) {
        reasonParts.push(
          `${chosen.faculty} is available during ${periodLong} with no overlapping lecture.`
        );
      }
      if (roomChanged) {
        reasonParts.push(
          `${chosen.room} is confirmed free during ${periodLong} and preserves ${lec.isLab ? 'lab' : 'classroom'} requirements.`
        );
      }
      reasonParts.push(`${lec.className} and ${chosen.room} have no conflicting assignments.`);
      if (requiresSuitability) {
        reasonParts.push(
          `Subject suitability for ${lec.subject} requires coordinator confirmation.`
        );
      }

      const validationChecks = [
        `Faculty check passed: ${chosen.faculty} has no overlap at ${periodShort}`,
        `Student-group check passed: ${lec.className} has no overlap at ${periodShort}`,
        `Room check passed: ${chosen.room} has no overlap at ${periodShort}`,
        lec.isLab
          ? `Lab compatibility passed: ${chosen.room} is a laboratory`
          : `Space compatibility passed: ${chosen.room} fits lecture requirements`,
      ];

      // Update proposed timetable entry
      proposedLectures[targetIdx] = {
        ...proposedLectures[targetIdx],
        previousFaculty: lec.faculty,
        previousRoom: lec.room,
        previousStartMin: lec.startMin,
        previousEndMin: lec.endMin,
        faculty: chosen.faculty,
        room: chosen.room,
        status: outcome,
        subjectSuitabilityConfirmed: !requiresSuitability,
        disruptionIds: Array.from(new Set([...lec.disruptionIds, disruptionId])),
        resolutionSummary: reasonParts.join(' '),
        pendingConditionalAlternative: undefined,
      };

      decisions.push({
        lectureId: lec.id,
        className: lec.className,
        subject: lec.subject,
        isLab: lec.isLab,
        originalPeriodLabel: periodShort,
        originalFaculty: lec.originalFaculty,
        originalRoom: lec.originalRoom,
        previousFaculty: lec.faculty,
        previousRoom: lec.room,
        previousStartMin: lec.startMin,
        previousEndMin: lec.endMin,
        proposedFaculty: chosen.faculty,
        proposedRoom: chosen.room,
        proposedStartMin: lec.startMin,
        proposedEndMin: lec.endMin,
        outcome,
        changeKind,
        invalidatedPreviousRecovery,
        invalidatedResource,
        requiresSuitabilityConfirmation: requiresSuitability,
        reasonForSelection: reasonParts.join(' '),
        availabilityEvidence: evidence,
        validationChecks,
        candidates: shownCandidates,
      });
    } else {
      // No valid same-time replacement found -> honest UNRESOLVED + optional conditional alternative
      const conditionalAlt = findConditionalAlternative(lec, allDisruptions, unaffectedLectures);

      const rejectedReasons = shownCandidates
        .filter((c) => !c.accepted)
        .map((c) => `${c.resourceName}: ${c.reason}`);

      const unresolvedExplanation = needsRoom && lec.isLab
        ? `No available laboratory exists during ${periodShort}. Ordinary classrooms cannot host ${lec.subject}, and no other lab is confirmed free during this slot.`
        : needsFac
        ? `No explicitly available, non-overlapping faculty member remains for ${lec.className} ${lec.subject} during ${periodShort}.`
        : `No explicitly available, compatible room remains for ${lec.className} ${lec.subject} during ${periodShort}.`;

      const confirmationHint = conditionalAlt
        ? `Confirm whether ${lec.className} is free during ${formatTimeRangeLong(conditionalAlt.suggestedStartMin, conditionalAlt.suggestedEndMin)} to move ${lec.subject} to ${conditionalAlt.suggestedRoom} with ${conditionalAlt.suggestedFaculty}.`
        : `Confirm additional faculty or room availability not currently listed in the official resource registry.`;

      proposedLectures[targetIdx] = {
        ...proposedLectures[targetIdx],
        status: 'unresolved',
        subjectSuitabilityConfirmed: false,
        disruptionIds: Array.from(new Set([...lec.disruptionIds, disruptionId])),
        resolutionSummary: unresolvedExplanation,
        pendingConditionalAlternative: conditionalAlt,
      };

      decisions.push({
        lectureId: lec.id,
        className: lec.className,
        subject: lec.subject,
        isLab: lec.isLab,
        originalPeriodLabel: periodShort,
        originalFaculty: lec.originalFaculty,
        originalRoom: lec.originalRoom,
        previousFaculty: lec.faculty,
        previousRoom: lec.room,
        previousStartMin: lec.startMin,
        previousEndMin: lec.endMin,
        proposedFaculty: null,
        proposedRoom: null,
        proposedStartMin: lec.startMin,
        proposedEndMin: lec.endMin,
        outcome: 'unresolved',
        changeKind: 'none',
        invalidatedPreviousRecovery,
        invalidatedResource,
        requiresSuitabilityConfirmation: false,
        reasonForSelection: unresolvedExplanation,
        availabilityEvidence: rejectedReasons.slice(0, 5),
        validationChecks: [
          `No valid conflict-free same-time assignment found for ${periodShort}`,
          lec.isLab
            ? 'Lab requirement preserved — ordinary classrooms excluded'
            : 'Explicit availability rule enforced — unspecified slots not assumed free',
        ],
        candidates: shownCandidates,
        conditionalAlternative: conditionalAlt,
        unresolvedExplanation,
        confirmationHint,
      });
    }
  }

  const validationAfter = validateTimetable(proposedLectures, allDisruptions);

  return {
    disruption: {
      id: disruptionId,
      rawMessage: newDisruption.rawMessage,
      parserEngine: newDisruption.parserEngine,
      parserModel: newDisruption.parserModel,
      fallbackReason: newDisruption.fallbackReason,
      resourceType: newDisruption.resourceType,
      resourceName: newDisruption.resourceName,
      startMin: newDisruption.startMin,
      endMin: newDisruption.endMin,
      reason: newDisruption.reason,
    },
    decisions,
    proposedLectures,
    validationBefore,
    validationAfter,
    affectedCount: decisions.length,
    resolvedCount: decisions.filter((d) => d.outcome === 'rescued').length,
    pendingCount: decisions.filter((d) => d.outcome === 'pending_confirmation').length,
    unresolvedCount: decisions.filter((d) => d.outcome === 'unresolved').length,
    invalidatedCount: decisions.filter((d) => d.invalidatedPreviousRecovery).length,
  };
}

/**
 * Generates real student notices directly from the current timetable state.
 */
export function generateStudentNotices(lectures: Lecture[]): StudentNotice[] {
  const notices: StudentNotice[] = [];
  const now = new Date().toISOString();

  for (const lec of lectures) {
    if (lec.status === 'scheduled') continue;

    const timeLong = formatTimeRangeLong(lec.startMin, lec.endMin);
    let message = '';

    if (lec.status === 'unresolved') {
      message = `Timetable Alert: ${lec.className} students, today's ${lec.subject} (${timeLong}) is currently unresolved due to a scheduling disruption. Please await further coordinator confirmation before attending.`;
    } else if (lec.rescheduledTime) {
      const origTime = formatTimeRangeShort(lec.originalStartMin, lec.originalEndMin);
      message = `Timetable Update: ${lec.className} students, today's ${lec.subject} (originally ${origTime}) has been rescheduled to ${timeLong} and will be conducted by ${lec.faculty} sir in ${lec.room}.`;
    } else if (lec.status === 'pending_confirmation') {
      message = `Timetable Notice (Pending Suitability Confirmation): ${lec.className} students, today's ${lec.subject} from ${timeLong} is provisionally assigned to ${lec.faculty} sir in ${lec.room}. Final confirmation from the coordinator is pending.`;
    } else {
      const facText = `${lec.faculty} sir`;
      message = `Timetable Update: ${lec.className} students, today's ${lec.subject} lecture from ${timeLong} will be conducted by ${facText} in ${lec.room}.`;
    }

    notices.push({
      id: `notice-${lec.id}`,
      lectureId: lec.id,
      className: lec.className,
      subject: lec.subject,
      timeLabel: formatTimeRangeShort(lec.startMin, lec.endMin),
      updatedFaculty: lec.status === 'unresolved' ? 'Unresolved' : lec.faculty,
      updatedRoom: lec.status === 'unresolved' ? 'Pending' : lec.room,
      status: lec.status,
      message,
      createdAt: now,
    });
  }

  return notices;
}

/**
 * Generates RFC-4180 compliant CSV export for the current timetable.
 */
export function buildTimetableCSV(lectures: Lecture[]): string {
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const headers = [
    'Time',
    'Class',
    'Subject',
    'Type',
    'Original Faculty',
    'Current Faculty',
    'Original Room',
    'Current Room',
    'Status',
    'Subject Suitability Confirmed',
  ];

  const rows = lectures.map((l) => [
    formatTimeRangeShort(l.startMin, l.endMin),
    l.className,
    l.subject,
    l.isLab ? 'Lab' : 'Lecture',
    l.originalFaculty,
    l.status === 'unresolved' ? 'UNRESOLVED' : l.faculty,
    l.originalRoom,
    l.status === 'unresolved' ? 'UNRESOLVED' : l.room,
    l.status,
    l.subjectSuitabilityConfirmed ? 'Yes' : 'No',
  ]);

  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}

export type MatrixCellState = 'free' | 'scheduled' | 'unavailable' | 'unspecified';

export interface MatrixCell {
  resourceName: string;
  slotId: string;
  state: MatrixCellState;
  detail: string;
  lecture?: Lecture;
  disruptionReason?: string;
}

/**
 * Computes the real-time 9 x 3 Resource Availability Matrix from current timetable & disruptions.
 */
export function buildAvailabilityMatrix(
  lectures: Lecture[],
  disruptions: DisruptionRecord[]
): MatrixCell[][] {
  const activeDisruptions = disruptions.filter((d) => d.status === 'applied');

  return RESOURCE_REGISTRY.map((resource) =>
    PERIOD_SLOTS.map((slot) => {
      const blocking = getBlockingDisruption(
        resource.name,
        slot.startMin,
        slot.endMin,
        activeDisruptions
      );
      if (blocking) {
        return {
          resourceName: resource.name,
          slotId: slot.id,
          state: 'unavailable' as MatrixCellState,
          detail: `Unavailable: ${blocking.reason || 'active disruption'} (${formatTimeRangeShort(blocking.startMin, blocking.endMin)})`,
          disruptionReason: blocking.reason,
        };
      }

      const assignedLecture = lectures.find(
        (l) =>
          l.status !== 'unresolved' &&
          intervalsOverlap(slot.startMin, slot.endMin, l.startMin, l.endMin) &&
          (resource.type === 'faculty'
            ? l.faculty.toLowerCase() === resource.name.toLowerCase()
            : l.room.toLowerCase() === resource.name.toLowerCase())
      );

      if (assignedLecture) {
        return {
          resourceName: resource.name,
          slotId: slot.id,
          state: 'scheduled' as MatrixCellState,
          detail: `${assignedLecture.className} · ${assignedLecture.subject} (${assignedLecture.faculty}, ${assignedLecture.room})`,
          lecture: assignedLecture,
        };
      }

      if (isCoveredByExplicitFree(resource, slot.startMin, slot.endMin)) {
        return {
          resourceName: resource.name,
          slotId: slot.id,
          state: 'free' as MatrixCellState,
          detail: `Confirmed free during ${slot.longLabel}`,
        };
      }

      return {
        resourceName: resource.name,
        slotId: slot.id,
        state: 'unspecified' as MatrixCellState,
        detail: `Availability not specified in official registry — never assumed free`,
      };
    })
  );
}

/**
 * Computes real dashboard KPIs from actual state (zero fake metrics).
 */
export function computeDashboardMetrics(lectures: Lecture[], disruptions: DisruptionRecord[]) {
  const activeDisruptions = disruptions.filter((d) => d.status === 'applied');
  const validation = validateTimetable(lectures, activeDisruptions);

  const totalLectures = lectures.length;
  const affectedLectures = lectures.filter((l) => l.status !== 'scheduled').length;
  const rescuedLectures = lectures.filter((l) => l.status === 'rescued').length;
  const pendingLectures = lectures.filter((l) => l.status === 'pending_confirmation').length;
  const unresolvedLectures = lectures.filter((l) => l.status === 'unresolved').length;
  const activeDisruptionCount = activeDisruptions.length;
  const schedulingConflicts =
    validation.facultyConflicts.length +
    validation.studentGroupConflicts.length +
    validation.roomConflicts.length +
    validation.disruptionViolations.length +
    validation.labViolations.length;

  // Rescue Score: null when no lectures are affected so UI shows a ready state instead of fake %
  const rescueScore: number | null =
    affectedLectures === 0
      ? null
      : Math.round((rescuedLectures / affectedLectures) * 100);

  // Availability-protected score (confirmed + pending confirmation) shown transparently alongside
  const protectedScore: number | null =
    affectedLectures === 0
      ? null
      : Math.round(((rescuedLectures + pendingLectures) / affectedLectures) * 100);

  // Timetable health breakdown for Recharts visualization
  const unaffectedCount = totalLectures - affectedLectures;
  const slotHealth = PERIOD_SLOTS.map((slot) => {
    const slotLectures = lectures.filter((l) =>
      intervalsOverlap(slot.startMin, slot.endMin, l.startMin, l.endMin)
    );
    return {
      period: slot.label,
      Scheduled: slotLectures.filter((l) => l.status === 'scheduled').length,
      Confirmed: slotLectures.filter((l) => l.status === 'rescued').length,
      Pending: slotLectures.filter((l) => l.status === 'pending_confirmation').length,
      Unresolved: slotLectures.filter((l) => l.status === 'unresolved').length,
    };
  });

  return {
    totalLectures,
    affectedLectures,
    rescuedLectures,
    pendingLectures,
    unresolvedLectures,
    unaffectedCount,
    activeDisruptionCount,
    schedulingConflicts,
    rescueScore,
    protectedScore,
    slotHealth,
    validation,
  };
}

const VALID_STATUSES = new Set(['scheduled', 'rescued', 'pending_confirmation', 'unresolved']);

/**
 * Runtime guard validating persisted/imported lecture records so malformed data
 * cannot corrupt timetable rendering or conflict validation.
 */
export function isValidLectureShape(val: unknown): val is Lecture {
  if (!val || typeof val !== 'object') return false;
  const v = val as Record<string, unknown>;
  if (
    typeof v.id !== 'string' ||
    !v.id.trim() ||
    typeof v.className !== 'string' ||
    !v.className.trim() ||
    typeof v.subject !== 'string' ||
    !v.subject.trim() ||
    typeof v.faculty !== 'string' ||
    !v.faculty.trim() ||
    typeof v.room !== 'string' ||
    !v.room.trim() ||
    typeof v.originalFaculty !== 'string' ||
    !v.originalFaculty.trim() ||
    typeof v.originalRoom !== 'string' ||
    !v.originalRoom.trim()
  ) {
    return false;
  }
  if (
    typeof v.startMin !== 'number' ||
    !Number.isFinite(v.startMin) ||
    typeof v.endMin !== 'number' ||
    !Number.isFinite(v.endMin) ||
    v.startMin >= v.endMin ||
    typeof v.originalStartMin !== 'number' ||
    !Number.isFinite(v.originalStartMin) ||
    typeof v.originalEndMin !== 'number' ||
    !Number.isFinite(v.originalEndMin) ||
    v.originalStartMin >= v.originalEndMin
  ) {
    return false;
  }
  if (
    typeof v.isLab !== 'boolean' ||
    typeof v.subjectSuitabilityConfirmed !== 'boolean' ||
    typeof v.rescheduledTime !== 'boolean'
  ) {
    return false;
  }
  if (typeof v.status !== 'string' || !VALID_STATUSES.has(v.status)) {
    return false;
  }
  if (!Array.isArray(v.disruptionIds) || !v.disruptionIds.every((id) => typeof id === 'string')) {
    return false;
  }
  return true;
}

/**
 * Checks whether an active disruption already covers the exact same resource and
 * overlapping time window (or fully encloses it) so duplicates are flagged honestly.
 */
export function isDuplicateActiveDisruption(
  disruptions: DisruptionRecord[],
  resourceName: string,
  startMin: number,
  endMin: number
): DisruptionRecord | undefined {
  return disruptions.find(
    (d) =>
      d.status === 'applied' &&
      d.resourceName.toLowerCase() === resourceName.toLowerCase() &&
      d.startMin <= startMin &&
      d.endMin >= endMin
  );
}

/**
 * Re-exports day bounds for convenience in consumers/tests.
 */
export const DAY_BOUNDS = {
  startMin: CAMPUS_DAY_START_MIN,
  endMin: CAMPUS_DAY_END_MIN,
};
