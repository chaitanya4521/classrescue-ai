import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Megaphone,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { buildTimetableCSV } from '../shared/engine.ts';
import type { Lecture, NavSection, StudentNotice } from '../shared/types.ts';

interface StudentNoticesPageProps {
  lectures: Lecture[];
  notices: StudentNotice[];
  onNavigate: (section: NavSection) => void;
  showToast: (message: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function StudentNoticesPage({
  lectures,
  notices,
  onNavigate,
  showToast,
}: StudentNoticesPageProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast('Notice copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      showToast('Clipboard permission blocked in this browser.', 'error');
    }
  };

  const handleShare = async (title: string, text: string) => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        return;
      } catch {
        // Fallback to clipboard silently when user cancels share sheet
      }
    }
    await handleCopy(`share-${title}`, text);
  };

  const handleDownloadNotice = (filename: string, text: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${filename}.`, 'success');
  };

  const handleDownloadCSV = () => {
    const csv = buildTimetableCSV(lectures);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `classrescue-timetable-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Updated timetable downloaded as CSV.', 'success');
  };

  const combinedText = notices.map((n) => n.message).join('\n\n');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 leading-tight">
            Student Notices
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Ready-to-share announcements drafted directly from verified timetable changes. Never marked delivered automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {notices.length > 0 && (
            <button
              type="button"
              onClick={() =>
                handleDownloadNotice(
                  `classrescue-notices-${new Date().toISOString().slice(0, 10)}.txt`,
                  combinedText
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#111C30] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#16233A] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Download All (.txt)
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadCSV}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/25 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Download Timetable CSV
          </button>
        </div>
      </div>

      {notices.length === 0 ? (
        <section className="surface-card rounded-2xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-[#16233A] text-slate-500 dark:text-slate-400 mb-4">
            <Megaphone className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            No notices needed right now
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Every class is running on the official baseline schedule. Once a recovery plan is applied, concise student notices appear here automatically.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-500/25 transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Report a Disruption
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {notices.map((notice) => {
            const statusColor =
              notice.status === 'rescued'
                ? 'text-emerald-600 dark:text-emerald-400'
                : notice.status === 'pending_confirmation'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-red-600 dark:text-red-400';
            const statusLabel =
              notice.status === 'rescued'
                ? 'Confirmed update · Ready to share'
                : notice.status === 'pending_confirmation'
                ? 'Pending suitability · Hold before sending'
                : 'Unresolved alert · Ready to share';

            return (
              <article
                key={notice.id}
                className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] overflow-hidden"
              >
                <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E2F4D] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {notice.className}
                      </span>{' '}
                      · {notice.subject} ·{' '}
                      <span className="font-mono tabular-nums">{notice.timeLabel}</span>
                    </div>
                    <div className={`text-xs font-medium mt-0.5 ${statusColor}`}>
                      {statusLabel}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Faculty:{' '}
                    <span className="text-slate-900 dark:text-slate-100 font-semibold">
                      {notice.updatedFaculty}
                    </span>{' '}
                    · Room:{' '}
                    <span className="text-slate-900 dark:text-slate-100 font-semibold">
                      {notice.updatedRoom}
                    </span>
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-[#1E2F4D] p-4.5 text-[14px] text-slate-800 dark:text-slate-100 leading-relaxed">
                    {notice.message}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(notice.id, notice.message)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#16233A] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2F4D] transition-colors whitespace-nowrap"
                    >
                      {copiedId === notice.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy notice
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleShare(
                          `${notice.className} ${notice.subject} Update`,
                          notice.message
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#16233A] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2F4D] transition-colors whitespace-nowrap"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share notice
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadNotice(
                          `notice-${notice.className.toLowerCase()}-${notice.subject.toLowerCase().replace(/\s+/g, '-')}.txt`,
                          notice.message
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263A5B] bg-white dark:bg-[#16233A] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2F4D] transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download notice
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
