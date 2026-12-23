import type { Mode } from '@nightcorify/formats/domain/player-state';
import type { PresetName } from '@nightcorify/formats/presets/preset-types';
import { CheckTable, checkTableHeadingClass } from '@nightcorify/ui/components/CheckTable';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { cn } from '@nightcorify/ui/lib/class-names';
import { type JSX, type ReactNode, useId, useMemo, useState } from 'react';
import { controlsLabel, presetText } from './preset-table-labels';

const sortIcon = { ascending: 'sortAscending', descending: 'sortDescending', none: 'sortNone' } as const;
const sortColumn = { name: 'name', controls: 'controls' } as const;
type SortColumn = (typeof sortColumn)[keyof typeof sortColumn];
const columns: ReadonlyArray<{ key: SortColumn; heading: string; widthClass?: string }> = [
  { key: sortColumn.name, heading: 'Name' },
  { key: sortColumn.controls, heading: 'Controls', widthClass: 'w-22' },
];

type PresetRow = PresetName & { key: string; mode: Mode };

type PresetTableProps<Row extends PresetRow> = Readonly<{
  label: string;
  rows: readonly Row[];
  selected: ReadonlySet<string>;
  select: (keys: ReadonlySet<string>) => void;
  renderName: (row: Row) => ReactNode;
  empty?: ReactNode;
  highlighted?: ReadonlySet<string> | undefined;
  disabled?: boolean;
  className?: string;
}>;

export function PresetTable<Row extends PresetRow>({ rows, renderName, ...table }: PresetTableProps<Row>): JSX.Element {
  const id = useId();
  const [sort, setSort] = useState<{ by: SortColumn; descending: boolean }>({
    by: sortColumn.name,
    descending: false,
  });

  const sorted = useMemo(() => {
    const direction = sort.descending ? -1 : 1;
    return [...rows].sort((a, b) => {
      if (sort.by === sortColumn.name) {
        return direction * a.name.localeCompare(b.name);
      }

      return direction * a.mode.localeCompare(b.mode) || a.name.localeCompare(b.name);
    });
  }, [rows, sort]);

  function sortDirection(by: SortColumn) {
    if (sort.by !== by) {
      return;
    }

    return sort.descending ? 'descending' : 'ascending';
  }

  const modeId = (row: Row) => `${id}-${row.key}-mode`;

  return (
    <CheckTable
      {...table}
      nouns="presets"
      rows={sorted}
      columnCount={columns.length}
      headings={columns.map(({ key, heading, widthClass }) => {
        const direction = sortDirection(key);
        return (
          <th key={key} scope="col" className={cn(checkTableHeadingClass, widthClass)} aria-sort={direction}>
            <button
              type="button"
              className="flex w-full items-center gap-1 text-left hover:underline"
              data-sort={key}
              onClick={() => setSort((current) => ({ by: key, descending: current.by === key && !current.descending }))}
            >
              {heading} <PixelIcon name={sortIcon[direction ?? 'none']} className={cn(!direction && 'opacity-50')} />
            </button>
          </th>
        );
      })}
      rowLabel={presetText}
      rowDescriptionId={modeId}
      renderCells={(row) => (
        <>
          <td className="wrap-anywhere">{renderName(row)}</td>
          <td id={modeId(row)}>{controlsLabel[row.mode]}</td>
        </>
      )}
    />
  );
}
