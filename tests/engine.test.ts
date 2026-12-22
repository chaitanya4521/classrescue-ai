import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneLectures,
  findResourceByName,
  INITIAL_TIMETABLE,
  RESOURCE_REGISTRY,
} from '../src/shared/campusData.ts';
import {
  buildAvailabilityMatrix,
  buildTimetableCSV,
  computeDashboardMetrics,
  generateStudentNotices,
  intervalsOverlap,
  isDuplicateActiveDisruption,
  isValidLectureShape,
  planDisruptionRecovery,
  validateTimetable,
} from '../src/shared/engine.ts';
import { parseDisruptionFallback } from '../src/shared/fallbackParser.ts';
import type { DisruptionRecord, Lecture } from '../src/shared/types.ts';

function toRecord(plan: ReturnType<typeof planDisruptionRecovery>): DisruptionRecord {
  return {
    id: plan.disruption.id,
    timestamp: new Date().toISOString(),
    rawMessage: plan.disruption.rawMessage,
    parserEngine: plan.disruption.parserEngine,
    resourceType: plan.disruption.resourceType,
    resourceName: plan.disruption.resourceName,
    startMin: plan.disruption.startMin,
    endMin: plan.disruption.endMin,
    reason: plan.disruption.reason,
    affectedLectureIds: plan.decisions.map((d) => d.lectureId),
    status: 'applied',
    decisionSummary: 'applied in test',
    changes: plan.decisions,
  };
}

describe('Official Competition Dataset Verification', () => {
  it('contains the exact 4 initial lectures', () => {
    assert.equal(INITIAL_TIMETABLE.length, 4);
    assert.deepEqual(
      INITIAL_TIMETABLE.map((l) => [l.startMin, l.endMin, l.className, l.subject, l.originalFaculty, l.originalRoom, l.isLab]),
      [
        [600, 660, 'SY-A', 'DSA', 'Patil', 'Room 301', false],
        [660, 720, 'SY-A', 'DBMS Lab', 'Kulkarni', 'Lab 2', true],
        [660, 720, 'SY-B', 'DSA', 'Patil', 'Room 302', false],
        [720, 780, 'SY-B', 'Maths', 'Joshi', 'Room 302', false],
      ]
    );
  });

  it('contains the exact 9 resources and treats 12-1 as 12 PM to 1 PM (720-780)', () => {
    assert.equal(RESOURCE_REGISTRY.length, 9);
    assert.deepEqual(findResourceByName('Joshi')?.explicitFreePeriods, [{ startMin: 600, endMin: 720 }]);
    assert.deepEqual(findResourceByName('Deshmukh')?.explicitFreePeriods, [{ startMin: 660, endMin: 780 }]);
    assert.deepEqual(findResourceByName('Kulkarni')?.explicitFreePeriods, [{ startMin: 720, endMin: 780 }]);
    assert.deepEqual(findResourceByName('Room 303')?.explicitFreePeriods, [{ startMin: 600, endMin: 780 }]);
    assert.deepEqual(findResourceByName('Lab 1')?.explicitFreePeriods, [{ startMin: 720, endMin: 780 }]);
    // Unspecified resources MUST have empty explicitFreePeriods
    assert.deepEqual(findResourceByName('Patil')?.explicitFreePeriods, []);
    assert.deepEqual(findResourceByName('Room 301')?.explicitFreePeriods, []);
    assert.deepEqual(findResourceByName('Room 302')?.explicitFreePeriods, []);
    assert.deepEqual(findResourceByName('Lab 2')?.explicitFreePeriods, []);
  });

  it('uses half-open intervals so adjacent slots do not overlap', () => {
    assert.equal(intervalsOverlap(600, 660, 660, 720), false); // 10-11 and 11-12
    assert.equal(intervalsOverlap(660, 720, 720, 780), false); // 11-12 and 12-1
    assert.equal(intervalsOverlap(660, 720, 690, 750), true);
  });
});

describe('Deterministic Scheduling & Recovery Engine', () => {
  it('handles Scenario 1: faculty replacement (Patil after 11)', () => {
    const plan = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'Patil sir is on leave after 11.',
      parserEngine: 'fallback',
      resourceType: 'faculty',
      resourceName: 'Patil',
      startMin: 660,
      endMin: 780,
      reason: 'Faculty leave',
    });

    assert.equal(plan.affectedCount, 1);
    const dec = plan.decisions[0];
    assert.equal(dec.lectureId, 'lec-syb-dsa-11');
    assert.equal(dec.proposedFaculty, 'Deshmukh');
    assert.equal(dec.proposedRoom, 'Room 302');
    assert.equal(dec.outcome, 'pending_confirmation');
    assert.equal(dec.requiresSuitabilityConfirmation, true);
    // SY-A DSA 10-11 remains untouched with Patil
    const sya = plan.proposedLectures.find((l) => l.id === 'lec-sya-dsa-10')!;
    assert.equal(sya.faculty, 'Patil');
    assert.equal(sya.status, 'scheduled');
    assert.equal(plan.validationAfter.allChecksPassed, true);
  });

  it('handles Scenario 4: room replacement (Room 302 after 12)', () => {
    const plan = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'Room 302 is unavailable after 12.',
      parserEngine: 'fallback',
      resourceType: 'room',
      resourceName: 'Room 302',
      startMin: 720,
      endMin: 780,
      reason: 'Unavailable',
    });

    assert.equal(plan.affectedCount, 1);
    const dec = plan.decisions[0];
    assert.equal(dec.lectureId, 'lec-syb-maths-12');
    assert.equal(dec.proposedRoom, 'Room 303');
    assert.equal(dec.proposedFaculty, 'Joshi');
    assert.equal(dec.outcome, 'rescued');
    assert.equal(dec.requiresSuitabilityConfirmation, false);
    // Room 301 must be rejected because its availability is unspecified
    const r301 = dec.candidates.find((c) => c.resourceName === 'Room 301')!;
    assert.equal(r301.accepted, false);
    assert.equal(plan.validationAfter.allChecksPassed, true);
  });

  it('handles Scenario 2: laboratory compatibility & conditional alternative (Lab 2 down)', () => {
    const plan = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'Lab 2 PCs are down today.',
      parserEngine: 'fallback',
      resourceType: 'lab',
      resourceName: 'Lab 2',
      startMin: 600,
      endMin: 780,
      reason: 'PCs down',
    });

    assert.equal(plan.affectedCount, 1);
    const dec = plan.decisions[0];
    assert.equal(dec.lectureId, 'lec-sya-dbms-11');
    assert.equal(dec.outcome, 'unresolved');
    assert.equal(dec.proposedRoom, null);
    // Ordinary classroom 303 must be rejected even though it is free 10-1
    const r303 = dec.candidates.find((c) => c.resourceName === 'Room 303')!;
    assert.equal(r303.accepted, false);
    assert.match(r303.reason, /classroom cannot host a laboratory/i);
    // Conditional alternative at 12-1 in Lab 1 with Kulkarni MUST be offered
    assert.ok(dec.conditionalAlternative);
    assert.equal(dec.conditionalAlternative.suggestedStartMin, 720);
    assert.equal(dec.conditionalAlternative.suggestedEndMin, 780);
    assert.equal(dec.conditionalAlternative.suggestedRoom, 'Lab 1');
    assert.equal(dec.conditionalAlternative.suggestedFaculty, 'Kulkarni');
  });

  it('handles consecutive disruptions and invalidated previous replacements (Scenario 1 -> Scenario 3)', () => {
    // First: Patil on leave after 11 -> Deshmukh replaces SY-B DSA 11-12
    const plan1 = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'Patil sir is on leave after 11.',
      parserEngine: 'fallback',
      resourceType: 'faculty',
      resourceName: 'Patil',
      startMin: 660,
      endMin: 780,
      reason: 'Leave',
    });
    const dis1 = toRecord(plan1);

    // Second: Deshmukh is also absent today -> invalidates prior recovery and re-routes to Joshi!
    const plan2 = planDisruptionRecovery(plan1.proposedLectures, [dis1], {
      rawMessage: 'Deshmukh sir is also absent today.',
      parserEngine: 'fallback',
      resourceType: 'faculty',
      resourceName: 'Deshmukh',
      startMin: 600,
      endMin: 780,
      reason: 'Absent',
    });

    assert.equal(plan2.invalidatedCount, 1);
    const dec2 = plan2.decisions[0];
    assert.equal(dec2.invalidatedPreviousRecovery, true);
    assert.equal(dec2.invalidatedResource, 'Deshmukh');
    assert.equal(dec2.proposedFaculty, 'Joshi');
    assert.equal(dec2.outcome, 'pending_confirmation');
    assert.equal(plan2.validationAfter.allChecksPassed, true);

    // Also verify prior fix for Room 302 survives a consecutive non-overlapping disruption
    const dis2 = toRecord(plan2);
    const plan3 = planDisruptionRecovery(plan2.proposedLectures, [dis1, dis2], {
      rawMessage: 'Room 302 is unavailable after 12.',
      parserEngine: 'fallback',
      resourceType: 'room',
      resourceName: 'Room 302',
      startMin: 720,
      endMin: 780,
      reason: 'Maintenance',
    });
    const sybDsa = plan3.proposedLectures.find((l) => l.id === 'lec-syb-dsa-11')!;
    const sybMaths = plan3.proposedLectures.find((l) => l.id === 'lec-syb-maths-12')!;
    assert.equal(sybDsa.faculty, 'Joshi'); // Preserved!
    assert.equal(sybMaths.room, 'Room 303'); // New fix applied!
    assert.equal(plan3.validationAfter.allChecksPassed, true);
  });

  it('handles no valid solution honestly when all eligible substitutes are unavailable', () => {
    const plan1 = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'Patil sir is absent after 11.',
      parserEngine: 'fallback',
      resourceType: 'faculty',
      resourceName: 'Patil',
      startMin: 660,
      endMin: 780,
      reason: 'Leave',
    });
    const dis1 = toRecord(plan1);

    const plan2 = planDisruptionRecovery(plan1.proposedLectures, [dis1], {
      rawMessage: 'Deshmukh sir is absent today.',
      parserEngine: 'fallback',
      resourceType: 'faculty',
      resourceName: 'Deshmukh',
      startMin: 600,
      endMin: 780,
      reason: 'Leave',
    });
    const dis2 = toRecord(plan2);

    const plan3 = planDisruptionRecovery(plan2.proposedLectures, [dis1, dis2], {
      rawMessage: 'Joshi sir is unavailable entire day.',
      parserEngine: 'fallback',
      resourceType: 'faculty',
      resourceName: 'Joshi',
      startMin: 600,
      endMin: 780,
      reason: 'Leave',
    });

    const dsaDecision = plan3.decisions.find((d) => d.lectureId === 'lec-syb-dsa-11')!;
    const mathsDecision = plan3.decisions.find((d) => d.lectureId === 'lec-syb-maths-12')!;
    // At 11-12 no faculty remains (Kulkarni teaches DBMS Lab 11-12) -> genuinely unresolved
    assert.equal(dsaDecision.outcome, 'unresolved');
    assert.equal(dsaDecision.proposedFaculty, null);
    // At 12-1 Kulkarni is explicitly free (12-1) -> valid provisional substitute
    assert.equal(mathsDecision.outcome, 'pending_confirmation');
    assert.equal(mathsDecision.proposedFaculty, 'Kulkarni');
    assert.equal(plan3.unresolvedCount, 1);
    assert.equal(plan3.validationAfter.allChecksPassed, true);
  });
});

describe('Conflict Validator (Faculty, Student Group, Room)', () => {
  it('detects teacher double-booking', () => {
    const bad = cloneLectures(INITIAL_TIMETABLE);
    bad[1].faculty = 'Patil'; // Kulkarni -> Patil at 11-12 (already teaching SY-B DSA)
    const report = validateTimetable(bad, []);
    assert.equal(report.allChecksPassed, false);
    assert.equal(report.facultyConflicts.length, 1);
  });

  it('detects student-group double-booking', () => {
    const bad = cloneLectures(INITIAL_TIMETABLE);
    bad[2].className = 'SY-A'; // SY-B -> SY-A at 11-12 (already has DBMS Lab)
    const report = validateTimetable(bad, []);
    assert.equal(report.allChecksPassed, false);
    assert.equal(report.studentGroupConflicts.length, 1);
  });

  it('detects room double-booking', () => {
    const bad = cloneLectures(INITIAL_TIMETABLE);
    bad[2].room = 'Lab 2'; // Room 302 -> Lab 2 at 11-12 (already booked by SY-A)
    const report = validateTimetable(bad, []);
    assert.equal(report.allChecksPassed, false);
    assert.equal(report.roomConflicts.length, 1);
  });
});

describe('Parser Edge Cases (Ambiguity, Unknown Resources, Multilingual)', () => {
  it('flags ambiguous input instead of guessing', () => {
    const parsed = parseDisruptionFallback('Sir is absent.');
    assert.equal(parsed.clarificationRequired, true);
    assert.equal(parsed.resourceName, null);
    assert.ok(parsed.clarificationQuestion);
  });

  it('flags unknown faculty and unknown room resources', () => {
    const p1 = parseDisruptionFallback('Mehta sir is absent today.');
    assert.equal(p1.clarificationRequired, true);
    assert.equal(p1.unknownResource, true);

    const p2 = parseDisruptionFallback('Room 405 is unavailable after 11.');
    assert.equal(p2.clarificationRequired, true);
    assert.equal(p2.unknownResource, true);
  });

  it('parses Hindi and Marathi disruption messages via fallback', () => {
    const hi = parseDisruptionFallback('पाटील सर 11 बजे के बाद अनुपस्थित हैं।');
    assert.equal(hi.clarificationRequired, false);
    assert.equal(hi.resourceName, 'Patil');
    assert.equal(hi.startHour, 11);
    assert.equal(hi.endHour, 13);

    const mr = parseDisruptionFallback('लॅब 2 आज बंद आहे.');
    assert.equal(mr.clarificationRequired, false);
    assert.equal(mr.resourceName, 'Lab 2');
    assert.equal(mr.startHour, 10);
    assert.equal(mr.endHour, 13);
  });
});

describe('Undo, Persistence Round-Trip, Notices, Matrix & Metrics', () => {
  it('returns ready state (null Rescue Score) when no disruptions exist', () => {
    const metrics = computeDashboardMetrics(INITIAL_TIMETABLE, []);
    assert.equal(metrics.rescueScore, null);
    assert.equal(metrics.affectedLectures, 0);
    assert.equal(metrics.schedulingConflicts, 0);
  });

  it('preserves full state across JSON serialize/deserialize (refresh persistence) and supports undo snapshot restore', () => {
    const snapshotLectures: Lecture[] = cloneLectures(INITIAL_TIMETABLE);
    const plan = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'Room 302 is unavailable after 12.',
      parserEngine: 'fallback',
      resourceType: 'room',
      resourceName: 'Room 302',
      startMin: 720,
      endMin: 780,
      reason: 'Maintenance',
    });
    const record = toRecord(plan);
    const persisted = JSON.stringify({
      lectures: plan.proposedLectures,
      disruptions: [record],
      undoStack: [{ id: 'snap-1', timestamp: record.timestamp, label: 'Undo', lectures: snapshotLectures, disruptions: [] }],
    });

    const restored = JSON.parse(persisted);
    assert.equal(restored.lectures.find((l: Lecture) => l.id === 'lec-syb-maths-12').room, 'Room 303');
    assert.equal(restored.disruptions.length, 1);

    // Undo restores exact original room and empty disruption list
    const afterUndo = restored.undoStack.pop();
    assert.equal(afterUndo.lectures.find((l: Lecture) => l.id === 'lec-syb-maths-12').room, 'Room 302');
    assert.equal(afterUndo.disruptions.length, 0);

    // Notices, availability matrix, and CSV stay synchronized
    const notices = generateStudentNotices(restored.lectures);
    assert.equal(notices.length, 1);
    assert.match(notices[0].message, /Room 303/);

    const matrix = buildAvailabilityMatrix(restored.lectures, restored.disruptions);
    assert.equal(matrix.length, 9);
    assert.equal(matrix[0].length, 3);

    const csv = buildTimetableCSV(restored.lectures);
    assert.match(csv, /Room 303/);
  });
});

describe('Strict Judge Edge-Case Audit', () => {
  it('parses AM/PM and :00 time expressions accurately', () => {
    const p1 = parseDisruptionFallback('Patil sir is on leave 10am to 11am.');
    assert.equal(p1.clarificationRequired, false);
    assert.equal(p1.resourceName, 'Patil');
    assert.equal(p1.startHour, 10);
    assert.equal(p1.endHour, 11);

    const p2 = parseDisruptionFallback('Room 302 unavailable 11 AM - 12 PM');
    assert.equal(p2.clarificationRequired, false);
    assert.equal(p2.resourceName, 'Room 302');
    assert.equal(p2.startHour, 11);
    assert.equal(p2.endHour, 12);

    const p3 = parseDisruptionFallback('Room 302 unavailable after 12 PM');
    assert.equal(p3.clarificationRequired, false);
    assert.equal(p3.startHour, 12);
    assert.equal(p3.endHour, 13);

    const p4 = parseDisruptionFallback('Patil sir absent 11:00 to 12:00');
    assert.equal(p4.clarificationRequired, false);
    assert.equal(p4.startHour, 11);
    assert.equal(p4.endHour, 12);
  });

  it('flags out-of-hours and inverted time ranges for clarification', () => {
    const afterEnd = parseDisruptionFallback('Patil sir is unavailable after 1 PM.');
    assert.equal(afterEnd.clarificationRequired, true);
    assert.ok(afterEnd.clarificationQuestion);

    const inverted = parseDisruptionFallback('Room 302 unavailable 12 to 11.');
    assert.equal(inverted.clarificationRequired, true);
    assert.ok(inverted.clarificationQuestion);
  });

  it('guards planDisruptionRecovery against inverted or out-of-window intervals', () => {
    const plan = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'bad range',
      parserEngine: 'fallback',
      resourceType: 'faculty',
      resourceName: 'Patil',
      startMin: 720,
      endMin: 660,
      reason: 'Invalid',
    });
    assert.equal(plan.affectedCount, 0);
    assert.equal(plan.decisions.length, 0);
    assert.equal(plan.validationAfter.allChecksPassed, true);
  });

  it('detects laboratory compatibility violations in validateTimetable', () => {
    const bad = cloneLectures(INITIAL_TIMETABLE);
    bad[1].room = 'Room 303'; // DBMS Lab assigned to ordinary classroom
    const report = validateTimetable(bad, []);
    assert.equal(report.allChecksPassed, false);
    assert.equal(report.labViolations.length, 1);
  });

  it('detects active disruption violations in validateTimetable', () => {
    const dis: DisruptionRecord = {
      id: 'dis-active-1',
      timestamp: new Date().toISOString(),
      rawMessage: 'Patil absent after 11',
      parserEngine: 'fallback',
      resourceType: 'faculty',
      resourceName: 'Patil',
      startMin: 660,
      endMin: 780,
      reason: 'Leave',
      affectedLectureIds: ['lec-syb-dsa-11'],
      status: 'applied',
      decisionSummary: 'test',
      changes: [],
    };
    const report = validateTimetable(INITIAL_TIMETABLE, [dis]);
    assert.equal(report.allChecksPassed, false);
    assert.equal(report.disruptionViolations.length, 1);
  });

  it('detects duplicate active disruptions covering the same resource and window', () => {
    const dis: DisruptionRecord = {
      id: 'dis-dup-1',
      timestamp: new Date().toISOString(),
      rawMessage: 'Room 302 unavailable 10-1',
      parserEngine: 'fallback',
      resourceType: 'room',
      resourceName: 'Room 302',
      startMin: 600,
      endMin: 780,
      reason: 'Maintenance',
      affectedLectureIds: [],
      status: 'applied',
      decisionSummary: 'test',
      changes: [],
    };
    assert.ok(isDuplicateActiveDisruption([dis], 'Room 302', 720, 780));
    assert.ok(isDuplicateActiveDisruption([dis], 'room 302', 600, 780));
    assert.equal(isDuplicateActiveDisruption([dis], 'Room 303', 720, 780), undefined);
    assert.equal(isDuplicateActiveDisruption([{ ...dis, status: 'reverted' }], 'Room 302', 720, 780), undefined);
  });

  it('rejects malformed lecture shapes from persisted/imported JSON', () => {
    assert.equal(isValidLectureShape(INITIAL_TIMETABLE[0]), true);
    assert.equal(isValidLectureShape(null), false);
    assert.equal(isValidLectureShape({ ...INITIAL_TIMETABLE[0], status: 'hacked' }), false);
    assert.equal(isValidLectureShape({ ...INITIAL_TIMETABLE[0], startMin: 720, endMin: 660 }), false);
    assert.equal(isValidLectureShape({ ...INITIAL_TIMETABLE[0], isLab: 'yes' }), false);
    assert.equal(isValidLectureShape({ ...INITIAL_TIMETABLE[0], disruptionIds: 'none' }), false);
    assert.equal(isValidLectureShape({ ...INITIAL_TIMETABLE[0], room: '' }), false);
  });

  it('persists pendingConditionalAlternative on unresolved Lab 2 session', () => {
    const plan = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'Lab 2 PCs are down today.',
      parserEngine: 'fallback',
      resourceType: 'lab',
      resourceName: 'Lab 2',
      startMin: 600,
      endMin: 780,
      reason: 'Hardware outage',
    });
    const dbms = plan.proposedLectures.find((l) => l.id === 'lec-sya-dbms-11')!;
    assert.equal(dbms.status, 'unresolved');
    assert.ok(dbms.pendingConditionalAlternative);
    assert.equal(dbms.pendingConditionalAlternative.suggestedRoom, 'Lab 1');
    assert.equal(dbms.pendingConditionalAlternative.suggestedStartMin, 720);
    assert.equal(dbms.pendingConditionalAlternative.suggestedEndMin, 780);
  });

  it('marks all 4 lectures unresolved without inventing substitutes when all 4 faculty are absent', () => {
    const disAll: DisruptionRecord[] = ['Patil', 'Deshmukh', 'Joshi', 'Kulkarni'].map((name, i) => ({
      id: `dis-all-${i}`,
      timestamp: new Date().toISOString(),
      rawMessage: `${name} absent`,
      parserEngine: 'fallback' as const,
      resourceType: 'faculty' as const,
      resourceName: name,
      startMin: 600,
      endMin: 780,
      reason: 'Leave',
      affectedLectureIds: [],
      status: 'applied' as const,
      decisionSummary: 'test',
      changes: [],
    }));
    // Apply sequentially starting from Patil -> Deshmukh -> Joshi -> Kulkarni
    let lectures = cloneLectures(INITIAL_TIMETABLE);
    let applied: DisruptionRecord[] = [];
    for (const dis of disAll) {
      const plan = planDisruptionRecovery(lectures, applied, {
        rawMessage: dis.rawMessage,
        parserEngine: 'fallback',
        resourceType: dis.resourceType,
        resourceName: dis.resourceName,
        startMin: dis.startMin,
        endMin: dis.endMin,
        reason: dis.reason,
      });
      lectures = plan.proposedLectures;
      applied = [toRecord(plan), ...applied];
    }
    assert.equal(lectures.every((l) => l.status === 'unresolved'), true);
    assert.equal(validateTimetable(lectures, applied).allChecksPassed, true);
  });

  it('reallocates multiple lectures impacted by full-day Room 302 outage without conflict', () => {
    const plan = planDisruptionRecovery(INITIAL_TIMETABLE, [], {
      rawMessage: 'Room 302 is unavailable today.',
      parserEngine: 'fallback',
      resourceType: 'room',
      resourceName: 'Room 302',
      startMin: 600,
      endMin: 780,
      reason: 'Maintenance',
    });
    assert.equal(plan.affectedCount, 2);
    assert.equal(plan.resolvedCount, 2);
    assert.equal(plan.unresolvedCount, 0);
    const dsa = plan.proposedLectures.find((l) => l.id === 'lec-syb-dsa-11')!;
    const maths = plan.proposedLectures.find((l) => l.id === 'lec-syb-maths-12')!;
    assert.equal(dsa.room, 'Room 303');
    assert.equal(maths.room, 'Room 303');
    assert.equal(plan.validationAfter.allChecksPassed, true);
  });
});
