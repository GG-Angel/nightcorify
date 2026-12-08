import { useEffect, useId, useState } from 'react';
import { downloadPresets } from '@/features/presets/preset-json';
import { usePresetManager } from '@/features/presets/hooks/use-preset-manager';
import { warn } from '@/lib/log';
import { Button } from '@/components/Button';
import { DeletePresetsDialog } from './DeletePresetsDialog';
import { ImportPresetsDialog } from './ImportPresetsDialog';
import { PresetTable } from './PresetTable';
import { RenamePresetField } from './RenamePresetField';

const importNoticeMs = 5000;
const dialogKind = { import: 'import', delete: 'delete' } as const;
type DialogKind = (typeof dialogKind)[keyof typeof dialogKind];
const toolbarButtonClass = 'min-h-7.5 px-2';

export function PresetManager() {
  const { loaded, presets, rename, remove, add } = usePresetManager();
  const headingId = useId();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [editingKey, setEditingKey] = useState<string>();
  const [dialog, setDialog] = useState<DialogKind>();
  const [imported, setImported] = useState<ReadonlySet<string>>();
  const [exportError, setExportError] = useState<string>();
  const [renameError, setRenameError] = useState<string>();

  const ready = loaded === true;
  const selection = presets.filter(({ key }) => selected.has(key));
  const count = selection.length;

  useEffect(() => {
    if (!imported) return;
    const timer = window.setTimeout(() => setImported(undefined), importNoticeMs);
    return () => window.clearTimeout(timer);
  }, [imported]);

  function closeDialog(kind: DialogKind) {
    setDialog((current) => (current === kind ? undefined : current));
  }

  function exportSelection() {
    try {
      setExportError(downloadPresets(selection) ? undefined : 'The export file is too large. Select fewer presets.');
    } catch (error) {
      warn('Could not export presets.', error);
      setExportError('Could not export presets. Try again.');
    }
  }

  return (
    <section aria-labelledby={headingId} className="flex grow flex-col">
      <h2 id={headingId} className="font-pixel text-xs/normal font-bold">
        Your Presets
      </h2>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.25">
        <Button className={toolbarButtonClass} disabled={!ready} onClick={() => setDialog(dialogKind.import)}>
          Import&hellip;
        </Button>
        <div className="ml-auto flex items-center gap-1.25">
          {count > 0 && <span className="mr-1">{count} selected</span>}
          <Button className={toolbarButtonClass} disabled={!ready || !count} onClick={exportSelection}>
            Export
          </Button>
          <Button
            className={toolbarButtonClass}
            disabled={!ready || !count}
            onClick={() => setDialog(dialogKind.delete)}
          >
            Delete
          </Button>
        </div>
      </div>
      <PresetTable
        className="mt-2.5 max-h-120 min-h-36 grow"
        label="Saved presets"
        rows={presets}
        selected={selected}
        select={setSelected}
        highlighted={imported}
        disabled={!ready}
        empty={
          loaded === undefined
            ? 'Loading presets…'
            : ready
              ? 'No saved presets. Use “Save as…” in the popup, or import a file.'
              : 'Saved presets are unavailable.'
        }
        renderName={(preset) => (
          <RenamePresetField
            preset={preset}
            editing={editingKey === preset.key}
            disabled={!ready}
            edit={(editing) =>
              setEditingKey((current) => (editing ? preset.key : current === preset.key ? undefined : current))
            }
            rename={(name) => {
              setRenameError(undefined);
              return rename(preset, name);
            }}
            reportFailure={() => setRenameError(preset.name)}
          />
        )}
      />
      <div role="status">
        {imported && (
          <p className="mt-2.5 flex items-center gap-1.75 border border-shade border-r-white border-b-white px-2 py-1">
            <span className="size-3 flex-none border border-line bg-live" aria-hidden="true" />
            Imported {imported.size} {imported.size === 1 ? 'preset' : 'presets'}.
          </p>
        )}
      </div>
      <div role="alert">
        {loaded === false && <p className="mt-2.5">Could not load presets.</p>}
        {exportError && <p className="mt-2.5">{exportError}</p>}
        {renameError && <p className="mt-2.5">Could not rename “{renameError}”. Try again.</p>}
      </div>
      <ImportPresetsDialog
        open={dialog === dialogKind.import}
        existing={presets}
        add={add}
        close={() => closeDialog(dialogKind.import)}
        imported={(keys) => {
          closeDialog(dialogKind.import);
          setImported(new Set(keys));
        }}
      />
      <DeletePresetsDialog
        open={dialog === dialogKind.delete}
        presets={selection}
        remove={remove}
        close={() => closeDialog(dialogKind.delete)}
        removed={() => {
          closeDialog(dialogKind.delete);
          setSelected(new Set());
        }}
      />
    </section>
  );
}
