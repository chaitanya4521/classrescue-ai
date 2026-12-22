import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Undo2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatTimeRangeShort } from '../shared/campusData.ts';
import type { computeDashboardMetrics } from '../shared/engine.ts';
import type { DisruptionRecord, Lecture, NavSection } from '../shared/types.ts';
import { RescueScoreRing } from './RescueScoreRing.tsx';

interface OverviewPageProps {
  lectures: Lecture[];
  disruptions: DisruptionRecord[];
  metrics: ReturnType<typeof computeDashboardMetrics>;
  onNavigate: (section: NavSection) => void;
  canUndo: boolean;
  onUndo: () => void;
  onReset: () => void;
  theme: 'dark' | 'light';
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
  }>;
  label?: string;
}

function HealthTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const visible = payload.filter((item) => (item.value ?? 0) > 0);
  const total = visible.reduce((sum, item) => sum + (item.value ?? 0), 0);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#0D1526] px-3.5 py-2.5 shadow-lg text-xs min-w-[164px]">
      <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-200 dark:border-[#1E2F4D]">
        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
          {label}
        </span>
        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {total} {total === 1 ? 'session' : 'sessions'}
        </span>
      </div>
      <div className="space-y-1">
        {visible.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewPage({
  lectures,
  disruptions,
  metrics,
  onNavigate,
  canUndo,
  onUndo,
  onReset,
  theme,
}: OverviewPageProps) {
  const activeDisruptions = disruptions.filter((d) => d.status === 'applied');
  const affectedLectures = lectures.filter((l) => l.status !== 'scheduled');

  // Impact Map aggregates real affected classes, faculty, and rooms
  const impactedClasses = Array.from(new Set(affectedLectures.map((l) => l.className)));
  const impactedFaculty = Array.from(
    new Set(
      activeDisruptions
        .filter((d) => d.resourceType === 'faculty')
        .map((d) => d.resourceName)
        .concat(
          affectedLectures
            .filter((l) => l.faculty !== l.originalFaculty)
            .map((l) => l.faculty)
        )
    )
  );
  const impactedSpaces = Array.from(
    new Set(
      activeDisruptions
        .filter((d) => d.resourceType === 'room' || d.resourceType === 'lab')
        .map((d) => d.resourceName)
        .concat(
          affectedLectures
            .filter((l) => l.room !== l.originalRoom)
            .map((l) => l.room)
        )
    )
  );

  const statCards = [
    {
      label: 'Total lectures',
      value: metrics.totalLectures,
      note: '10 AM – 1 PM schedule',
      valueClass: 'text-slate-900 dark:text-slate-50',
      dotClass: 'bg-indigo-500',
    },
    {
      label: 'Affected lectures',
      value: metrics.affectedLectures,
      note: metrics.affectedLectures === 0 ? 'None impacted' : 'Impacted today',
      valueClass:
        metrics.affectedLectures > 0
          ? 'text-indigo-600 dark:text-indigo-400'
          : 'text-slate-900 dark:text-slate-50',
      dotClass: 'bg-cyan-500',
    },
    {
      label: 'Rescued lectures',
      value: metrics.rescuedLectures,
      note:
        metrics.pendingLectures > 0
          ? `${metrics.pendingLectures} pending confirmation`
          : 'Confirmed fixes',
      valueClass:
        metrics.rescuedLectures > 0
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-slate-900 dark:text-slate-50',
      dotClass: 'bg-emerald-500',
    },
    {
      label: 'Unresolved lectures',
      value: metrics.unresolvedLectures,
      note: metrics.unresolvedLectures === 0 ? 'Zero open gaps' : 'Action needed',
      valueClass:
        metrics.unresolvedLectures > 0
          ? 'text-red-600 dark:text-red-400'
          : 'text-slate-900 dark:text-slate-50',
      dotClass: 'bg-red-500',
    },
    {
      label: 'Active disruptions',
      value: metrics.activeDisruptionCount,
      note: metrics.activeDisruptionCount === 0 ? 'Nominal state' : 'Persisted in state',
      valueClass:
        metrics.activeDisruptionCount > 0
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-slate-900 dark:text-slate-50',
      dotClass: 'bg-amber-500',
    },
    {
      label: 'Scheduling conflicts',
      value: metrics.schedulingConflicts,
      note: metrics.schedulingConflicts === 0 ? 'All active slots clear' : 'Open Radar',
      valueClass:
        metrics.schedulingConflicts > 0
          ? 'text-red-600 dark:text-red-400'
          : 'text-emerald-600 dark:text-emerald-400',
      dotClass: metrics.schedulingConflicts > 0 ? 'bg-red-500' : 'bg-emerald-500',
    },
  ];

  const axisColor = theme === 'dark' ? '#94A3B8' : '#475569';
  const gridColor = theme === 'dark' ? '#1C2B47' : '#E2E8F0';

  const healthLegend = [
    { label: 'Scheduled', color: '#6366F1' },
    { label: 'Confirmed', color: '#10B981' },
    { label: 'Pending', color: '#F59E0B' },
    { label: 'Unresolved', color: '#EF4444' },
  ];

  return (
    <div className="space-y-8">
      {/* Investor-grade Hero Band */}
      <section className="hero-ambient rounded-2xl border border-slate-200 dark:border-[#1E2F4D] bg-white/75 dark:bg-[#111C30]/80 p-6 sm:p-8 surface-card">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-indigo-600 dark:text-cyan-400 mb-2.5">
              JSPM&apos;s Rajarshi Shahu College of Engineering, Pune · AIgnite 2026
            </p>
            <h1
              className="text-3xl sm:text-[38px] font-semibold tracking-[-0.025em] text-slate-900 dark:text-slate-50 leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              Your campus. Always on schedule.
            </h1>
            <p className="mt-3 text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Detect disruptions, recover lectures and keep your campus running intelligently.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canUndo && (
              <button
                type="button"
                onClick={onUndo}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#0D1526] px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#16233A] transition-colors whitespace-nowrap shrink-0"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo Last Change
              </button>
            )}
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#0D1526] px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#16233A] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-500/25 transition-all whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Report Disruption
            </button>
          </div>
        </div>
      </section>

      {/* 6 Dynamic KPI Statistics Grid */}
      <section aria-label="Key timetable metrics" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="surface-card group rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-4.5 flex flex-col justify-between transition-all duration-150 hover:border-slate-300 dark:hover:border-[#2A4066]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {card.label}
              </span>
              <span className={`h-1.5 w-1.5 rounded-full shrink-0 opacity-75 ${card.dotClass}`} aria-hidden="true" />
            </div>
            <div
              className={`mt-3 font-mono text-[30px] font-semibold tracking-tight leading-none tabular-nums ${card.valueClass}`}
            >
              {card.value}
            </div>
            <span className="mt-2.5 text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
              {card.note}
            </span>
          </div>
        ))}
      </section>

      {/* Rescue Score Gauge + Timetable Health Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="surface-card lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Rescue Score
            </h2>
            <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
              Live calculation
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
            Share of disrupted sessions confirmed recovered without conflicts.
          </p>
          <div className="flex-1 flex items-center justify-center">
            <RescueScoreRing
              score={metrics.rescueScore}
              protectedScore={metrics.protectedScore}
              affectedCount={metrics.affectedLectures}
              rescuedCount={metrics.rescuedLectures}
              pendingCount={metrics.pendingLectures}
              unresolvedCount={metrics.unresolvedLectures}
            />
          </div>
        </section>

        <section className="surface-card lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Timetable Health by Period
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Session integrity across 10–11, 11–12, and 12–1 derived from active timetable state.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('timetable')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
            >
              Live Timetable
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mb-4 text-xs text-slate-600 dark:text-slate-400">
            {healthLegend.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
            ))}
          </div>

          <div className="flex-1 min-h-[248px] w-full">
            <ResponsiveContainer width="100%" height={252}>
              <BarChart
                data={metrics.slotHealth}
                barSize={44}
                margin={{ top: 8, right: 12, left: -20, bottom: 2 }}
              >
                <CartesianGrid
                  strokeDasharray="3 4"
                  stroke={gridColor}
                  vertical={false}
                />
                <XAxis
                  dataKey="period"
                  stroke={axisColor}
                  fontSize={12}
                  tickLine={false}
                  axisLine={{ stroke: gridColor }}
                  dy={6}
                />
                <YAxis
                  allowDecimals={false}
                  stroke={axisColor}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{
                    fill:
                      theme === 'dark'
                        ? 'rgba(99, 102, 241, 0.08)'
                        : 'rgba(99, 102, 241, 0.05)',
                    radius: 8,
                  }}
                  content={<HealthTooltip />}
                />
                <Bar dataKey="Scheduled" stackId="a" fill="#6366F1" radius={[3, 3, 3, 3]} />
                <Bar dataKey="Confirmed" stackId="a" fill="#10B981" radius={[3, 3, 3, 3]} />
                <Bar dataKey="Pending" stackId="a" fill="#F59E0B" radius={[3, 3, 3, 3]} />
                <Bar dataKey="Unresolved" stackId="a" fill="#EF4444" radius={[6, 6, 3, 3]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Bottom Row: Current Timetable Snapshot + Impact Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="surface-card lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-[#1E2F4D]">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Current Timetable Snapshot
              </h2>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {lectures.length} scheduled sessions · Official RSCOE sample dataset
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('timetable')}
              className="text-xs font-medium text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
            >
              Compare before/after
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-[13.5px] text-left">
              <thead className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50/90 dark:bg-[#0D1526] border-b border-slate-200 dark:border-[#1E2F4D]">
                <tr>
                  <th className="px-6 py-3 font-medium">Time</th>
                  <th className="px-3.5 py-3 font-medium">Class</th>
                  <th className="px-3.5 py-3 font-medium">Subject</th>
                  <th className="px-3.5 py-3 font-medium">Faculty</th>
                  <th className="px-3.5 py-3 font-medium">Room</th>
                  <th className="px-6 py-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-[#1E2F4D]">
                {lectures.map((lec) => {
                  const statusLabel =
                    lec.status === 'rescued'
                      ? 'Confirmed'
                      : lec.status === 'pending_confirmation'
                      ? 'Pending'
                      : lec.status === 'unresolved'
                      ? 'Unresolved'
                      : 'Scheduled';
                  const statusColor =
                    lec.status === 'rescued'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : lec.status === 'pending_confirmation'
                      ? 'text-amber-600 dark:text-amber-400'
                      : lec.status === 'unresolved'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400';

                  const facChanged = lec.faculty !== lec.originalFaculty && lec.status !== 'unresolved';
                  const roomChanged = lec.room !== lec.originalRoom && lec.status !== 'unresolved';

                  return (
                    <tr
                      key={lec.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#152238]/70 transition-colors"
                    >
                      <td className="px-6 py-3.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatTimeRangeShort(lec.startMin, lec.endMin)}
                      </td>
                      <td className="px-3.5 py-3.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {lec.className}
                      </td>
                      <td className="px-3.5 py-3.5 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {lec.subject}
                      </td>
                      <td className="px-3.5 py-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap text-xs">
                        {lec.status === 'unresolved' ? (
                          <span className="text-red-500 dark:text-red-400">—</span>
                        ) : facChanged ? (
                          <span className="inline-flex items-center gap-1">
                            <span className="line-through text-slate-400">{lec.originalFaculty}</span>
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <span className="font-semibold text-slate-900 dark:text-slate-50">{lec.faculty}</span>
                          </span>
                        ) : (
                          lec.faculty
                        )}
                      </td>
                      <td className="px-3.5 py-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap text-xs">
                        {lec.status === 'unresolved' ? (
                          <span className="text-red-500 dark:text-red-400">—</span>
                        ) : roomChanged ? (
                          <span className="inline-flex items-center gap-1">
                            <span className="line-through text-slate-400">{lec.originalRoom}</span>
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <span className="font-semibold text-slate-900 dark:text-slate-50">{lec.room}</span>
                          </span>
                        ) : (
                          lec.room
                        )}
                      </td>
                      <td
                        className={`px-6 py-3.5 text-xs font-medium text-right whitespace-nowrap ${statusColor}`}
                      >
                        {statusLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="surface-card lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Campus Impact Map
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('conflicts')}
                className="text-xs font-medium text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
              >
                Conflict Radar
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Student groups, faculty, and spaces touched by active disruptions.
            </p>

            {activeDisruptions.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-[#1E2F4D] px-6 py-8 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100/80 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mb-3">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Zero active impacts
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-[260px] mx-auto leading-relaxed">
                  Trigger a scenario or describe a disruption in the AI Rescue Assistant to trace live recovery dependencies.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline"
                >
                  Launch AI Rescue Assistant
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {[
                  { label: 'Affected student groups', values: impactedClasses, total: 2 },
                  { label: 'Faculty involved (disrupted or substituted)', values: impactedFaculty, total: 4 },
                  { label: 'Rooms & laboratories involved', values: impactedSpaces, total: 5 },
                ].map((row) => (
                  <div key={row.label} className="space-y-2 pb-3.5 border-b border-slate-200/80 dark:border-[#1E2F4D] last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">{row.label}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.values.length} / {row.total}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {row.values.length ? row.values.join(' · ') : 'None'}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-[#1A2942] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, (row.values.length / row.total) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-[#1E2F4D] flex items-center justify-between text-xs">
            {metrics.validation.allChecksPassed && metrics.unresolvedLectures === 0 ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                All scheduling checks passed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {metrics.unresolvedLectures > 0
                  ? `${metrics.unresolvedLectures} unresolved session`
                  : `${metrics.schedulingConflicts} conflict detected`}
              </span>
            )}
            <button
              type="button"
              onClick={() => onNavigate('availability')}
              className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium whitespace-nowrap"
            >
              Availability Matrix
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
