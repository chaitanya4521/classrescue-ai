import { useState } from 'react';
import { PERIOD_SLOTS, RESOURCE_REGISTRY } from '../shared/campusData.ts';
import {
  buildAvailabilityMatrix,
  type MatrixCell,
  type MatrixCellState,
} from '../shared/engine.ts';
import type { DisruptionRecord, Lecture, ResourceType } from '../shared/types.ts';

interface AvailabilityMatrixPageProps {
  lectures: Lecture[];
  disruptions: DisruptionRecord[];
}

const CELL_STYLES: Record<
  MatrixCellState,
  { bg: string; text: string; label: string }
> = {
  free: {
    bg: 'bg-emerald-50/90 dark:bg-emerald-500/[0.11] border-emerald-200 dark:border-emerald-500/30',
    text: 'text-emerald-800 dark:text-emerald-300',
    label: 'Confirmed free',
  },
  scheduled: {
    bg: 'bg-indigo-50/90 dark:bg-indigo-500/[0.13] border-indigo-200 dark:border-indigo-500/30',
    text: 'text-indigo-800 dark:text-indigo-200',
    label: 'Scheduled',
  },
  unavailable: {
    bg: 'bg-red-50/90 dark:bg-red-500/[0.12] border-red-200 dark:border-red-500/30',
    text: 'text-red-800 dark:text-red-300',
    label: 'Unavailable',
  },
  unspecified: {
    bg: 'bg-slate-50 dark:bg-[#0D1526] border-slate-200/80 dark:border-[#1E2F4D]',
    text: 'text-slate-500 dark:text-slate-400',
    label: 'Not specified',
  },
};

const GROUP_LABELS: Record<ResourceType, string> = {
  faculty: 'Faculty Members',
  room: 'Classrooms',
  lab: 'Laboratories',
};

export function AvailabilityMatrixPage({
  lectures,
  disruptions,
}: AvailabilityMatrixPageProps) {
  const matrix = buildAvailabilityMatrix(lectures, disruptions);
  const [selectedCell, setSelectedCell] = useState<MatrixCell | null>(null);

  // Live slot counts calculated directly from the 27 matrix cells
  const flatCells = matrix.flat();
  const counts = {
    free: flatCells.filter((c) => c.state === 'free').length,
    scheduled: flatCells.filter((c) => c.state === 'scheduled').length,
    unavailable: flatCells.filter((c) => c.state === 'unavailable').length,
    unspecified: flatCells.filter((c) => c.state === 'unspecified').length,
  };

  const groups: ResourceType[] = ['faculty', 'room', 'lab'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 leading-tight">
          Resource Availability Matrix
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Real-time view across all 9 official resources and 3 periods. Unspecified slots are never assumed free.
        </p>
      </div>

      {/* Live Summary Strip (real cell counts across 27 slots) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Confirmed free slots', value: counts.free, color: 'text-emerald-600 dark:text-emerald-400', swatch: 'bg-emerald-500' },
          { label: 'Scheduled slots', value: counts.scheduled, color: 'text-indigo-600 dark:text-indigo-400', swatch: 'bg-indigo-500' },
          { label: 'Disrupted slots', value: counts.unavailable, color: 'text-red-600 dark:text-red-400', swatch: 'bg-red-500' },
          { label: 'Not specified slots', value: counts.unspecified, color: 'text-slate-600 dark:text-slate-400', swatch: 'bg-slate-400 dark:bg-slate-600' },
        ].map((item) => (
          <div
            key={item.label}
            className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] px-4 py-3.5 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                <span className={`h-2 w-2 rounded-sm shrink-0 ${item.swatch}`} />
                <span className="truncate">{item.label}</span>
              </div>
            </div>
            <span className={`font-mono text-xl font-semibold tabular-nums ${item.color}`}>
              {item.value}
            </span>
          </div>
        ))}
      </div>

      {/* Grouped Matrix Table */}
      <section className="surface-card rounded-xl border border-slate-200 dark:border-[#1E2F4D] bg-white dark:bg-[#111C30] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[700px]">
            <thead className="bg-slate-50 dark:bg-[#0D1526] text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#1E2F4D]">
              <tr>
                <th className="px-6 py-3.5 font-medium w-[220px]">Resource</th>
                {PERIOD_SLOTS.map((slot) => (
                  <th key={slot.id} className="px-4 py-3.5 font-medium">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                      {slot.label}
                    </span>
                    <span className="block text-[11px] font-normal text-slate-400 mt-0.5">
                      {slot.longLabel}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((groupType) => {
                const groupRows = RESOURCE_REGISTRY.map((res, idx) => ({
                  res,
                  cells: matrix[idx],
                })).filter((entry) => entry.res.type === groupType);

                return (
                  <FragmentGroup
                    key={groupType}
                    label={GROUP_LABELS[groupType]}
                    rows={groupRows}
                    selectedCell={selectedCell}
                    onSelectCell={setSelectedCell}
                  />
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Interactive selected-cell evidence bar */}
        <div className="px-6 py-3.5 bg-slate-50/80 dark:bg-[#0D1526] border-t border-slate-200 dark:border-[#1E2F4D] text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
          {selectedCell ? (
            <>
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {selectedCell.resourceName}
                </span>{' '}
                <span className="text-slate-400">·</span>{' '}
                <span className="font-mono tabular-nums">{selectedCell.slotId}</span>{' '}
                <span className="text-slate-400">—</span>{' '}
                <span>{selectedCell.detail}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="text-indigo-600 dark:text-cyan-400 font-medium hover:underline whitespace-nowrap"
              >
                Clear selection
              </button>
            </>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              Hover or click any slot cell to inspect exact availability evidence.
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

function FragmentGroup({
  label,
  rows,
  selectedCell,
  onSelectCell,
}: {
  label: string;
  rows: Array<{
    res: (typeof RESOURCE_REGISTRY)[number];
    cells: MatrixCell[];
  }>;
  selectedCell: MatrixCell | null;
  onSelectCell: (cell: MatrixCell) => void;
}) {
  return (
    <>
      <tr className="bg-slate-50/60 dark:bg-[#0F192D] border-y border-slate-200/80 dark:border-[#1E2F4D]">
        <td
          colSpan={4}
          className="px-6 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400"
        >
          {label}
        </td>
      </tr>
      {rows.map(({ res, cells }) => (
        <tr
          key={res.id}
          className="border-b border-slate-200/70 dark:border-[#1E2F4D] last:border-b-0 hover:bg-slate-50/40 dark:hover:bg-[#152238]/30 transition-colors"
        >
          <td className="px-6 py-3">
            <div className="font-semibold text-[13.5px] text-slate-900 dark:text-slate-100">
              {res.name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
              {res.type}
            </div>
          </td>
          {cells.map((cell) => {
            const style = CELL_STYLES[cell.state];
            const isSelected =
              selectedCell?.resourceName === cell.resourceName &&
              selectedCell?.slotId === cell.slotId;

            return (
              <td key={`${res.id}-${cell.slotId}`} className="px-3 py-2.5">
                <button
                  type="button"
                  title={cell.detail}
                  onClick={() => onSelectCell(cell)}
                  className={`w-full text-left rounded-lg border px-3 py-2.5 text-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    style.bg
                  } ${
                    isSelected
                      ? 'ring-2 ring-indigo-500/60 dark:ring-cyan-400/60'
                      : 'hover:brightness-[0.98] dark:hover:brightness-110'
                  }`}
                >
                  <div className={`font-semibold ${style.text}`}>{style.label}</div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[215px]">
                    {cell.state === 'scheduled' && cell.lecture
                      ? `${cell.lecture.className} · ${cell.lecture.subject}`
                      : cell.state === 'unavailable'
                      ? cell.disruptionReason || 'Disrupted'
                      : cell.state === 'free'
                      ? 'Eligible replacement'
                      : 'Needs confirmation'}
                  </div>
                </button>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
