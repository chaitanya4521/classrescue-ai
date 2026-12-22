import { useRef } from 'react';
import {
  Download,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  formatTimeRangeShort,
  INITIAL_TIMETABLE,
  RESOURCE_REGISTRY,
} from '../shared/campusData.ts';
import type { AIHealthStatus, CampusState } from '../shared/types.ts';
import type { ParserMode } from '../hooks/useClassRescue.ts';

interface SettingsPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  parserMode: ParserMode;
  onChangeParserMode: (mode: ParserMode) => void;
  aiHealth: AIHealthStatus;
  onRefreshHealth: () => void;
  state: CampusState;
  onImportState: (json: string) => boolean;
  canUndo: boolean;
  onUndo: () => void;
  onReset: () => void;
  showToast: (message: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function SettingsPage({
  theme,
  onToggleTheme,
  parserMode,
  onChangeParserMode,
  aiHealth,
  onRefreshHealth,
  state,
  onImportState,
  canUndo,
  onUndo,
  onReset,
  showToast,
}: SettingsPageProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExportState = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `classrescue-state-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('State snapshot exported as JSON.', 'success');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportState(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 leading-tight">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Manage appearance, parser mode, persistent state backups, and review the official competition dataset.
        </p>
      </div>

      {/* Appearance & Parser Mode */}
      <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] divide-y divide-slate-200 dark:divide-[#1E2F4D]">
        <div className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Color theme
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Switch between midnight navy dark mode and clean light mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-slate-50 dark:bg-[#0D1526] px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16233A] transition-colors whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                Switch to Light Mode
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                Switch to Dark Mode
              </>
            )}
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Disruption parser mode
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Server Gemini status:{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {aiHealth.online && aiHealth.aiConfigured
                    ? `Connected (${aiHealth.model})`
                    : aiHealth.online
                    ? 'Server online — fallback parser active'
                    : 'Server offline — fallback parser active'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshHealth}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Recheck connection
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => onChangeParserMode('auto')}
              className={`text-left rounded-xl border p-4 transition-all ${
                parserMode === 'auto'
                  ? 'border-indigo-500 bg-indigo-50/75 dark:bg-indigo-500/15 ring-1 ring-inset ring-indigo-500/20'
                  : 'border-slate-200 dark:border-[#1E2F4D] bg-slate-50 dark:bg-[#0D1526] hover:border-slate-300 dark:hover:border-[#2A4066]'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Gemini AI (with transparent fallback)
              </div>
              <div className="mt-1 text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Uses server-side Gemini AI first. Labels clearly if rule-based fallback runs.
              </div>
            </button>
            <button
              type="button"
              onClick={() => onChangeParserMode('fallback_only')}
              className={`text-left rounded-xl border p-4 transition-all ${
                parserMode === 'fallback_only'
                  ? 'border-indigo-500 bg-indigo-50/75 dark:bg-indigo-500/15 ring-1 ring-inset ring-indigo-500/20'
                  : 'border-slate-200 dark:border-[#1E2F4D] bg-slate-50 dark:bg-[#0D1526] hover:border-slate-300 dark:hover:border-[#2A4066]'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Rule-Based Fallback Only
              </div>
              <div className="mt-1 text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Always parses locally using the deterministic multilingual rule parser.
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* State Persistence Controls */}
      <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Persistent state &amp; demo recovery
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            All timetable changes and disruptions persist automatically across browser refreshes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-slate-50 dark:bg-[#0D1526] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16233A] disabled:opacity-45 whitespace-nowrap"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo Last Change
          </button>
          <button
            type="button"
            onClick={handleExportState}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-slate-50 dark:bg-[#0D1526] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16233A] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export State JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-slate-50 dark:bg-[#0D1526] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16233A] whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Import State JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-500/20 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo
          </button>
        </div>
      </section>

      {/* Official Competition Dataset Reference */}
      <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
          Official Competition Dataset (Read-Only Reference)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
          <div className="rounded-lg bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-[#1E2F4D] p-4 space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              Initial Timetable
            </div>
            <div className="space-y-1.5 text-slate-600 dark:text-slate-400">
              {INITIAL_TIMETABLE.map((l) => (
                <div key={l.id} className="font-mono tabular-nums">
                  {formatTimeRangeShort(l.originalStartMin, l.originalEndMin)} · {l.className} · {l.subject} · {l.originalFaculty} · {l.originalRoom}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-[#1E2F4D] p-4 space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              Explicitly Free Availability
            </div>
            <div className="space-y-1.5 text-slate-600 dark:text-slate-400">
              {RESOURCE_REGISTRY.filter((r) => r.explicitFreePeriods.length > 0).map((r) => (
                <div key={r.id} className="font-mono tabular-nums">
                  {r.name} ·{' '}
                  {r.explicitFreePeriods
                    .map((p) => formatTimeRangeShort(p.startMin, p.endMin))
                    .join(', ')}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
