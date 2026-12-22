import {
  Activity,
  CalendarClock,
  Cpu,
  Grid3x3,
  History,
  LayoutDashboard,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { NavSection } from '../shared/types.ts';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  unresolvedCount: number;
  conflictCount: number;
  noticeCount: number;
}

interface NavGroup {
  label: string;
  items: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operations',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'timetable', label: 'Live Timetable', icon: CalendarClock },
      { id: 'assistant', label: 'AI Rescue Assistant', icon: Sparkles },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { id: 'availability', label: 'Resource Availability', icon: Grid3x3 },
      { id: 'conflicts', label: 'Conflict Radar', icon: ShieldAlert },
      { id: 'history', label: 'Disruption History', icon: History },
      { id: 'notices', label: 'Student Notices', icon: Megaphone },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'architecture', label: 'System Architecture', icon: Cpu },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function Sidebar({
  active,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  unresolvedCount,
  conflictCount,
  noticeCount,
}: SidebarProps) {
  const getCountHint = (id: NavSection): { count: number; tone: string } | null => {
    if (id === 'conflicts' && (conflictCount > 0 || unresolvedCount > 0)) {
      return {
        count: conflictCount + unresolvedCount,
        tone:
          conflictCount > 0
            ? 'text-red-600 dark:text-red-400'
            : 'text-amber-600 dark:text-amber-400',
      };
    }
    if (id === 'notices' && noticeCount > 0) {
      return {
        count: noticeCount,
        tone: 'text-indigo-600 dark:text-cyan-400',
      };
    }
    return null;
  };

  const renderContent = (isMobile: boolean) => {
    const isNarrow = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col bg-white dark:bg-[#0D1526] border-r border-slate-200 dark:border-[#1B2B47]">
        {/* Brand header inside sidebar */}
        <div
          className={`flex h-16 items-center border-b border-slate-200 dark:border-[#1B2B47] shrink-0 ${
            isNarrow ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onSelect('overview');
              if (isMobile) onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 min-w-0"
          >
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-sm shadow-indigo-500/25">
              <Activity className="h-[17px] w-[17px]" strokeWidth={2.25} />
            </div>
            {!isNarrow && (
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap leading-tight">
                  ClassRescue AI
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap leading-tight mt-0.5">
                  RSCOE · AIgnite 2026
                </div>
              </div>
            )}
          </button>

          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#16233A] transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Grouped Navigation links */}
        <nav
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
          aria-label="Main navigation"
        >
          {NAV_GROUPS.map((group, groupIdx) => (
            <div key={group.label} className={groupIdx > 0 && isNarrow ? 'pt-3 border-t border-slate-200 dark:border-[#1B2B47]' : ''}>
              {!isNarrow && (
                <div className="px-3 mb-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = active === item.id;
                  const hint = getCountHint(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        if (isMobile) onCloseMobile();
                      }}
                      title={isNarrow ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group flex w-full items-center rounded-lg text-[13.5px] font-medium transition-colors duration-150 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        isNarrow ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
                      } ${
                        isActive
                          ? 'bg-indigo-50/90 text-indigo-700 ring-1 ring-inset ring-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-400/25'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#152238] dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon
                        className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                          isActive
                            ? 'text-indigo-600 dark:text-indigo-300'
                            : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                        }`}
                        strokeWidth={isActive ? 2.1 : 1.8}
                      />
                      {!isNarrow && (
                        <>
                          <span className="truncate flex-1 text-left">
                            {item.label}
                          </span>
                          {hint && (
                            <span
                              className={`font-mono text-[11.5px] font-semibold tabular-nums ${hint.tone}`}
                            >
                              {hint.count}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Quiet schedule context + collapse control */}
        <div className="border-t border-slate-200 dark:border-[#1B2B47] p-3 shrink-0 space-y-2">
          {!isNarrow && (
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#111C30] border border-slate-200/80 dark:border-[#1E2F4D]">
              <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                Active Window
              </div>
              <div className="font-mono text-[11.5px] tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                10:00 AM – 1:00 PM
              </div>
            </div>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`hidden lg:flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#152238] dark:hover:text-slate-100 transition-colors ${
                isNarrow ? 'justify-center' : ''
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">Collapse rail</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out sticky top-0 h-screen ${
          collapsed ? 'w-[72px]' : 'w-[258px]'
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[268px] max-w-[86vw] h-full shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
