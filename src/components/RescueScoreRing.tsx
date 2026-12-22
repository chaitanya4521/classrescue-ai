import { CheckCircle2, ShieldCheck } from 'lucide-react';

interface RescueScoreRingProps {
  /** Null when no disruptions affect any lecture — shows ready state */
  score: number | null;
  protectedScore: number | null;
  affectedCount: number;
  rescuedCount: number;
  pendingCount: number;
  unresolvedCount: number;
}

export function RescueScoreRing({
  score,
  protectedScore,
  affectedCount,
  rescuedCount,
  pendingCount,
  unresolvedCount,
}: RescueScoreRingProps) {
  const size = 180;
  const strokeWidth = 11;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;

  const isReady = score === null;
  const displayPct = isReady ? 100 : score;
  const offset = circumference - (displayPct / 100) * circumference;

  const gradientId = isReady
    ? 'ring-ready'
    : score === 100
    ? 'ring-success'
    : unresolvedCount > 0
    ? 'ring-error'
    : 'ring-warning';

  const gradColors = isReady
    ? ['#6366F1', '#22D3EE']
    : score === 100
    ? ['#10B981', '#34D399']
    : unresolvedCount > 0
    ? ['#EF4444', '#F87171']
    : ['#F59E0B', '#FBBF24'];

  const textColorClass = isReady
    ? 'text-cyan-600 dark:text-cyan-400'
    : score === 100
    ? 'text-emerald-600 dark:text-emerald-400'
    : unresolvedCount > 0
    ? 'text-red-600 dark:text-red-400'
    : 'text-amber-600 dark:text-amber-400';

  const total = Math.max(affectedCount, 1);
  const rescuedShare = (rescuedCount / total) * 100;
  const pendingShare = (pendingCount / total) * 100;
  const unresolvedShare = (unresolvedCount / total) * 100;

  return (
    <div className="flex flex-col items-center justify-center w-full py-1">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={
            isReady
              ? 'System ready, no disruptions active'
              : `Rescue score ${score} percent`
          }
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradColors[0]} />
              <stop offset="100%" stopColor={gradColors[1]} />
            </linearGradient>
          </defs>

          {/* Outer hairline guide ring */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius + 10}
            fill="none"
            stroke="currentColor"
            className="text-slate-200/70 dark:text-[#1A2942]"
            strokeWidth="1"
            strokeDasharray="2 6"
          />

          {/* Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-slate-200/90 dark:text-[#1A2942]"
            strokeWidth={strokeWidth}
          />

          {/* Active arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          {isReady ? (
            <>
              <ShieldCheck className="h-7 w-7 text-cyan-500 dark:text-cyan-400 mb-1.5" strokeWidth={1.9} />
              <span className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 leading-none">
                Ready
              </span>
              <span className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1.5">
                All sessions nominal
              </span>
            </>
          ) : (
            <>
              <span
                className={`font-mono text-[34px] font-semibold tabular-nums tracking-tight leading-none ${textColorClass}`}
              >
                {score}%
              </span>
              <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-2">
                Confirmed Rescued
              </span>
            </>
          )}
        </div>
      </div>

      {/* Breakdown footer with proportional bar */}
      <div className="mt-5 w-full border-t border-slate-200 dark:border-[#1E2F4D] pt-4 space-y-3 text-xs">
        {isReady ? (
          <div className="flex items-start justify-center gap-2 text-slate-500 dark:text-slate-400 text-center leading-relaxed">
            <CheckCircle2 className="h-4 w-4 text-cyan-500 shrink-0 mt-0.5" />
            <span>
              No disruptions detected yet. Percentage activates once a session is affected.
            </span>
          </div>
        ) : (
          <>
            {/* Proportional stacked bar */}
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#1A2942] overflow-hidden flex">
              {rescuedShare > 0 && (
                <div
                  style={{ width: `${rescuedShare}%` }}
                  className="bg-emerald-500 h-full transition-all duration-300"
                />
              )}
              {pendingShare > 0 && (
                <div
                  style={{ width: `${pendingShare}%` }}
                  className="bg-amber-500 h-full transition-all duration-300"
                />
              )}
              {unresolvedShare > 0 && (
                <div
                  style={{ width: `${unresolvedShare}%` }}
                  className="bg-red-500 h-full transition-all duration-300"
                />
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                  Confirmed rescued
                </span>
                <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {rescuedCount} / {affectedCount}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-sm bg-amber-500" />
                  Pending suitability
                </span>
                <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {pendingCount}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-sm bg-red-500" />
                  Unresolved
                </span>
                <span className="font-mono font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {unresolvedCount}
                </span>
              </div>
            </div>

            {pendingCount > 0 && protectedScore !== null && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E2F4D] flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span>With provisional substitutes</span>
                <span className="font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                  {protectedScore}%
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
