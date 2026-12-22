import { Menu, Moon, Sun, Wifi, WifiOff } from 'lucide-react';
import type { AIHealthStatus, NavSection } from '../shared/types.ts';

interface TopBarProps {
  activeSection: NavSection;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenMobileNav: () => void;
  aiHealth: AIHealthStatus;
  parserMode: 'auto' | 'fallback_only';
}

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  timetable: 'Live Timetable',
  assistant: 'AI Rescue Assistant',
  availability: 'Resource Availability',
  conflicts: 'Conflict Radar',
  history: 'Disruption History',
  notices: 'Student Notices',
  architecture: 'System Architecture',
  settings: 'Settings',
};

export function TopBar({
  activeSection,
  theme,
  onToggleTheme,
  onOpenMobileNav,
  aiHealth,
  parserMode,
}: TopBarProps) {
  const formattedDate = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const aiConnected = parserMode === 'auto' && aiHealth.online && aiHealth.aiConfigured;
  const aiLabel =
    parserMode === 'fallback_only'
      ? 'Rule-Based Mode'
      : aiConnected
      ? 'Gemini Connected'
      : aiHealth.online
      ? 'Fallback Ready'
      : 'Offline Fallback';

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-[#1B2B47] bg-white/85 dark:bg-[#0B1120]/85 backdrop-blur-xl">
      <div className="flex h-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 max-w-[1440px] mx-auto w-full">
        {/* Left: Mobile drawer button + clean breadcrumb */}
        <div className="flex items-center gap-3 min-w-0 text-[13.5px]">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-[#1E2F4D] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16233A] transition-colors shrink-0"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap lg:hidden">
              ClassRescue AI
            </span>
            <span className="text-slate-300 dark:text-slate-600 lg:hidden">/</span>
            <span className="hidden lg:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
              Workspace
            </span>
            <span className="hidden lg:inline text-slate-300 dark:text-slate-600">/</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate whitespace-nowrap">
              {SECTION_TITLES[activeSection]}
            </span>
          </div>
        </div>

        {/* Right: Date · Live AI connection · Theme toggle · Coordinator profile */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <span className="hidden md:inline text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            {formattedDate}
          </span>

          <span className="hidden md:inline h-3.5 w-px bg-slate-200 dark:bg-[#1E2F4D]" aria-hidden="true" />

          <div
            className="hidden sm:flex items-center gap-1.5 text-xs whitespace-nowrap"
            title={
              aiConnected
                ? `Connected to ${aiHealth.model} via server-side API`
                : 'Rule-based local parser active when Gemini is unavailable'
            }
          >
            {aiConnected ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            )}
            <span
              className={
                aiConnected
                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                  : 'text-amber-700 dark:text-amber-400 font-medium'
              }
            >
              {aiLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-[#1E2F4D] bg-slate-50 dark:bg-[#111C30] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16233A] transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-slate-200 dark:border-[#1E2F4D] whitespace-nowrap">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200 ring-1 ring-inset ring-indigo-200/80 dark:ring-indigo-400/30">
              AC
            </div>
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Coordinator
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
