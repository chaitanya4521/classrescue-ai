import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Braces,
  CalendarCheck2,
  Cpu,
  Megaphone,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface ArchStage {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  layer: 'AI Layer' | 'Validation' | 'Deterministic Engine' | 'Output';
  icon: typeof Cpu;
  details: string;
  whyItMatters: string;
}

const STAGES: ArchStage[] = [
  {
    id: 'input',
    step: '01',
    title: 'Natural-language input',
    subtitle: 'English, Hindi, or Marathi disruption text',
    layer: 'AI Layer',
    icon: MessageSquareText,
    details:
      'Coordinators enter everyday messages like "Patil sir is on leave after 11" or "Lab 2 PCs are down today." Requests travel securely to the server-side API route.',
    whyItMatters: 'Eliminates slow manual dropdown forms during urgent schedule changes.',
  },
  {
    id: 'gemini',
    step: '02',
    title: 'Gemini AI parser',
    subtitle: 'Server-side structured JSON extraction',
    layer: 'AI Layer',
    icon: Sparkles,
    details:
      'The Express backend calls Gemini via the Interactions API with a strict JSON schema while keeping API credentials on the server. When unavailable, the UI transparently switches to a clearly labelled multilingual rule-based fallback.',
    whyItMatters: 'Understands informal phrasing, aliases, and ambiguous messages without guessing.',
  },
  {
    id: 'structured',
    step: '03',
    title: 'Structured disruption data',
    subtitle: 'Validated against official resource registry',
    layer: 'Validation',
    icon: Braces,
    details:
      'Every extracted resource name and time range (10–13, treating 12–1 as 12 PM to 1 PM) is cross-checked against the 9 known campus resources. Unknown or missing entries prompt the coordinator for clarification.',
    whyItMatters: 'Prevents hallucinated faculty members, phantom classrooms, or wrong time windows.',
  },
  {
    id: 'engine',
    step: '04',
    title: 'Deterministic scheduling engine',
    subtitle: 'Constraint solver with backtracking',
    layer: 'Deterministic Engine',
    icon: Cpu,
    details:
      'A pure TypeScript engine detects affected intervals, invalidated prior substitutes, and compatible candidate replacements. It enforces lab compatibility, preserves unaffected sessions, never assumes unspecified availability is free, and uses backtracking when lectures compete for resources.',
    whyItMatters: 'Separates probabilistic language understanding from deterministic scheduling guarantees.',
  },
  {
    id: 'validator',
    step: '05',
    title: 'Conflict validator',
    subtitle: 'Independent interval-overlap verification',
    layer: 'Validation',
    icon: ShieldCheck,
    details:
      'Before approval, an independent validator checks every active lecture pair using half-open intervals [start, end) for faculty, student-group, and room double-bookings, plus active disruption and lab-compatibility checks.',
    whyItMatters: 'Guarantees adjacent periods (10–11 and 11–12) never cause false collisions.',
  },
  {
    id: 'timetable',
    step: '06',
    title: 'Updated timetable',
    subtitle: 'Persistent browser state with full undo stack',
    layer: 'Output',
    icon: CalendarCheck2,
    details:
      'Approved plans update the live timetable and persist automatically in browser storage along with active disruptions and undo snapshots. Consecutive disruptions always evaluate the latest schedule.',
    whyItMatters: 'Survives page refreshes and lets coordinators undo cleanly at any point.',
  },
  {
    id: 'notice',
    step: '07',
    title: 'Student notice generator',
    subtitle: 'Evidence-based alerts & CSV export',
    layer: 'Output',
    icon: Megaphone,
    details:
      'Generates concise, accurate announcements directly from active timetable changes (including pending confirmation and unresolved alerts), ready for copying, sharing, TXT download, or CSV export.',
    whyItMatters: 'Cuts announcement prep time to seconds without claiming unverified delivery.',
  },
];

const CORE_CONCEPTS = [
  {
    title: 'Natural-language processing',
    body: 'Gemini maps noisy multilingual text into typed disruption intents strictly constrained by JSON Schema.',
  },
  {
    title: 'Constraint-based scheduling',
    body: 'Hard rules enforce lab compatibility, explicit availability windows, and minimal disruption to unaffected classes.',
  },
  {
    title: 'Interval-overlap validation',
    body: 'Half-open intervals [aStart, aEnd) and [bStart, bEnd) overlap strictly when aStart < bEnd && bStart < aEnd.',
  },
  {
    title: 'Persistent state management',
    body: 'Every accepted disruption, timetable diff, and undo snapshot is saved in browser storage and restored on reload.',
  },
  {
    title: 'Explainable AI',
    body: 'Every candidate acceptance or rejection reason is generated deterministically from verified scheduling evidence.',
  },
];

export function ArchitecturePage() {
  const [selectedId, setSelectedId] = useState<string>('engine');
  const selected = STAGES.find((s) => s.id === selectedId) ?? STAGES[0];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 leading-tight">
          System Architecture
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
          ClassRescue AI pairs Gemini natural-language understanding with a deterministic TypeScript scheduling engine so an LLM never edits the timetable directly.
        </p>
      </div>

      {/* Interactive Hybrid Pipeline Diagram */}
      <section className="surface-card rounded-2xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
            Interactive Hybrid AI Pipeline
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Click any stage to inspect engineering details
          </span>
        </div>

        <div className="hidden lg:flex items-stretch gap-2 overflow-x-auto pb-1">
          {STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const active = stage.id === selectedId;
            return (
              <div key={stage.id} className="flex items-center gap-2 flex-1 min-w-[132px]">
                <button
                  type="button"
                  onClick={() => setSelectedId(stage.id)}
                  className={`flex-1 h-full text-left rounded-xl border p-3.5 transition-all flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    active
                      ? 'border-indigo-500 bg-indigo-50/90 dark:bg-indigo-500/15 ring-1 ring-inset ring-indigo-500/20'
                      : 'border-slate-200 dark:border-[#1E2F4D] bg-slate-50/80 dark:bg-[#0D1526] hover:border-slate-300 dark:hover:border-[#2A4066]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      {stage.step}
                    </span>
                    <Icon
                      className={`h-4 w-4 ${
                        active
                          ? 'text-indigo-600 dark:text-cyan-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {stage.title}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {stage.layer}
                    </div>
                  </div>
                </button>
                {idx < STAGES.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
              </div>
            );
          })}
        </div>

        <div className="lg:hidden space-y-2">
          {STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const active = stage.id === selectedId;
            return (
              <div key={stage.id} className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => setSelectedId(stage.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors flex items-center gap-3 ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15'
                      : 'border-slate-200 dark:border-[#1E2F4D] bg-slate-50/70 dark:bg-[#0D1526]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-indigo-600 dark:text-cyan-400' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {stage.step}. {stage.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {stage.subtitle}
                    </div>
                  </div>
                </button>
                {idx < STAGES.length - 1 && (
                  <ArrowDown className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600 my-1" />
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Stage Inspector */}
        <div className="rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-[#1E2F4D] p-6 space-y-2.5">
          <div className="text-xs font-semibold text-indigo-600 dark:text-cyan-400">
            Stage {selected.step} · {selected.layer}
          </div>
          <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {selected.title}
          </h3>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
            {selected.details}
          </p>
          <p className="pt-3 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-[#1E2F4D]">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Why it matters:</span>{' '}
            {selected.whyItMatters}
          </p>
        </div>
      </section>

      {/* Core Engineering Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {CORE_CONCEPTS.map((item) => (
          <div
            key={item.title}
            className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-5 space-y-2"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {item.title}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {item.body}
            </p>
          </div>
        ))}
        <div className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Interval overlap rule
          </h3>
          <pre className="font-mono text-[11.5px] leading-relaxed text-indigo-600 dark:text-cyan-400 bg-slate-50 dark:bg-[#0D1526] rounded-lg p-3 overflow-x-auto border border-slate-200 dark:border-[#1E2F4D]">
            a.startMin &lt; b.endMin &amp;&amp;{'\n'}b.startMin &lt; a.endMin
          </pre>
        </div>
      </section>
    </div>
  );
}
