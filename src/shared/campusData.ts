import type { DemoScenario, Lecture, PeriodSlot, ResourceEntry, TimeInterval } from './types.ts';

/** Campus day runs 10:00 AM (600 min) to 1:00 PM (780 min) — 12–1 means 12 PM to 1 PM */
export const CAMPUS_DAY_START_MIN = 10 * 60; // 600
export const CAMPUS_DAY_END_MIN = 13 * 60;   // 780

export const PERIOD_SLOTS: PeriodSlot[] = [
  {
    id: '10-11',
    startMin: 600,
    endMin: 660,
    label: '10–11',
    longLabel: '10:00 AM – 11:00 AM',
  },
  {
    id: '11-12',
    startMin: 660,
    endMin: 720,
    label: '11–12',
    longLabel: '11:00 AM – 12:00 PM',
  },
  {
    id: '12-13',
    startMin: 720,
    endMin: 780,
    label: '12–1',
    longLabel: '12:00 PM – 1:00 PM',
  },
];

/**
 * Official competition timetable — exact records, zero invented entries.
 */
export const INITIAL_TIMETABLE: Lecture[] = [
  {
    id: 'lec-sya-dsa-10',
    originalStartMin: 600,
    originalEndMin: 660,
    originalFaculty: 'Patil',
    originalRoom: 'Room 301',
    startMin: 600,
    endMin: 660,
    className: 'SY-A',
    subject: 'DSA',
    faculty: 'Patil',
    room: 'Room 301',
    isLab: false,
    status: 'scheduled',
    subjectSuitabilityConfirmed: true,
    rescheduledTime: false,
    disruptionIds: [],
  },
  {
    id: 'lec-sya-dbms-11',
    originalStartMin: 660,
    originalEndMin: 720,
    originalFaculty: 'Kulkarni',
    originalRoom: 'Lab 2',
    startMin: 660,
    endMin: 720,
    className: 'SY-A',
    subject: 'DBMS Lab',
    faculty: 'Kulkarni',
    room: 'Lab 2',
    isLab: true,
    status: 'scheduled',
    subjectSuitabilityConfirmed: true,
    rescheduledTime: false,
    disruptionIds: [],
  },
  {
    id: 'lec-syb-dsa-11',
    originalStartMin: 660,
    originalEndMin: 720,
    originalFaculty: 'Patil',
    originalRoom: 'Room 302',
    startMin: 660,
    endMin: 720,
    className: 'SY-B',
    subject: 'DSA',
    faculty: 'Patil',
    room: 'Room 302',
    isLab: false,
    status: 'scheduled',
    subjectSuitabilityConfirmed: true,
    rescheduledTime: false,
    disruptionIds: [],
  },
  {
    id: 'lec-syb-maths-12',
    originalStartMin: 720,
    originalEndMin: 780,
    originalFaculty: 'Joshi',
    originalRoom: 'Room 302',
    startMin: 720,
    endMin: 780,
    className: 'SY-B',
    subject: 'Maths',
    faculty: 'Joshi',
    room: 'Room 302',
    isLab: false,
    status: 'scheduled',
    subjectSuitabilityConfirmed: true,
    rescheduledTime: false,
    disruptionIds: [],
  },
];

/**
 * Exact resource availability registry.
 * Unspecified availability is represented as explicitFreePeriods: [] and
 * is NEVER treated as free by the scheduling engine.
 */
export const RESOURCE_REGISTRY: ResourceEntry[] = [
  {
    id: 'fac-patil',
    name: 'Patil',
    displayName: 'Prof. Patil',
    type: 'faculty',
    aliases: ['patil', 'patil sir', 'prof patil', 'prof. patil', 'पाटील', 'पाटील सर'],
    explicitFreePeriods: [],
  },
  {
    id: 'fac-joshi',
    name: 'Joshi',
    displayName: 'Prof. Joshi',
    type: 'faculty',
    aliases: ['joshi', 'joshi sir', 'prof joshi', 'prof. joshi', 'जोशी', 'जोशी सर'],
    explicitFreePeriods: [{ startMin: 600, endMin: 720 }], // 10–12
  },
  {
    id: 'fac-deshmukh',
    name: 'Deshmukh',
    displayName: 'Prof. Deshmukh',
    type: 'faculty',
    aliases: ['deshmukh', 'deshmukh sir', 'prof deshmukh', 'prof. deshmukh', 'देशमुख', 'देशमुख सर'],
    explicitFreePeriods: [{ startMin: 660, endMin: 780 }], // 11–1 (11–13)
  },
  {
    id: 'fac-kulkarni',
    name: 'Kulkarni',
    displayName: 'Prof. Kulkarni',
    type: 'faculty',
    aliases: ['kulkarni', 'kulkarni sir', 'prof kulkarni', 'prof. kulkarni', 'कुलकर्णी', 'कुलकर्णी सर'],
    explicitFreePeriods: [{ startMin: 720, endMin: 780 }], // 12–1 (12–13)
  },
  {
    id: 'room-301',
    name: 'Room 301',
    displayName: 'Room 301',
    type: 'room',
    aliases: ['room 301', '301', 'class 301', 'classroom 301', 'रूम 301', 'खोली 301'],
    explicitFreePeriods: [],
  },
  {
    id: 'room-302',
    name: 'Room 302',
    displayName: 'Room 302',
    type: 'room',
    aliases: ['room 302', '302', 'class 302', 'classroom 302', 'रूम 302', 'खोली 302'],
    explicitFreePeriods: [],
  },
  {
    id: 'room-303',
    name: 'Room 303',
    displayName: 'Room 303',
    type: 'room',
    aliases: ['room 303', '303', 'class 303', 'classroom 303', 'रूम 303', 'खोली 303'],
    explicitFreePeriods: [{ startMin: 600, endMin: 780 }], // 10–1 (10–13)
  },
  {
    id: 'lab-1',
    name: 'Lab 1',
    displayName: 'Lab 1',
    type: 'lab',
    aliases: ['lab 1', 'lab1', 'laboratory 1', 'लॅब 1', 'लैब 1'],
    explicitFreePeriods: [{ startMin: 720, endMin: 780 }], // 12–1 (12–13)
  },
  {
    id: 'lab-2',
    name: 'Lab 2',
    displayName: 'Lab 2',
    type: 'lab',
    aliases: ['lab 2', 'lab2', 'laboratory 2', 'लॅब 2', 'लैब 2'],
    explicitFreePeriods: [],
  },
];

export const KNOWN_FACULTY = RESOURCE_REGISTRY.filter((r) => r.type === 'faculty');
export const KNOWN_ROOMS = RESOURCE_REGISTRY.filter((r) => r.type === 'room');
export const KNOWN_LABS = RESOURCE_REGISTRY.filter((r) => r.type === 'lab');

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'scenario-1',
    title: 'Scenario 1',
    label: 'Faculty absence',
    prompt: 'Patil sir is on leave after 11.',
    hint: 'Protects SY-A 10–11, finds substitute for SY-B DSA 11–12',
  },
  {
    id: 'scenario-2',
    title: 'Scenario 2',
    label: 'Laboratory failure',
    prompt: 'Lab 2 PCs are down today.',
    hint: 'Blocks ordinary classrooms, shows conditional 12–1 Lab 1 option',
  },
  {
    id: 'scenario-3',
    title: 'Scenario 3',
    label: 'Substitute unavailable',
    prompt: 'Deshmukh sir is also absent today.',
    hint: 'Detects invalidated recovery and re-routes to next valid faculty',
  },
  {
    id: 'scenario-4',
    title: 'Scenario 4',
    label: 'Classroom unavailable',
    prompt: 'Room 302 is unavailable after 12.',
    hint: 'Shifts SY-B Maths 12–1 cleanly to Room 303',
  },
  {
    id: 'scenario-5',
    title: 'Scenario 5',
    label: 'Ambiguous input',
    prompt: 'Sir is absent.',
    hint: 'Asks for clarification instead of guessing',
  },
];

export function formatHour12(hour24: number): string {
  if (hour24 === 12) return '12';
  if (hour24 > 12) return String(hour24 - 12);
  return String(hour24);
}

export function formatTimeShort(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const h12 = formatHour12(h);
  return m === 0 ? h12 : `${h12}:${String(m).padStart(2, '0')}`;
}

export function formatTimeRangeShort(startMin: number, endMin: number): string {
  return `${formatTimeShort(startMin)}–${formatTimeShort(endMin)}`;
}

export function formatTime12WithMeridiem(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatTimeRangeLong(startMin: number, endMin: number): string {
  return `${formatTime12WithMeridiem(startMin)} to ${formatTime12WithMeridiem(endMin)}`;
}

export function findResourceByName(input: string | null | undefined): ResourceEntry | undefined {
  if (!input) return undefined;
  const normalized = input.trim().toLowerCase().replace(/\s+/g, ' ');
  return RESOURCE_REGISTRY.find(
    (entry) =>
      entry.name.toLowerCase() === normalized ||
      entry.displayName.toLowerCase() === normalized ||
      entry.aliases.some((alias) => alias.toLowerCase() === normalized)
  );
}

export function formatShortRoom(roomName: string): string {
  return roomName.startsWith('Room ') ? roomName.slice(5) : roomName;
}

export function normalizeInterval(startHour: number, endHour: number): TimeInterval {
  // Campus hours run 10..13 where 1 means 13 (1 PM)
  const normHour = (h: number) => (h >= 1 && h <= 6 ? h + 12 : h);
  let s = normHour(startHour);
  let e = normHour(endHour);
  if (s < 10) s = 10;
  if (e > 13) e = 13;
  if (e <= s) e = Math.min(s + 1, 13);
  return { startMin: s * 60, endMin: e * 60 };
}

export function cloneLectures(lectures: Lecture[]): Lecture[] {
  return lectures.map((l) => ({
    ...l,
    disruptionIds: [...l.disruptionIds],
  }));
}
