import { type JSX, type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { cn } from '../lib/class-names';

const cellsClass = '*:h-8 *:border-b *:border-rule *:px-2 *:py-1.5';
export const checkTableHeadingClass = 'sticky top-0 z-3 bg-chrome';
const checkClass = 'relative z-1 block size-4 accent-on enabled:cursor-pointer';
const selectAllClass =
  'marked:grid marked:appearance-none marked:place-items-center marked:rounded-xs marked:bg-on marked:after:w-2.5 marked:after:border-t-2 marked:after:border-white';

type CheckTableProps<Row extends { key: string }> = Readonly<{
  label: string;
  nouns: string;
  rows: readonly Row[];
  selected: ReadonlySet<string>;
  select: (keys: ReadonlySet<string>) => void;
  headings: ReactNode;
  columnCount: number;
  rowLabel: (row: Row) => string;
  rowDescriptionId?: ((row: Row) => string) | undefined;
  renderCells: (row: Row) => ReactNode;
  empty?: ReactNode;
  highlighted?: ReadonlySet<string> | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}>;

export function CheckTable<Row extends { key: string }>({
  label,
  nouns,
  rows,
  selected,
  select,
  headings,
  columnCount,
  rowLabel,
  rowDescriptionId,
  renderCells,
  empty,
  highlighted,
  disabled,
  className,
}: CheckTableProps<Row>): JSX.Element {
  const all = useRef<HTMLInputElement>(null);
  const id = useId();

  const count = rows.filter(({ key }) => selected.has(key)).length;
  const allSelected = count > 0 && count === rows.length;
  const bulkLabel = `${allSelected ? 'Deselect' : 'Select'} all ${nouns}`;

  useLayoutEffect(() => {
    if (all.current) {
      all.current.indeterminate = count > 0 && !allSelected;
    }
  }, [count, allSelected]);

  function toggle(key: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) {
      next.add(key);
    } else {
      next.delete(key);
    }

    select(next);
  }

  return (
    <div
      className={cn('border-shade bg-button relative scroll-pt-8 overflow-y-auto overscroll-contain border', className)}
    >
      <table className="w-full table-fixed border-separate border-spacing-0 text-left" aria-label={label}>
        <thead>
          <tr className={cellsClass}>
            <th scope="col" className={cn(checkTableHeadingClass, 'w-8')} aria-label="Selection">
              <input
                ref={all}
                type="checkbox"
                className={cn(checkClass, selectAllClass)}
                aria-label={bulkLabel}
                title={bulkLabel}
                checked={allSelected}
                disabled={disabled || !rows.length}
                onChange={({ currentTarget: { checked } }) =>
                  select(new Set(checked ? rows.map(({ key }) => key) : []))
                }
              />
            </th>
            {headings}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr className={cn(cellsClass, 'last:*:border-b-0')}>
              <td colSpan={columnCount + 1}>
                <span className="absolute inset-x-0 top-8 bottom-0 grid place-items-center px-2 text-center">
                  {empty}
                </span>
              </td>
            </tr>
          )}
          {rows.map((row) => {
            const checkId = `${id}-${row.key}`;
            return (
              <tr
                key={row.key}
                className={cn(
                  cellsClass,
                  'hover:bg-on/12 has-checked:bg-on/24 has-checked:hover:bg-on/32 relative transition-colors last:*:border-b-0',
                  highlighted?.has(row.key) && 'bg-live/35',
                )}
              >
                <td>
                  <input
                    id={checkId}
                    type="checkbox"
                    className={checkClass}
                    aria-describedby={rowDescriptionId?.(row)}
                    checked={selected.has(row.key)}
                    disabled={disabled}
                    onChange={({ currentTarget: { checked } }) => toggle(row.key, checked)}
                  />
                  <label htmlFor={checkId} className="absolute inset-0 cursor-pointer">
                    <span className="sr-only">{rowLabel(row)}</span>
                  </label>
                </td>
                {renderCells(row)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
