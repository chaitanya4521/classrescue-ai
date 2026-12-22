import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { formatTimeRangeShort } from '../shared/campusData.ts';
import type { computeDashboardMetrics } from '../shared/engine.ts';
import type { ConditionalAlternative, ConflictItem, Lecture, NavSection } from '../shared/types.ts';

interface ConflictRadarPageProps {
  lectures: Lecture[];
  metrics: ReturnType<typeof computeDashboardMetrics>;
  onApplyConditional: (alt: ConditionalAlternative) => void;
  onNavigate: (section: NavSection) => void;
}

export function ConflictRadarPage({
  lectures,
  metrics,
  onApplyConditional,
  onNavigate,
}: ConflictRadarPageProps) {
  const { validation } = metrics;
  const unresolvedLectures = lectures.filter((l) => l.status === 'unresolved');
  const pendingLectures = lectures.filter((l) => l.status === 'pending_confirmation');

  const checkCards: Array<{
    title: string;
    description: string;
    items: ConflictItem[];
  }> = [
    {
      title: 'Faculty conflicts',
      description:
        'Ensures no faculty member is double-booked across overlapping time intervals.',
      items: validation.facultyConflicts,
    },
    {
      title: 'Student-group conflicts',
      description:
        'Ensures SY-A and SY-B never have overlapping scheduled sessions.',
      items: validation.studentGroupConflicts,
    },
    {
      title: 'Room conflicts',
      description:
        'Ensures no classroom or laboratory hosts two simultaneous sessions.',
      items: validation.roomConflicts,
    },
  ];

  const extraViolations = [
    ...validation.disruptionViolations,
    ...validation.labViolations,
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 leading-tight">
          Conflict Radar
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Independent interval-overlap verification across active sessions. Unresolved lectures are reported separately so gaps are never hidden.
        </p>
      </div>

      {/* Overall Status Banner */}
      {validation.allChecksPassed ? (
        <section className="surface-card rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/75 dark:bg-emerald-500/[0.09] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-semibold text-emerald-950 dark:text-emerald-100">
                All scheduling checks passed
              </h2>
              <p className="text-xs text-emerald-800/85 dark:text-emerald-300/85 mt-0.5 leading-relaxed">
                Zero overlapping faculty, student-group, or room conflicts exist among active scheduled sessions.
              </p>
            </div>
          </div>
          {unresolvedLectures.length > 0 && (
            <span className="text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap shrink-0">
              {unresolvedLectures.length} unresolved {unresolvedLectures.length === 1 ? 'session' : 'sessions'} listed below
            </span>
          )}
        </section>
      ) : (
        <section className="surface-card rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50/75 dark:bg-red-500/[0.1] p-5 flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-[15.5px] font-semibold text-red-950 dark:text-red-100">
              Scheduling conflicts detected
            </h2>
            <p className="text-xs text-red-800/85 dark:text-red-300/85 mt-0.5">
              Inspect the flagged constraints below and resolve them using the AI Rescue Assistant.
            </p>
          </div>
        </section>
      )}

      {/* Three independent conflict checks */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {checkCards.map((card) => {
          const ok = card.items.length === 0;
          return (
            <section
              key={card.title}
              className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        ok
                          ? 'bg-emerald-100/80 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-100/80 dark:bg-red-500/15 text-red-600 dark:text-red-400'
                      }`}
                    >
                      {ok ? (
                        <ShieldCheck className="h-[18px] w-[18px]" />
                      ) : (
                        <ShieldAlert className="h-[18px] w-[18px]" />
                      )}
                    </div>
                    <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-slate-50">
                      {card.title}
                    </h3>
                  </div>
                  <span
                    className={`font-mono text-lg font-semibold tabular-nums leading-none ${
                      ok
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {card.items.length}
                  </span>
                </div>
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {card.description}
                </p>
              </div>

              <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-[#1E2F4D]">
                {ok ? (
                  <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    No overlaps detected
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {card.items.map((item) => (
                      <li
                        key={item.id}
                        className="text-xs text-red-700 dark:text-red-300 leading-snug"
                      >
                        <span className="font-mono">{item.timeLabel}</span> · {item.explanation}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Extra disruption / lab compatibility violations */}
      {extraViolations.length > 0 && (
        <section className="surface-card rounded-xl border border-red-200 dark:border-red-500/35 bg-white dark:bg-[#111C30] p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">
            Disruption &amp; Laboratory Compatibility Violations
          </h3>
          <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
            {extraViolations.map((v) => (
              <li key={v.id} className="flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-red-500 shrink-0 mt-0.5" />
                <span>{v.explanation}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Separately Reported Unresolved Sessions */}
      <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
              Unresolved Sessions (Reported Separately)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sessions without a confirmed conflict-free same-time replacement remain explicitly visible.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
            {unresolvedLectures.length} open
          </span>
        </div>

        {unresolvedLectures.length === 0 ? (
          <div className="rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-[#1E2F4D] p-5 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>Zero unresolved sessions currently exist in the timetable.</span>
          </div>
        ) : (
          <div className="divide-y divide-red-200/80 dark:divide-red-500/25 border border-red-200 dark:border-red-500/30 rounded-xl overflow-hidden">
            {unresolvedLectures.map((lec) => (
              <div
                key={lec.id}
                className="p-4 sm:p-5 bg-red-50/55 dark:bg-red-500/[0.09] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-red-950 dark:text-red-100">
                    {lec.className} · {lec.subject}{' '}
                    <span className="font-mono font-normal tabular-nums text-red-700 dark:text-red-300">
                      ({formatTimeRangeShort(lec.startMin, lec.endMin)})
                    </span>
                  </div>
                  <p className="text-xs text-red-900/80 dark:text-red-200/90 leading-relaxed max-w-2xl">
                    {lec.resolutionSummary || 'No valid replacement found.'}
                  </p>
                  {lec.pendingConditionalAlternative && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => onApplyConditional(lec.pendingConditionalAlternative!)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                      >
                        Confirm {lec.className} free at{' '}
                        {formatTimeRangeShort(
                          lec.pendingConditionalAlternative.suggestedStartMin,
                          lec.pendingConditionalAlternative.suggestedEndMin
                        )}{' '}
                        &amp; Reschedule
                      </button>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-300 hover:underline whitespace-nowrap shrink-0"
                >
                  Open Assistant
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {pendingLectures.length > 0 && (
          <div className="pt-2 text-xs text-amber-700 dark:text-amber-400">
            Note: {pendingLectures.length} availability-verified substitute assignment
            {pendingLectures.length === 1 ? ' awaits' : 's await'} coordinator confirmation of subject suitability in Live Timetable.
          </div>
        )}
      </section>
    </div>
  );
}
