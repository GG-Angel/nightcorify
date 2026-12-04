import { useLayoutEffect, useRef, useState, type SubmitEvent } from 'react';
import { warn } from '@/lib/log';
import type { ExportPreset } from './types';

const controlsLabel = { full: 'Full', limited: 'Limited' };
const empty: ExportPreset[] = [];
const rowKey = ({ mode, name }: ExportPreset) => `${mode}:${name}`;

function downloadPresets(presets: ExportPreset[]) {
  const file = {
    version: 1,
    presets: Object.fromEntries(
      presets.filter((preset) => preset.mode === 'full').map(({ name, settings }) => [name, settings]),
    ),
    limitedPresets: Object.fromEntries(
      presets.filter((preset) => preset.mode === 'limited').map(({ name, settings }) => [name, settings]),
    ),
  };
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nightcorify-presets.json';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function PresetExport({ presets, close }: { presets?: ExportPreset[]; close: () => void }) {
  const all = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLElement>(null);
  const [sort, setSort] = useState<{ by: 'name' | 'controls'; descending: boolean }>({ by: 'name', descending: false });
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState(false);
  const open = presets !== undefined;
  const rows = [...(presets ?? empty)].sort((a, b) => {
    const direction = sort.descending ? -1 : 1;
    const byName = a.name.localeCompare(b.name);
    if (sort.by === 'name') return direction * byName;
    return direction * a.mode.localeCompare(b.mode) || byName;
  });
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

  function sortBy(by: typeof sort.by) {
    setSort((current) => ({ by, descending: current.by === by && !current.descending }));
  }
  function sortDirection(by: typeof sort.by) {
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
    <main id="preset-export" className="raised p-0.75" aria-labelledby="preset-export-title" hidden={!open}>
      <header className="bg-bar px-1.75 py-1 font-pixel text-xs/normal font-bold text-bar-text">
        <h1 ref={title} id="preset-export-title" tabIndex={-1}>
          Export presets
        </h1>
      </header>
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
                <th scope="col" aria-sort={sortDirection('name')}>
                  <button type="button" className="preset-export-sort" data-sort="name" onClick={() => sortBy('name')}>
                    Preset name <span aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="w-22" aria-sort={sortDirection('controls')}>
                  <button
                    type="button"
                    className="preset-export-sort"
                    data-sort="controls"
                    onClick={() => sortBy('controls')}
                  >
                    Controls <span aria-hidden="true" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody id="preset-export-rows">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={3}>No saved presets to export.</td>
                </tr>
              )}
              {rows.map((preset, index) => {
                const key = rowKey(preset);
                const id = `preset-export-option-${index}`;
                return (
                  <tr key={key}>
                    <td>
                      <input
                        id={id}
                        type="checkbox"
                        className="preset-export-check"
                        aria-describedby={`${id}-mode`}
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
                      <label htmlFor={id}>{preset.name}</label>
                    </td>
                    <td id={`${id}-mode`}>{controlsLabel[preset.mode]}</td>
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
          <button type="button" id="preset-export-cancel" className="key min-h-7.5 px-2" onClick={leave}>
            Cancel
          </button>
          <button
            type="submit"
            id="preset-export-submit"
            className="key min-h-7.5 px-2 font-semibold"
            disabled={!count}
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </main>
  );
}
