import { useLayoutEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { mixMode, type Mode } from '@/domain/state';
import { downloadPresets } from '@/features/presets/export';
import type { ExportPreset } from '@/features/presets/types';
import { warn } from '@/lib/log';
import { Button } from '../ui/Button';
import { PopupWindow, TitleBar } from '../ui/PopupWindow';
import { PresetNameLabel } from './PresetNameLabel';

const controlsLabel: Record<Mode, string> = { [mixMode.full]: 'Full', [mixMode.limited]: 'Limited' };
const empty: ExportPreset[] = [];
const rowKey = ({ mode, id }: ExportPreset) => `${mode}:${id}`;
const exportTitleId = 'preset-export-title';
const sortColumn = { name: 'name', controls: 'controls' } as const;
type SortColumn = (typeof sortColumn)[keyof typeof sortColumn];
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
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState(false);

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
    setSelected(new Set());
    setFailed(false);
    close();
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!count) return;

    try {
      downloadPresets(rows.filter((preset) => selected.has(rowKey(preset))));
      leave();
    } catch (error) {
      warn('Could not export presets.', error);
      setFailed(true);
    }
  }

  return (
    <PopupWindow id="preset-export" aria-labelledby={exportTitleId} hidden={!open}>
      <TitleBar>
        <h1 ref={title} id={exportTitleId} tabIndex={-1}>
          Export presets
        </h1>
      </TitleBar>
      <form id="preset-export-form" className="grid gap-2.5 p-3 font-sans text-[13px]/[1.4]" onSubmit={submit}>
        <p>Choose presets to export in one JSON file.</p>
        <section ref={grid} id="preset-export-grid" className="preset-export-grid" aria-label="Preset list">
          <table className="w-full table-fixed border-separate border-spacing-0 text-left" aria-label="Saved presets">
            <thead>
              <tr>
                <th scope="col" className="w-9" aria-label="Selection">
                  <input
                    ref={all}
                    id="preset-export-all"
                    type="checkbox"
                    className="preset-export-check"
                    aria-label={bulkLabel}
                    title={bulkLabel}
                    checked={allSelected}
                    disabled={!rows.length}
                    onChange={({ currentTarget: { checked } }) => setSelected(new Set(checked ? rows.map(rowKey) : []))}
                  />
                </th>
                {sortableColumns.map(({ key, label, className }) => (
                  <th key={key} scope="col" className={className} aria-sort={sortDirection(key)}>
                    <button type="button" className="preset-export-sort" data-sort={key} onClick={() => sortBy(key)}>
                      {label} <span aria-hidden="true" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody id="preset-export-rows">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={sortableColumns.length + 1}>No saved presets to export.</td>
                </tr>
              )}
              {rows.map((preset, index) => {
                const key = rowKey(preset);
                const id = `preset-export-option-${index}`;
                const modeId = `${id}-mode`;
                return (
                  <tr key={key}>
                    <td>
                      <input
                        id={id}
                        type="checkbox"
                        className="preset-export-check"
                        aria-describedby={modeId}
                        checked={selected.has(key)}
                        onChange={({ currentTarget: { checked } }) =>
                          setSelected((previous) => {
                            const next = new Set(previous);
                            if (checked) next.add(key);
                            else next.delete(key);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td>
                      <label htmlFor={id}>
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
        <p id="preset-export-error" role="alert" hidden={!failed}>
          Could not export presets. Try again.
        </p>
        <div className="flex flex-wrap justify-end gap-1.25">
          <Button id="preset-export-cancel" className="min-h-7.5 px-2" onClick={leave}>
            Cancel
          </Button>
          <Button
            type="submit"
            id="preset-export-submit"
            className="min-h-7.5 px-2 font-semibold enabled:bg-on enabled:text-on-ink"
            disabled={!count}
          >
            {submitLabel}
          </Button>
        </div>
      </form>
    </PopupWindow>
  );
}
