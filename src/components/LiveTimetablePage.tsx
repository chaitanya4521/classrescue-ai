import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  LayoutList,
  Rows3,
} from 'lucide-react';
import {
  formatTimeRangeShort,
  INITIAL_TIMETABLE,
  PERIOD_SLOTS,
} from '../shared/campusData.ts';
import { buildTimetableCSV, intervalsOverlap } from '../shared/engine.ts';
import type { ConditionalAlternative, Lecture, NavSection } from '../shared/types.ts';

interface LiveTimetablePageProps {
  lectures: Lecture[];
  onConfirmSuitability: (lectureId: string) => void;
  onApplyConditional: (alt: ConditionalAlternative) => void;
  onNavigate: (section: NavSection) => void;
  showToast: (message: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function LiveTimetablePage({
  lectures,
  onConfirmSuitability,
  onApplyConditional,
  onNavigate,
  showToast,
}: LiveTimetablePageProps) {
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('table');

  const handleDownloadCSV = () => {
    const csv = buildTimetableCSV(lectures);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `classrescue-timetable-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Updated timetable exported as CSV.', 'success');
  };

  const getStatusStyle = (status: Lecture['status']) => {
    if (status === 'rescued') {
      return {
        row: 'bg-emerald-50/75 dark:bg-emerald-500/[0.09]',
        border: 'border-emerald-300/80 dark:border-emerald-500/35',
        label: 'Confirmed',
        text: 'text-emerald-700 dark:text-emerald-400',
      };
    }
    if (status === 'pending_confirmation') {
      return {
        row: 'bg-amber-50/75 dark:bg-amber-500/[0.09]',
        border: 'border-amber-300/80 dark:border-amber-500/35',
        label: 'Pending confirmation',
        text: 'text-amber-700 dark:text-amber-400',
      };
    }
    if (status === 'unresolved') {
      return {
        row: 'bg-red-50/75 dark:bg-red-500/[0.09]',
        border: 'border-red-300/80 dark:border-red-500/35',
        label: 'Unresolved',
        text: 'text-red-700 dark:text-red-400',
      };
    }
    return {
      row: '',
      border: 'border-slate-200 dark:border-[#1E2F4D]',
      label: 'Scheduled',
      text: 'text-slate-500 dark:text-slate-400',
    };
  };

  const modifiedCount = lectures.filter((l) => l.status !== 'scheduled').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 leading-tight">
            Live Timetable
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Side-by-side comparison of the baseline schedule and active recovery changes ({modifiedCount} modified).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-1">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              Table View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'timeline'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Rows3 className="h-3.5 w-3.5" />
              Timeline View
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#111C30] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#16233A] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Accessible Legend */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
          Confirmed replacement
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
          Pending confirmation
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
          Unresolved lecture
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-slate-400 dark:bg-slate-600" />
          Unaffected
        </span>
      </div>

      {viewMode === 'table' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
          {/* Original Timetable */}
          <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E2F4D] flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
                  Original Timetable
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Before disruptions · Official baseline
                </p>
              </div>
              <span className="font-mono text-[11.5px] tabular-nums text-slate-400 dark:text-slate-500">
                10 AM – 1 PM
              </span>
            </div>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-[13.5px] text-left">
                <thead className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0D1526] border-b border-slate-200 dark:border-[#1E2F4D]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Time</th>
                    <th className="px-3 py-3 font-medium">Class</th>
                    <th className="px-3 py-3 font-medium">Subject</th>
                    <th className="px-3 py-3 font-medium">Faculty</th>
                    <th className="px-5 py-3 font-medium">Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-[#1E2F4D]">
                  {INITIAL_TIMETABLE.map((orig) => (
                    <tr key={orig.id} className="h-[60px]">
                      <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatTimeRangeShort(orig.originalStartMin, orig.originalEndMin)}
                      </td>
                      <td className="px-3 py-3.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {orig.className}
                      </td>
                      <td className="px-3 py-3.5 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {orig.subject}
                      </td>
                      <td className="px-3 py-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {orig.originalFaculty}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {orig.originalRoom}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Updated Timetable */}
          <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E2F4D] flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
                  Updated Timetable
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                  After active recoveries · Live state
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('assistant')}
                className="text-xs font-medium text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
              >
                Report Disruption
              </button>
            </div>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-[13.5px] text-left">
                <thead className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0D1526] border-b border-slate-200 dark:border-[#1E2F4D]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Time</th>
                    <th className="px-3 py-3 font-medium">Class / Subject</th>
                    <th className="px-3 py-3 font-medium">Faculty</th>
                    <th className="px-3 py-3 font-medium">Room</th>
                    <th className="px-5 py-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-[#1E2F4D]">
                  {lectures.map((lec) => {
                    const style = getStatusStyle(lec.status);
                    const timeChanged =
                      lec.startMin !== lec.originalStartMin || lec.endMin !== lec.originalEndMin;
                    const facChanged = lec.faculty !== lec.originalFaculty;
                    const roomChanged = lec.room !== lec.originalRoom;

                    return (
                      <tr key={lec.id} className={`h-[60px] transition-colors ${style.row}`}>
                        <td className="px-5 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap">
                          {timeChanged ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="line-through text-slate-400">
                                {formatTimeRangeShort(lec.originalStartMin, lec.originalEndMin)}
                              </span>
                              <ArrowRight className="h-3 w-3 text-slate-400" />
                              <span className="font-semibold text-slate-900 dark:text-slate-50">
                                {formatTimeRangeShort(lec.startMin, lec.endMin)}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-700 dark:text-slate-300">
                              {formatTimeRangeShort(lec.startMin, lec.endMin)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {lec.className}{' '}
                            <span className="font-normal text-slate-400">·</span>{' '}
                            {lec.subject}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap text-xs">
                          {lec.status === 'unresolved' ? (
                            <span className="line-through text-red-600 dark:text-red-400">
                              {lec.originalFaculty}
                            </span>
                          ) : facChanged ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="line-through text-slate-400">
                                {lec.originalFaculty}
                              </span>
                              <ArrowRight className="h-3 w-3 text-slate-400" />
                              <span className="font-semibold text-slate-900 dark:text-slate-50">
                                {lec.faculty}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-700 dark:text-slate-300">{lec.faculty}</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap text-xs">
                          {lec.status === 'unresolved' ? (
                            <span className="line-through text-red-600 dark:text-red-400">
                              {lec.originalRoom}
                            </span>
                          ) : roomChanged ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="line-through text-slate-400">
                                {lec.originalRoom}
                              </span>
                              <ArrowRight className="h-3 w-3 text-slate-400" />
                              <span className="font-semibold text-slate-900 dark:text-slate-50">
                                {lec.room}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-700 dark:text-slate-300">{lec.room}</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <span className={`text-xs font-semibold ${style.text}`}>
                              {style.label}
                            </span>
                            {lec.status === 'pending_confirmation' && (
                              <button
                                type="button"
                                onClick={() => onConfirmSuitability(lec.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Confirm suitability
                              </button>
                            )}
                            {lec.status === 'unresolved' && lec.pendingConditionalAlternative && (
                              <button
                                type="button"
                                onClick={() => onApplyConditional(lec.pendingConditionalAlternative!)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
                              >
                                Confirm {lec.className} free at{' '}
                                {formatTimeRangeShort(
                                  lec.pendingConditionalAlternative.suggestedStartMin,
                                  lec.pendingConditionalAlternative.suggestedEndMin
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        /* Upgraded Visual Timeline View */
        <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 space-y-6">
          {/* Shared time ruler header */}
          <div className="hidden md:grid grid-cols-3 gap-4 pb-3 border-b border-slate-200 dark:border-[#1E2F4D]">
            {PERIOD_SLOTS.map((slot) => (
              <div key={`ruler-${slot.id}`} className="flex items-baseline justify-between">
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                  {slot.label}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {slot.longLabel}
                </span>
              </div>
            ))}
          </div>

          {['SY-A', 'SY-B'].map((group) => (
            <div key={group} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {group} Student Group
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {lectures.filter((l) => l.className === group).length} sessions
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {PERIOD_SLOTS.map((slot) => {
                  const slotLectures = lectures.filter(
                    (l) =>
                      l.className === group &&
                      intervalsOverlap(slot.startMin, slot.endMin, l.startMin, l.endMin)
                  );
                  return (
                    <div
                      key={`${group}-${slot.id}`}
                      className="rounded-xl border border-slate-200/80 dark:border-[#1E2F4D] bg-slate-50/70 dark:bg-[#0D1526] p-3.5 min-h-[136px] flex flex-col"
                    >
                      <div className="md:hidden font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 mb-2">
                        {slot.longLabel}
                      </div>
                      {slotLectures.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-[#1E2F4D] text-xs text-slate-400 dark:text-slate-500">
                          No session scheduled
                        </div>
                      ) : (
                        <div className="space-y-2.5 flex-1">
                          {slotLectures.map((lec) => {
                            const style = getStatusStyle(lec.status);
                            return (
                              <div
                                key={lec.id}
                                className={`h-full rounded-lg border p-3.5 flex flex-col justify-between ${style.border} ${
                                  style.row || 'bg-white dark:bg-[#111C30]'
                                }`}
                              >
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="text-[14px] font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                                      {lec.subject}
                                    </span>
                                    <span
                                      className={`text-[11px] font-semibold whitespace-nowrap ${style.text}`}
                                    >
                                      {style.label}
                                    </span>
                                  </div>
                                  <div className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                                    <div>
                                      Faculty:{' '}
                                      {lec.faculty !== lec.originalFaculty ? (
                                        <>
                                          <span className="line-through text-slate-400 mr-1">
                                            {lec.originalFaculty}
                                          </span>
                                          <span className="font-semibold text-slate-900 dark:text-slate-50">
                                            {lec.faculty}
                                          </span>
                                        </>
                                      ) : (
                                        <span className="font-medium">{lec.faculty}</span>
                                      )}
                                    </div>
                                    <div>
                                      Room:{' '}
                                      {lec.room !== lec.originalRoom ? (
                                        <>
                                          <span className="line-through text-slate-400 mr-1">
                                            {lec.originalRoom}
                                          </span>
                                          <span className="font-semibold text-slate-900 dark:text-slate-50">
                                            {lec.room}
                                          </span>
                                        </>
                                      ) : (
                                        <span className="font-medium">{lec.room}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {lec.status === 'pending_confirmation' && (
                                  <button
                                    type="button"
                                    onClick={() => onConfirmSuitability(lec.id)}
                                    className="mt-3 pt-2 border-t border-amber-200/70 dark:border-amber-500/20 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-cyan-400 hover:underline self-start"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    Confirm subject suitability
                                  </button>
                                )}
                                {lec.status === 'unresolved' && lec.pendingConditionalAlternative && (
                                  <button
                                    type="button"
                                    onClick={() => onApplyConditional(lec.pendingConditionalAlternative!)}
                                    className="mt-3 pt-2 border-t border-red-200/70 dark:border-red-500/25 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline self-start text-left"
                                  >
                                    Confirm {lec.className} free at{' '}
                                    {formatTimeRangeShort(
                                      lec.pendingConditionalAlternative.suggestedStartMin,
                                      lec.pendingConditionalAlternative.suggestedEndMin
                                    )}{' '}
                                    &amp; Reschedule
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
