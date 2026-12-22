import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Info,
  Loader2,
  Minus,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  DEMO_SCENARIOS,
  formatTimeRangeLong,
  formatTimeRangeShort,
} from '../shared/campusData.ts';
import { isDuplicateActiveDisruption, planDisruptionRecovery } from '../shared/engine.ts';
import { parseDisruptionFallback } from '../shared/fallbackParser.ts';
import type {
  ConditionalAlternative,
  DisruptionRecord,
  Lecture,
  LectureDecision,
  NavSection,
  ParsedDisruption,
  ParserEngine,
  RecoveryPlan,
} from '../shared/types.ts';
import type { ParserMode } from '../hooks/useClassRescue.ts';

interface AssistantPageProps {
  lectures: Lecture[];
  disruptions: DisruptionRecord[];
  parserMode: ParserMode;
  onApplyPlan: (plan: RecoveryPlan, confirmAllSuitability: boolean) => void;
  onApplyPlanAndConditional: (plan: RecoveryPlan, alt: ConditionalAlternative) => void;
  onNavigate: (section: NavSection) => void;
  showToast: (message: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

type StageStatus = 'idle' | 'active' | 'done' | 'warning' | 'error';

interface PipelineStage {
  id: string;
  label: string;
  status: StageStatus;
  detail: string;
}

const INITIAL_STAGES: PipelineStage[] = [
  { id: 'understand', label: 'Understanding disruption', status: 'idle', detail: 'Parse natural language into validated JSON' },
  { id: 'affected', label: 'Identifying affected lectures', status: 'idle', detail: 'Match disrupted resource against active intervals' },
  { id: 'search', label: 'Searching available resources', status: 'idle', detail: 'Check explicit free periods and lab compatibility' },
  { id: 'conflicts', label: 'Checking scheduling conflicts', status: 'idle', detail: 'Run faculty, class, and room overlap validation' },
  { id: 'plan', label: 'Preparing recovery plan', status: 'idle', detail: 'Optimize minimal timetable changes via backtracking' },
  { id: 'notice', label: 'Generating student notice', status: 'idle', detail: 'Draft notices from verified assignment changes' },
];

export function AssistantPage({
  lectures,
  disruptions,
  parserMode,
  onApplyPlan,
  onApplyPlanAndConditional,
  onNavigate,
  showToast,
}: AssistantPageProps) {
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [stages, setStages] = useState<PipelineStage[]>(INITIAL_STAGES);
  const [activeEngine, setActiveEngine] = useState<ParserEngine | null>(null);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [parsedPreview, setParsedPreview] = useState<ParsedDisruption | null>(null);
  const [recoveryPlan, setRecoveryPlan] = useState<RecoveryPlan | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [confirmSuitabilityOnApply, setConfirmSuitabilityOnApply] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);

  const updateStage = (id: string, status: StageStatus, detail: string) => {
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, status, detail } : s)));
  };

  const toggleExpanded = (lectureId: string) => {
    setExpandedCards((prev) => ({ ...prev, [lectureId]: !prev[lectureId] }));
  };

  const resetResults = () => {
    setStages(INITIAL_STAGES);
    setActiveEngine(null);
    setActiveModel(null);
    setFallbackReason(null);
    setParsedPreview(null);
    setRecoveryPlan(null);
    setConfirmSuitabilityOnApply(false);
    setInputError(null);
    setExpandedCards({});
  };

  const handleAnalyze = async (overrideMessage?: string) => {
    const message = (overrideMessage ?? input).trim();
    if (!message) {
      setInputError('Describe a disruption before running analysis.');
      return;
    }

    resetResults();
    setIsProcessing(true);

    let parsed: ParsedDisruption;
    let engineUsed: ParserEngine = 'gemini';
    let modelUsed: string | undefined;
    let fbReason: string | undefined;

    updateStage(
      'understand',
      'active',
      parserMode === 'fallback_only'
        ? 'Running rule-based parser (Settings mode)...'
        : 'Calling Gemini AI server endpoint...'
    );

    if (parserMode === 'fallback_only') {
      parsed = parseDisruptionFallback(message);
      engineUsed = 'fallback';
      fbReason = 'Rule-based fallback mode is selected in Settings.';
    } else {
      try {
        const res = await fetch('/api/parse-disruption', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message }),
        });
        const data = await res.json();
        if (res.ok && data.ok && data.parsed) {
          parsed = data.parsed as ParsedDisruption;
          engineUsed = 'gemini';
          modelUsed = typeof data.model === 'string' ? data.model : 'gemini-helium';
        } else {
          const reasonMsg =
            typeof data.error === 'string' ? data.error : 'Gemini API unavailable.';
          parsed = parseDisruptionFallback(message);
          engineUsed = 'fallback';
          fbReason = reasonMsg;
        }
      } catch (err) {
        const reasonMsg = err instanceof Error ? err.message : 'Network request failed.';
        parsed = parseDisruptionFallback(message);
        engineUsed = 'fallback';
        fbReason = reasonMsg;
      }
    }

    setActiveEngine(engineUsed);
    setActiveModel(modelUsed ?? null);
    setFallbackReason(fbReason ?? null);
    setParsedPreview(parsed);

    if (
      parsed.clarificationRequired ||
      !parsed.resourceName ||
      !parsed.resourceType ||
      parsed.resourceType === 'unknown' ||
      parsed.startHour === null ||
      parsed.endHour === null
    ) {
      updateStage(
        'understand',
        'warning',
        parsed.unknownResource
          ? `Unknown resource flagged (${engineUsed === 'gemini' ? 'Gemini AI' : 'Fallback parser'})`
          : `Clarification needed (${engineUsed === 'gemini' ? 'Gemini AI' : 'Fallback parser'})`
      );
      setIsProcessing(false);
      return;
    }

    updateStage(
      'understand',
      'done',
      `${parsed.resourceName} · ${parsed.startHour}–${parsed.endHour === 13 ? '1' : parsed.endHour} (${engineUsed === 'gemini' ? 'Gemini AI' : 'Fallback'})`
    );

    updateStage('affected', 'active', 'Checking active timetable intervals...');
    const plan = planDisruptionRecovery(lectures, disruptions, {
      rawMessage: message,
      parserEngine: engineUsed,
      parserModel: modelUsed,
      fallbackReason: fbReason,
      resourceType: parsed.resourceType,
      resourceName: parsed.resourceName,
      startMin: parsed.startHour * 60,
      endMin: parsed.endHour * 60,
      reason: parsed.reason,
    });

    updateStage(
      'affected',
      'done',
      plan.affectedCount === 0
        ? 'No overlapping lectures impacted'
        : `${plan.affectedCount} lecture${plan.affectedCount === 1 ? '' : 's'} impacted${plan.invalidatedCount > 0 ? ` (${plan.invalidatedCount} invalidated)` : ''}`
    );

    updateStage('search', 'done', 'Evaluated all 9 official campus resources');

    const conflictTotal =
      plan.validationAfter.facultyConflicts.length +
      plan.validationAfter.studentGroupConflicts.length +
      plan.validationAfter.roomConflicts.length +
      plan.validationAfter.disruptionViolations.length +
      plan.validationAfter.labViolations.length;

    updateStage(
      'conflicts',
      conflictTotal === 0 ? 'done' : 'warning',
      conflictTotal === 0
        ? 'Zero overlap conflicts in proposed schedule'
        : `${conflictTotal} conflict${conflictTotal === 1 ? '' : 's'} flagged`
    );

    updateStage(
      'plan',
      plan.unresolvedCount > 0 ? 'warning' : 'done',
      plan.affectedCount === 0
        ? 'Disruption queued for future protection'
        : `${plan.resolvedCount} confirmed · ${plan.pendingCount} pending · ${plan.unresolvedCount} unresolved`
    );

    updateStage(
      'notice',
      'done',
      plan.affectedCount === 0
        ? 'No student notice required'
        : `Ready to draft ${plan.affectedCount} notice${plan.affectedCount === 1 ? '' : 's'} on apply`
    );

    if (plan.decisions.length > 0) {
      setExpandedCards({ [plan.decisions[0].lectureId]: true });
    }

    setRecoveryPlan(plan);
    setIsProcessing(false);
  };

  const handleScenarioClick = (prompt: string) => {
    setInput(prompt);
    setInputError(null);
  };

  const handleApprovePlan = () => {
    if (!recoveryPlan) return;
    onApplyPlan(recoveryPlan, confirmSuitabilityOnApply);
    setRecoveryPlan(null);
    setParsedPreview(null);
    setInput('');
    setStages(INITIAL_STAGES);
    setActiveEngine(null);
    setFallbackReason(null);
  };

  const handleRejectPlan = () => {
    setRecoveryPlan(null);
    setParsedPreview(null);
    setStages(INITIAL_STAGES);
    setActiveEngine(null);
    setFallbackReason(null);
    showToast('Proposed recovery plan rejected — timetable unchanged.', 'info');
  };

  const hasStarted = stages.some((s) => s.status !== 'idle');

  return (
    <div className="space-y-8 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 leading-tight">
            AI Rescue Assistant
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Report absences, room outages, or lab failures in everyday language. Gemini extracts structured intent while our deterministic engine controls every timetable decision.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
          English · हिन्दी · मराठी
        </span>
      </div>

      {/* Flagship NL Input Composer */}
      <div className="ai-input-frame rounded-2xl p-[1.5px] shadow-sm transition-shadow duration-200 hover:shadow-md">
        <div className="rounded-[14.5px] bg-white dark:bg-[#111C30] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-cyan-400">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Natural-Language Disruption Input</span>
            </div>
            <span className="font-mono text-[11.5px] tabular-nums text-slate-400 dark:text-slate-500">
              {input.length} / 600
            </span>
          </div>

          <textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (inputError) setInputError(null);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                handleAnalyze();
              }
            }}
            rows={3}
            maxLength={600}
            placeholder="Describe what went wrong with today's timetable..."
            className="w-full resize-none rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-slate-50/80 dark:bg-[#0B1120] px-4 py-3.5 text-[15px] leading-relaxed text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-colors"
          />

          {inputError && (
            <p className="mt-2.5 text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {inputError}
            </p>
          )}

          <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#263A5B] bg-slate-100 dark:bg-[#0D1526] text-slate-600 dark:text-slate-300">
                Ctrl / ⌘ + Enter
              </kbd>{' '}
              to analyze · Changes require approval before updating the timetable
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {input && (
                <button
                  type="button"
                  onClick={() => {
                    setInput('');
                    setInputError(null);
                  }}
                  className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#16233A] transition-colors whitespace-nowrap"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleAnalyze()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] disabled:opacity-65 px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-sm shadow-indigo-500/25 transition-all whitespace-nowrap shrink-0"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Analyze &amp; Rescue
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* One-Click Demo Scenarios */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Demonstration scenarios
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Select to populate input · runs full parsing &amp; solver pipeline
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {DEMO_SCENARIOS.map((s, idx) => {
            const isSelected = input.trim() === s.prompt.trim();
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleScenarioClick(s.prompt)}
                className={`surface-card group text-left rounded-xl border p-4 transition-all duration-150 flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/12'
                    : 'border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] hover:border-indigo-300 dark:hover:border-indigo-500/50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-indigo-600 dark:text-cyan-400 truncate">
                      {s.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      0{idx + 1}
                    </span>
                  </div>
                  <div className="mt-2 text-[12.5px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    &ldquo;{s.prompt}&rdquo;
                  </div>
                </div>
                <div className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {s.hint}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Honest parser attribution banners */}
      {activeEngine === 'fallback' && (
        <div className="rounded-xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-500/10 p-4 flex items-start gap-3">
          <Info className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <span className="font-semibold">Rule-based fallback parser used.</span>{' '}
            This message was parsed locally without Gemini AI.
            {fallbackReason ? ` Reason: ${fallbackReason}` : ''}
          </div>
        </div>
      )}

      {activeEngine === 'gemini' && (
        <div className="rounded-xl border border-cyan-300/80 dark:border-cyan-500/30 bg-cyan-50/80 dark:bg-cyan-500/10 px-4 py-3 flex items-center gap-2.5 text-xs text-cyan-900 dark:text-cyan-200">
          <CheckCircle2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span>
            Structured disruption extracted by <span className="font-semibold">Gemini AI</span> ({activeModel ?? 'gemini-helium'}) and validated against the official 9-resource registry.
          </span>
        </div>
      )}

      {/* Live 6-stage Processing Pipeline */}
      {hasStarted && (
        <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Live Rescue Pipeline
            </h2>
            <span className="font-mono text-[11.5px] tabular-nums text-slate-500 dark:text-slate-400">
              {stages.filter((s) => s.status === 'done' || s.status === 'warning').length} / {stages.length} stages
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {stages.map((st, idx) => (
              <div
                key={st.id}
                className={`flex items-start gap-3 rounded-xl p-3.5 border transition-colors ${
                  st.status === 'active'
                    ? 'border-indigo-400/70 bg-indigo-50/70 dark:border-indigo-500/50 dark:bg-indigo-500/10'
                    : st.status === 'warning'
                    ? 'border-amber-300/70 bg-amber-50/60 dark:border-amber-500/35 dark:bg-amber-500/10'
                    : st.status === 'done'
                    ? 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-500/25 dark:bg-emerald-500/[0.06]'
                    : 'border-slate-200/80 bg-slate-50/70 dark:border-[#1E2F4D] dark:bg-[#0D1526]'
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {st.status === 'active' && (
                    <Loader2 className="h-4 w-4 text-indigo-500 animate-spin" />
                  )}
                  {st.status === 'done' && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  )}
                  {st.status === 'warning' && (
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  )}
                  {st.status === 'error' && <XCircle className="h-4 w-4 text-red-500" />}
                  {st.status === 'idle' && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full border border-slate-300 dark:border-slate-600 font-mono text-[10px] text-slate-400">
                      {idx + 1}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {idx + 1}. {st.label}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">
                    {st.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Real Loading Skeleton while awaiting server response */}
      {isProcessing && (
        <section
          aria-label="Preparing recovery plan"
          className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="skeleton-line h-3 w-36 rounded" />
              <div className="skeleton-line h-5 w-72 max-w-full rounded" />
            </div>
            <div className="skeleton-line h-9 w-28 rounded-lg shrink-0" />
          </div>
          <div className="skeleton-line h-20 w-full rounded-lg" />
        </section>
      )}

      {/* Clarification / Unknown Resource UI */}
      {parsedPreview && parsedPreview.clarificationRequired && !isProcessing && (
        <section className="surface-card rounded-xl border border-amber-300/80 dark:border-amber-500/35 bg-white dark:bg-[#111C30] p-6 animate-view-enter">
          <div className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div className="space-y-2 flex-1">
              <h3 className="text-[15.5px] font-semibold text-slate-900 dark:text-slate-50">
                {parsedPreview.unknownResource
                  ? 'Resource not found in official registry'
                  : 'Clarification required before scheduling'}
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
                {parsedPreview.clarificationQuestion}
              </p>
              <p className="pt-2 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-[#1E2F4D]">
                ClassRescue AI never guesses missing details or invents unknown faculty, classrooms, or labs. Edit your message above and click Analyze &amp; Rescue.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Structured Recovery Plan Proposal */}
      {recoveryPlan && !isProcessing && (
        <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] overflow-hidden animate-view-enter">
          {/* Proposal header */}
          <div className="p-6 border-b border-slate-200 dark:border-[#1E2F4D] flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-indigo-600 dark:text-cyan-400">
                Proposed Recovery Plan · Awaiting Approval
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                {recoveryPlan.disruption.resourceName} unavailable ({formatTimeRangeLong(recoveryPlan.disruption.startMin, recoveryPlan.disruption.endMin)})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reason: {recoveryPlan.disruption.reason} · Parsed via{' '}
                {recoveryPlan.disruption.parserEngine === 'gemini'
                  ? `Gemini AI (${recoveryPlan.disruption.parserModel ?? 'gemini-helium'})`
                  : 'Rule-Based Fallback'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleRejectPlan}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-slate-50 dark:bg-[#0D1526] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16233A] transition-colors whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                Reject
              </button>
              <button
                type="button"
                onClick={handleApprovePlan}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 transition-all whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                Apply Changes
              </button>
            </div>
          </div>

          {/* Duplicate active disruption notice */}
          {isDuplicateActiveDisruption(
            disruptions,
            recoveryPlan.disruption.resourceName,
            recoveryPlan.disruption.startMin,
            recoveryPlan.disruption.endMin
          ) && (
            <div className="px-6 py-3 bg-amber-50/75 dark:bg-amber-500/10 border-b border-slate-200 dark:border-[#1E2F4D] flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                An active disruption already covers{' '}
                <strong className="font-semibold">{recoveryPlan.disruption.resourceName}</strong>{' '}
                for this time window. Applying again logs a duplicate history entry without altering already-protected sessions.
              </span>
            </div>
          )}

          {/* Compact Executive Summary Strip */}
          {recoveryPlan.affectedCount > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#1E2F4D] bg-slate-50/70 dark:bg-[#0D1526] border-b border-slate-200 dark:border-[#1E2F4D] text-xs">
              <div className="px-5 py-3 flex items-center justify-between sm:flex-col sm:items-start gap-1">
                <span className="text-slate-500 dark:text-slate-400">Affected</span>
                <span className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                  {recoveryPlan.affectedCount}
                </span>
              </div>
              <div className="px-5 py-3 flex items-center justify-between sm:flex-col sm:items-start gap-1">
                <span className="text-slate-500 dark:text-slate-400">Confirmed</span>
                <span className="font-mono text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {recoveryPlan.resolvedCount}
                </span>
              </div>
              <div className="px-5 py-3 flex items-center justify-between sm:flex-col sm:items-start gap-1">
                <span className="text-slate-500 dark:text-slate-400">Pending suitability</span>
                <span className="font-mono text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {recoveryPlan.pendingCount}
                </span>
              </div>
              <div className="px-5 py-3 flex items-center justify-between sm:flex-col sm:items-start gap-1">
                <span className="text-slate-500 dark:text-slate-400">Unresolved</span>
                <span className="font-mono text-base font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {recoveryPlan.unresolvedCount}
                </span>
              </div>
            </div>
          )}

          {/* Optional suitability toggle */}
          {recoveryPlan.pendingCount > 0 && (
            <div className="px-6 py-3.5 bg-amber-50/70 dark:bg-amber-500/10 border-b border-slate-200 dark:border-[#1E2F4D] flex items-start sm:items-center gap-3">
              <input
                id="confirm-suitability-toggle"
                type="checkbox"
                checked={confirmSuitabilityOnApply}
                onChange={(e) => setConfirmSuitabilityOnApply(e.target.checked)}
                className="h-4 w-4 mt-0.5 sm:mt-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <label
                htmlFor="confirm-suitability-toggle"
                className="text-xs text-amber-900 dark:text-amber-200 cursor-pointer leading-relaxed"
              >
                <span className="font-semibold">Confirm subject suitability upon applying:</span>{' '}
                Leave unchecked to keep provisional substitutes pending verification, or check once faculty suitability is confirmed.
              </label>
            </div>
          )}

          {/* Decisions */}
          {recoveryPlan.affectedCount === 0 ? (
            <div className="p-6 text-sm text-slate-700 dark:text-slate-300 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Zero lectures directly impacted right now.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {recoveryPlan.noImpactMessage}
                </p>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#1E2F4D]">
              {recoveryPlan.decisions.map((decision: LectureDecision) => {
                const isExpanded = Boolean(expandedCards[decision.lectureId]);
                const isUnresolved = decision.outcome === 'unresolved';
                const isPending = decision.outcome === 'pending_confirmation';

                const statusText = isUnresolved
                  ? 'Unresolved — No valid same-time replacement'
                  : isPending
                  ? 'Availability-verified · Pending subject confirmation'
                  : 'Confirmed replacement';

                const statusColor = isUnresolved
                  ? 'text-red-600 dark:text-red-400'
                  : isPending
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400';

                return (
                  <div key={decision.lectureId} className="p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                            {decision.originalPeriodLabel}
                          </span>
                          <span>·</span>
                          <span>{decision.className}</span>
                          <span>·</span>
                          <span>{decision.isLab ? 'Laboratory' : 'Lecture'}</span>
                          {decision.invalidatedPreviousRecovery && (
                            <>
                              <span>·</span>
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                Invalidated substitute ({decision.invalidatedResource})
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                          {decision.subject}
                        </h3>
                        <div className={`text-xs font-medium ${statusColor}`}>
                          {statusText}
                        </div>
                      </div>

                      {/* Clean before → after diff block */}
                      <div className="rounded-lg border border-slate-200 dark:border-[#1E2F4D] bg-slate-50 dark:bg-[#0D1526] px-4 py-3 text-xs space-y-1.5 shrink-0 min-w-[215px]">
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-slate-500 dark:text-slate-400">Faculty</span>
                          <span className="text-right">
                            {decision.proposedFaculty && decision.proposedFaculty !== decision.previousFaculty ? (
                              <span className="inline-flex items-center gap-1">
                                <span className="line-through text-slate-400">{decision.previousFaculty}</span>
                                <ArrowRight className="h-3 w-3 text-slate-400" />
                                <span className="font-semibold text-slate-900 dark:text-slate-50">
                                  {decision.proposedFaculty}
                                </span>
                              </span>
                            ) : decision.proposedFaculty ? (
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {decision.proposedFaculty}
                              </span>
                            ) : (
                              <span className="text-red-600 dark:text-red-400 font-semibold">
                                Unassigned
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-slate-500 dark:text-slate-400">Room</span>
                          <span className="text-right">
                            {decision.proposedRoom && decision.proposedRoom !== decision.previousRoom ? (
                              <span className="inline-flex items-center gap-1">
                                <span className="line-through text-slate-400">{decision.previousRoom}</span>
                                <ArrowRight className="h-3 w-3 text-slate-400" />
                                <span className="font-semibold text-slate-900 dark:text-slate-50">
                                  {decision.proposedRoom}
                                </span>
                              </span>
                            ) : decision.proposedRoom ? (
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {decision.proposedRoom}
                              </span>
                            ) : (
                              <span className="text-red-600 dark:text-red-400 font-semibold">
                                No lab free
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Deterministic Evidence Box */}
                    <div className="rounded-xl bg-slate-50/90 dark:bg-[#0D1526] border border-slate-200/80 dark:border-[#1E2F4D] p-4 space-y-3 text-xs">
                      <p className="text-slate-800 dark:text-slate-200 leading-relaxed text-[13px]">
                        {decision.reasonForSelection}
                      </p>
                      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200/80 dark:border-[#1E2F4D]">
                        {decision.validationChecks.map((chk) => (
                          <span key={chk} className="inline-flex items-center gap-1.5">
                            {isUnresolved ? (
                              <AlertTriangle className="h-3.5 w-3.5 text-red-500 shrink-0" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                            )}
                            {chk}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Conditional Alternative for unresolved labs/sessions */}
                    {decision.conditionalAlternative && (
                      <div className="rounded-xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50/75 dark:bg-amber-500/10 p-5 space-y-3">
                        <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                          Conditional Alternative Available · Explicit Confirmation Required
                        </div>
                        <p className="text-[13px] text-amber-950/90 dark:text-amber-100 leading-relaxed">
                          {decision.conditionalAlternative.explanation}
                        </p>
                        <p className="text-xs text-amber-800 dark:text-amber-300/90">
                          {decision.conditionalAlternative.requirementNote}
                        </p>
                        <ul className="space-y-1 text-xs text-amber-900/85 dark:text-amber-200/85">
                          {decision.conditionalAlternative.availabilityEvidence.map((ev) => (
                            <li key={ev} className="flex items-start gap-2">
                              <CheckCircle2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                              <span>{ev}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              onApplyPlanAndConditional(recoveryPlan, decision.conditionalAlternative!);
                              setRecoveryPlan(null);
                              setParsedPreview(null);
                              setInput('');
                              setStages(INITIAL_STAGES);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                          >
                            Confirm {decision.className} free at{' '}
                            {formatTimeRangeShort(
                              decision.conditionalAlternative.suggestedStartMin,
                              decision.conditionalAlternative.suggestedEndMin
                            )}{' '}
                            &amp; Reschedule
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Explainable AI Candidate Constraint Matrix */}
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleExpanded(decision.lectureId)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        Why this works — inspect all evaluated candidates ({decision.candidates.length})
                      </button>

                      {isExpanded && (
                        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1E2F4D]">
                          <table className="w-full text-xs text-left min-w-[660px]">
                            <thead className="bg-slate-50 dark:bg-[#0D1526] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#1E2F4D]">
                              <tr>
                                <th className="px-4 py-2.5 font-medium">Candidate</th>
                                <th className="px-2.5 py-2.5 font-medium text-center">Free</th>
                                <th className="px-2.5 py-2.5 font-medium text-center">No Overlap</th>
                                <th className="px-2.5 py-2.5 font-medium text-center">Available</th>
                                <th className="px-2.5 py-2.5 font-medium text-center">Type Fit</th>
                                <th className="px-3 py-2.5 font-medium">Verdict</th>
                                <th className="px-4 py-2.5 font-medium">Evidence</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-[#1E2F4D]">
                              {decision.candidates.map((cand) => {
                                const renderMark = (pass: boolean) =>
                                  pass ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-500 mx-auto" aria-label="Pass" />
                                  ) : (
                                    <Minus className="h-3.5 w-3.5 text-red-400 mx-auto" aria-label="Fail" />
                                  );

                                return (
                                  <tr
                                    key={`${cand.resourceType}-${cand.resourceName}`}
                                    className={
                                      cand.accepted
                                        ? 'bg-emerald-50/40 dark:bg-emerald-500/[0.05]'
                                        : ''
                                    }
                                  >
                                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                      {cand.resourceName}
                                      <span className="ml-1.5 font-normal text-slate-400 capitalize">
                                        {cand.resourceType}
                                      </span>
                                    </td>
                                    <td className="px-2.5 py-2.5">{renderMark(cand.checks.explicitlyFree)}</td>
                                    <td className="px-2.5 py-2.5">{renderMark(cand.checks.noOverlap)}</td>
                                    <td className="px-2.5 py-2.5">{renderMark(cand.checks.notDisrupted)}</td>
                                    <td className="px-2.5 py-2.5">{renderMark(cand.checks.typeCompatible)}</td>
                                    <td
                                      className={`px-3 py-2.5 font-semibold whitespace-nowrap ${
                                        cand.accepted
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-red-600 dark:text-red-400'
                                      }`}
                                    >
                                      {cand.accepted ? 'Eligible' : 'Rejected'}
                                    </td>
                                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 leading-snug">
                                      {cand.reason}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer link */}
          <div className="px-6 py-3.5 bg-slate-50/80 dark:bg-[#0D1526] border-t border-slate-200 dark:border-[#1E2F4D] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Validation after plan:{' '}
              <span
                className={
                  recoveryPlan.validationAfter.allChecksPassed
                    ? 'font-medium text-emerald-600 dark:text-emerald-400'
                    : 'font-medium text-red-600 dark:text-red-400'
                }
              >
                {recoveryPlan.validationAfter.allChecksPassed
                  ? 'Zero overlap conflicts across active sessions'
                  : 'Conflicts flagged — review carefully'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('availability')}
              className="font-medium text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
            >
              Inspect Availability Matrix
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
