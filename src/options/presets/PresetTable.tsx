import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { mixMode, type Mode } from '@/domain/state';
import type { PresetName } from '@/features/presets/types';
import { cn } from '@/lib/cn';
import { glyph } from '@/ui/glyphs';

export const controlsLabel: Record<Mode, string> = { [mixMode.full]: 'Full', [mixMode.limited]: 'Limited' };

export const presetText = ({ name, duplicateNumber }: PresetName) =>
  duplicateNumber === undefined ? name : `${name} ${duplicateNumber}`;

const cellsClass = '*:border-b *:border-rule *:px-2 *:py-1.75';
const headingClass = 'sticky top-0 z-3 bg-chrome';
const checkClass = 'relative z-1 ml-0.5 block size-4 accent-on enabled:cursor-pointer';
const sortArrow = { ascending: glyph.arrowUp, descending: glyph.arrowDown, none: glyph.arrowUpDown } as const;
const sortColumn = { name: 'name', controls: 'controls' } as const;
type SortColumn = (typeof sortColumn)[keyof typeof sortColumn];
const columns: ReadonlyArray<{ key: SortColumn; label: string; className?: string }> = [
  { key: sortColumn.name, label: 'Preset name' },
  { key: sortColumn.controls, label: 'Controls', className: 'w-22' },
];

type PresetRow = PresetName & { key: string; mode: Mode };

type PresetTableProps<Row extends PresetRow> = Readonly<{
  label: string;
  rows: readonly Row[];
  selected: ReadonlySet<string>;
  select: (keys: ReadonlySet<string>) => void;
  renderName: (row: Row) => ReactNode;
  empty?: ReactNode;
  highlighted?: ReadonlySet<string>;
  disabled?: boolean;
  className?: string;
}>;

export function PresetTable<Row extends PresetRow>({
  label,
  rows,
  selected,
  select,
  renderName,
  empty,
  highlighted,
  disabled,
  className,
}: PresetTableProps<Row>) {
  const all = useRef<HTMLInputElement>(null);
  const id = useId();
  const [sort, setSort] = useState<{ by: SortColumn; descending: boolean }>({
    by: sortColumn.name,
    descending: false,
  });

  const sorted = useMemo(() => {
    const direction = sort.descending ? -1 : 1;
    return [...rows].sort((a, b) => {
      if (sort.by === sortColumn.name) return direction * a.name.localeCompare(b.name);
      return direction * a.mode.localeCompare(b.mode) || a.name.localeCompare(b.name);
    });
  }, [rows, sort]);

  const count = rows.filter(({ key }) => selected.has(key)).length;
  const allSelected = count > 0 && count === rows.length;
  const bulkLabel = allSelected ? 'Deselect all presets' : 'Select all presets';

  useLayoutEffect(() => {
    if (all.current) all.current.indeterminate = count > 0 && !allSelected;
  }, [count, allSelected]);

  function toggle(key: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(key);
    else next.delete(key);
    select(next);
  }

  function sortDirection(by: SortColumn) {
    if (sort.by !== by) return undefined;
    return sort.descending ? 'descending' : 'ascending';
  }

  return (
    <div
      className={cn(
        'overflow-y-auto overscroll-contain rounded-sm border border-shade bg-button scroll-pt-8.5',
        className,
      )}
    >
      <table className="w-full table-fixed border-separate border-spacing-0 text-left" aria-label={label}>
        <thead>
          <tr className={cellsClass}>
            <th scope="col" className={cn(headingClass, 'w-9')} aria-label="Selection">
              <input
                ref={all}
                type="checkbox"
                className={cn(
                  checkClass,
                  'marked:grid marked:appearance-none marked:place-items-center marked:rounded-sm marked:bg-on marked:after:w-2.5 marked:after:border-t-2 marked:after:border-white',
                )}
                aria-label={bulkLabel}
                title={bulkLabel}
                checked={allSelected}
                disabled={disabled || !rows.length}
                onChange={({ currentTarget: { checked } }) =>
                  select(new Set(checked ? rows.map(({ key }) => key) : []))
                }
              />
            </th>
            {columns.map(({ key, label, className }) => {
              const direction = sortDirection(key);
              return (
                <th key={key} scope="col" className={cn(headingClass, className)} aria-sort={direction}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-1 text-left hover:underline"
                    data-sort={key}
                    onClick={() =>
                      setSort((current) => ({ by: key, descending: current.by === key && !current.descending }))
                    }
                  >
                    {label}{' '}
                    <span aria-hidden="true" className={cn('text-xs', !direction && 'opacity-50')}>
                      {sortArrow[direction ?? 'none']}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && (
            <tr className={cn(cellsClass, 'last:*:border-b-0')}>
              <td colSpan={columns.length + 1}>{empty}</td>
            </tr>
          )}
          {sorted.map((row) => {
            const checkId = `${id}-${row.key}`;
            const modeId = `${checkId}-mode`;
            return (
              <tr
                key={row.key}
                className={cn(
                  cellsClass,
                  'relative transition-colors last:*:border-b-0 hover:bg-on/12 has-checked:bg-on/18 has-checked:hover:bg-on/26',
                  highlighted?.has(row.key) && 'bg-live/35',
                )}
              >
                <td>
                  <input
                    id={checkId}
                    type="checkbox"
                    className={checkClass}
                    aria-label={presetText(row)}
                    aria-describedby={modeId}
                    checked={selected.has(row.key)}
                    disabled={disabled}
                    onChange={({ currentTarget: { checked } }) => toggle(row.key, checked)}
                  />
                  <label htmlFor={checkId} aria-hidden="true" className="absolute inset-0 cursor-pointer" />
                </td>
                <td className="wrap-anywhere">{renderName(row)}</td>
                <td id={modeId}>{controlsLabel[row.mode]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
