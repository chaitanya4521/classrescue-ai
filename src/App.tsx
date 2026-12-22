/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { useClassRescue } from './hooks/useClassRescue.ts';
import type { NavSection } from './shared/types.ts';
import { Sidebar } from './components/Sidebar.tsx';
import { TopBar } from './components/TopBar.tsx';
import { OverviewPage } from './components/OverviewPage.tsx';
import { LiveTimetablePage } from './components/LiveTimetablePage.tsx';
import { AssistantPage } from './components/AssistantPage.tsx';
import { AvailabilityMatrixPage } from './components/AvailabilityMatrixPage.tsx';
import { ConflictRadarPage } from './components/ConflictRadarPage.tsx';
import { DisruptionHistoryPage } from './components/DisruptionHistoryPage.tsx';
import { StudentNoticesPage } from './components/StudentNoticesPage.tsx';
import { ArchitecturePage } from './components/ArchitecturePage.tsx';
import { SettingsPage } from './components/SettingsPage.tsx';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const rescue = useClassRescue();

  const renderPage = () => {
    switch (activeSection) {
      case 'overview':
        return (
          <OverviewPage
            lectures={rescue.state.lectures}
            disruptions={rescue.state.disruptions}
            metrics={rescue.metrics}
            onNavigate={setActiveSection}
            canUndo={rescue.canUndo}
            onUndo={rescue.undoLastChange}
            onReset={rescue.resetDemo}
            theme={rescue.theme}
          />
        );
      case 'timetable':
        return (
          <LiveTimetablePage
            lectures={rescue.state.lectures}
            onConfirmSuitability={rescue.confirmSuitability}
            onApplyConditional={rescue.applyConditionalAlternative}
            onNavigate={setActiveSection}
            showToast={rescue.showToast}
          />
        );
      case 'assistant':
        return (
          <AssistantPage
            lectures={rescue.state.lectures}
            disruptions={rescue.state.disruptions}
            parserMode={rescue.parserMode}
            onApplyPlan={rescue.applyRecoveryPlan}
            onApplyPlanAndConditional={rescue.applyPlanAndConditional}
            onNavigate={setActiveSection}
            showToast={rescue.showToast}
          />
        );
      case 'availability':
        return (
          <AvailabilityMatrixPage
            lectures={rescue.state.lectures}
            disruptions={rescue.state.disruptions}
          />
        );
      case 'conflicts':
        return (
          <ConflictRadarPage
            lectures={rescue.state.lectures}
            metrics={rescue.metrics}
            onApplyConditional={rescue.applyConditionalAlternative}
            onNavigate={setActiveSection}
          />
        );
      case 'history':
        return (
          <DisruptionHistoryPage
            disruptions={rescue.state.disruptions}
            canUndo={rescue.canUndo}
            onUndo={rescue.undoLastChange}
            onReset={rescue.resetDemo}
            onNavigate={setActiveSection}
          />
        );
      case 'notices':
        return (
          <StudentNoticesPage
            lectures={rescue.state.lectures}
            notices={rescue.notices}
            onNavigate={setActiveSection}
            showToast={rescue.showToast}
          />
        );
      case 'architecture':
        return <ArchitecturePage />;
      case 'settings':
        return (
          <SettingsPage
            theme={rescue.theme}
            onToggleTheme={rescue.toggleTheme}
            parserMode={rescue.parserMode}
            onChangeParserMode={rescue.setParserMode}
            aiHealth={rescue.aiHealth}
            onRefreshHealth={rescue.checkHealth}
            state={rescue.state}
            onImportState={rescue.importStateJson}
            canUndo={rescue.canUndo}
            onUndo={rescue.undoLastChange}
            onReset={rescue.resetDemo}
            showToast={rescue.showToast}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F5F7FB] dark:bg-[#0B1120] text-slate-900 dark:text-slate-50 transition-colors duration-150">
      <Sidebar
        active={activeSection}
        onSelect={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        unresolvedCount={rescue.metrics.unresolvedLectures}
        conflictCount={rescue.metrics.schedulingConflicts}
        noticeCount={rescue.notices.length}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          theme={rescue.theme}
          onToggleTheme={rescue.toggleTheme}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          aiHealth={rescue.aiHealth}
          parserMode={rescue.parserMode}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 max-w-[1440px] w-full mx-auto">
          <div key={activeSection} className="animate-view-enter">
            {renderPage()}
          </div>
        </main>
      </div>

      {/* Subtle toast notification with real 4s countdown bar */}
      {rescue.toast && (
        <div
          key={rescue.toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-slate-200 dark:border-[#263A5B] bg-white/95 dark:bg-[#111C30]/95 backdrop-blur-md shadow-xl overflow-hidden animate-view-enter"
        >
          <div className="px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-100">
            {rescue.toast.tone === 'success' && (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            )}
            {rescue.toast.tone === 'warning' && (
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
            )}
            {rescue.toast.tone === 'error' && (
              <XCircle className="h-4 w-4 text-red-500 shrink-0" />
            )}
            {rescue.toast.tone === 'info' && (
              <Info className="h-4 w-4 text-indigo-500 shrink-0" />
            )}
            <span>{rescue.toast.message}</span>
          </div>
          <div className="h-[2px] w-full bg-slate-100 dark:bg-[#1A2942]">
            <div
              className={`toast-bar h-full ${
                rescue.toast.tone === 'success'
                  ? 'bg-emerald-500'
                  : rescue.toast.tone === 'warning'
                  ? 'bg-amber-500'
                  : rescue.toast.tone === 'error'
                  ? 'bg-red-500'
                  : 'bg-indigo-500'
              }`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
