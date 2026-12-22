import { ArrowRight, History, RotateCcw, Sparkles, Undo2 } from 'lucide-react';
import { formatTimeRangeShort } from '../shared/campusData.ts';
import type { DisruptionRecord, NavSection } from '../shared/types.ts';

interface DisruptionHistoryPageProps {
  disruptions: DisruptionRecord[];
  canUndo: boolean;
  onUndo: () => void;
  onReset: () => void;
  onNavigate: (section: NavSection) => void;
}

export function DisruptionHistoryPage({
  disruptions,
  canUndo,
  onUndo,
  onReset,
  onNavigate,
}: DisruptionHistoryPageProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 leading-tight">
            Disruption History
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Chronological log of every disruption, parser source, and scheduling recovery decision.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#111C30] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#16233A] disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo Last Change
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#111C30] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#16233A] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo
          </button>
        </div>
      </div>

      {disruptions.length === 0 ? (
        <section className="surface-card rounded-2xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-[#16233A] text-slate-500 dark:text-slate-400 mb-4">
            <History className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            No disruptions recorded yet
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Every approved recovery plan is preserved here so consecutive disruptions always build accurately on top of previous fixes.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-500/25 transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Open AI Rescue Assistant
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {disruptions.map((rec, idx) => (
            <article
              key={rec.id}
              className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold tabular-nums text-indigo-600 dark:text-cyan-400">
                      #{String(disruptions.length - idx).padStart(2, '0')}
                    </span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(rec.timestamp).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span>·</span>
                    <span>
                      {rec.parserEngine === 'gemini'
                        ? `Gemini AI (${rec.parserModel ?? 'gemini-helium'})`
                        : 'Rule-Based Fallback'}
                    </span>
                  </div>
                  <h2 className="text-[15.5px] font-semibold text-slate-900 dark:text-slate-50">
                    &ldquo;{rec.rawMessage}&rdquo;
                  </h2>
                </div>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap capitalize">
                  {rec.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs bg-slate-50/90 dark:bg-[#0D1526] rounded-xl border border-slate-200/80 dark:border-[#1E2F4D] p-4">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Affected resource</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                    {rec.resourceName}{' '}
                    <span className="font-normal text-slate-500 capitalize">({rec.resourceType})</span>{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatTimeRangeShort(rec.startMin, rec.endMin)}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Reported reason</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                    {rec.reason}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Recovery outcome</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                    {rec.decisionSummary}
                  </div>
                </div>
              </div>

              {rec.changes.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Assignment changes
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-[#1E2F4D] rounded-xl border border-slate-200 dark:border-[#1E2F4D] overflow-hidden">
                    {rec.changes.map((chg) => (
                      <div
                        key={chg.lectureId}
                        className="px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {chg.className} · {chg.subject}
                          </span>{' '}
                          <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            ({chg.originalPeriodLabel})
                          </span>
                          {chg.invalidatedPreviousRecovery && (
                            <span className="ml-2 text-amber-600 dark:text-amber-400 font-medium">
                              Re-routed after {chg.invalidatedResource} became unavailable
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 shrink-0">
                          {chg.outcome === 'unresolved' ? (
                            <span className="font-semibold text-red-600 dark:text-red-400">
                              Unresolved (no valid same-time slot)
                            </span>
                          ) : (
                            <>
                              <span className="text-slate-400 line-through">
                                {chg.previousFaculty}, {chg.previousRoom}
                              </span>
                              <ArrowRight className="h-3 w-3 text-slate-400" />
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {chg.proposedFaculty}, {chg.proposedRoom}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
