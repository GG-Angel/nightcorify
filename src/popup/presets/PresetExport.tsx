import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { mixMode, type Mode } from '@/domain/state';
import { downloadPresets } from '@/features/presets/export';
import type { ExportPreset } from '@/features/presets/types';
import { warn } from '@/lib/log';
import { Button } from '../ui/Button';
import { glyph } from '../ui/glyphs';
import { PopupWindow, TitleBar } from '../ui/PopupWindow';
import { PresetNameLabel } from './PresetNameLabel';
import { cn } from '@/lib/cn';

const controlsLabel: Record<Mode, string> = { [mixMode.full]: 'Full', [mixMode.limited]: 'Limited' };
const empty: ExportPreset[] = [];
const rowKey = ({ mode, id }: ExportPreset) => `${mode}:${id}`;
const exportTitleId = 'preset-export-title';
const exportCellsClass = '*:border-b *:border-rule *:px-2 *:py-1.75';
const exportHeadingClass = 'sticky top-0 z-2 bg-chrome';
const exportCheckClass = 'relative z-1 ml-0.5 size-4 accent-on enabled:cursor-pointer';
const sortArrow = { ascending: glyph.arrowUp, descending: glyph.arrowDown, none: glyph.arrowUpDown } as const;
const sortColumn = { name: 'name', controls: 'controls' } as const;
type SortColumn = (typeof sortColumn)[keyof typeof sortColumn];
type PresetExportFields = { selectedKeys: string[] };
const sortableColumns: ReadonlyArray<{ key: SortColumn; label: string; className?: string }> = [
  { key: sortColumn.name, label: 'Preset name' },
  { key: sortColumn.controls, label: 'Controls', className: 'w-22' },
];

type PresetExportProps = Readonly<{
  presets?: ExportPreset[];
  close: () => void;
}>;

export function PresetExport({ presets, close }: PresetExportProps) {
  const all = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLElement>(null);

  const [sort, setSort] = useState<{ by: SortColumn; descending: boolean }>({
    by: sortColumn.name,
    descending: false,
  });
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<PresetExportFields>({ defaultValues: { selectedKeys: [] } });
  const {
    field: { value: selectedKeys, onChange: changeSelection },
  } = useController({ control, name: 'selectedKeys', rules: { required: 'Choose at least one preset.' } });
  const selected = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const errorMessage = errors.selectedKeys?.message ?? errors.root?.message;

  const open = presets !== undefined;
  const rows = useMemo(() => {
    if (!presets) return empty;
    const direction = sort.descending ? -1 : 1;
    return [...presets].sort((a, b) => {
      if (sort.by === sortColumn.name) return direction * a.name.localeCompare(b.name);
      return direction * a.mode.localeCompare(b.mode) || a.name.localeCompare(b.name);
    });
  }, [presets, sort]);

  const count = selected.size;
  const allSelected = count > 0 && count === rows.length;
  const bulkLabel = allSelected ? 'Deselect all presets' : 'Select all presets';
  const presetNoun = count === 1 ? 'preset' : 'presets';
  const submitLabel = count ? `Export ${count} ${presetNoun}` : 'Export';

  useLayoutEffect(() => {
    if (all.current) all.current.indeterminate = count > 0 && !allSelected;
  }, [count, allSelected]);

  useLayoutEffect(() => {
    if (!open) return;
    if (grid.current) grid.current.scrollTop = 0;
    title.current?.focus();
  }, [open]);

  function sortBy(by: SortColumn) {
    setSort((current) => ({ by, descending: current.by === by && !current.descending }));
  }

  function sortDirection(by: SortColumn) {
    if (sort.by !== by) return undefined;
    return sort.descending ? 'descending' : 'ascending';
  }

  function leave() {
    reset();
    close();
  }

  function submit({ selectedKeys }: PresetExportFields) {
    const keys = new Set(selectedKeys);
    try {
      downloadPresets(rows.filter((preset) => keys.has(rowKey(preset))));
      leave();
    } catch (error) {
      warn('Could not export presets.', error);
      setError('root', { type: 'download', message: 'Could not export presets. Try again.' });
    }
  }

  return (
    <PopupWindow id="preset-export" aria-labelledby={exportTitleId} hidden={!open}>
      <TitleBar>
        <h1 ref={title} id={exportTitleId} tabIndex={-1}>
          Export presets
        </h1>
      </TitleBar>
      <form id="preset-export-form" className="grid gap-2.5 p-3" onSubmit={handleSubmit(submit)}>
        <p>Choose presets to export in one JSON file.</p>
        <section
          ref={grid}
          id="preset-export-grid"
          className="min-h-36 max-h-77.5 overflow-y-auto overscroll-contain rounded-sm border border-shade bg-button scroll-pt-8.5"
          aria-label="Preset list"
        >
          <table className="w-full table-fixed border-separate border-spacing-0 text-left" aria-label="Saved presets">
            <thead>
              <tr className={exportCellsClass}>
                <th scope="col" className={cn(exportHeadingClass, 'w-9')} aria-label="Selection">
                  <input
                    ref={all}
                    id="preset-export-all"
                    type="checkbox"
                    className={cn(
                      exportCheckClass,
                      'block marked:grid marked:appearance-none marked:place-items-center marked:rounded-sm marked:bg-on marked:after:w-2.5 marked:after:border-t-2 marked:after:border-white',
                    )}
                    aria-label={bulkLabel}
                    title={bulkLabel}
                    checked={allSelected}
                    disabled={!rows.length}
                    onChange={({ currentTarget: { checked } }) => changeSelection(checked ? rows.map(rowKey) : [])}
                  />
                </th>
                {sortableColumns.map(({ key, label, className }) => {
                  const direction = sortDirection(key);
                  return (
                    <th key={key} scope="col" className={cn(exportHeadingClass, className)} aria-sort={direction}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-1 text-left hover:underline"
                        data-sort={key}
                        onClick={() => sortBy(key)}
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
            <tbody id="preset-export-rows">
              {rows.length === 0 && (
                <tr className={cn(exportCellsClass, 'last:*:border-b-0')}>
                  <td colSpan={sortableColumns.length + 1}>No saved presets to export.</td>
                </tr>
              )}
              {rows.map((preset, index) => {
                const key = rowKey(preset);
                const id = `preset-export-option-${index}`;
                const modeId = `${id}-mode`;
                return (
                  <tr
                    key={key}
                    className={cn(
                      exportCellsClass,
                      'relative last:*:border-b-0 hover:bg-on/12 has-checked:bg-on/18 has-checked:hover:bg-on/26',
                    )}
                  >
                    <td>
                      <input
                        id={id}
                        type="checkbox"
                        className={cn(exportCheckClass, 'block')}
                        aria-describedby={modeId}
                        checked={selected.has(key)}
                        onChange={({ currentTarget: { checked } }) =>
                          changeSelection(checked ? [...selectedKeys, key] : selectedKeys.filter((id) => id !== key))
                        }
                      />
                    </td>
                    <td>
                      <label htmlFor={id} className="wrap-anywhere after:absolute after:inset-0 after:cursor-pointer">
                        <PresetNameLabel {...preset} />
                      </label>
                    </td>
                    <td id={modeId}>{controlsLabel[preset.mode]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <p id="preset-export-error" role="alert" hidden={!errorMessage}>
          {errorMessage}
        </p>
        <div className="flex flex-wrap justify-end gap-1.25">
          <Button id="preset-export-cancel" className="min-h-7.5 px-2" onClick={leave}>
            Cancel
          </Button>
          <Button type="submit" id="preset-export-submit" className="min-h-7.5 px-2" primary disabled={!count}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </PopupWindow>
  );
}
