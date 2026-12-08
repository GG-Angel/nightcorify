import { useEffect, useId, useState } from 'react';
import { downloadPresets } from '@/features/presets/preset-json';
import { usePresetManager } from '@/features/presets/hooks/use-preset-manager';
import { warn } from '@/lib/log';
import { Button } from '@/components/Button';
import { DeletePresetsDialog } from './DeletePresetsDialog';
import { ImportPresetsDialog } from './ImportPresetsDialog';
import { PresetTable } from './PresetTable';
import { RenamePresetField } from './RenamePresetField';

const successNoticeMs = 5000;
const dialogKind = { import: 'import', delete: 'delete' } as const;
type DialogKind = (typeof dialogKind)[keyof typeof dialogKind];
type SuccessNotice = {
  action: 'Imported' | 'Exported' | 'Deleted';
  count: number;
  highlighted?: ReadonlySet<string>;
};
const toolbarButtonClass = 'min-h-7.5 px-2';

function presetTableEmptyMessage(loaded: boolean | undefined) {
  if (loaded === undefined) return 'Loading presets…';
  if (loaded) return 'No saved presets. Use “Save as…” in the popup, or import a file.';
  return 'Saved presets are unavailable.';
}

export function PresetManager() {
  const { loaded, presets, rename, remove, add } = usePresetManager();
  const headingId = useId();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [editingKey, setEditingKey] = useState<string>();
  const [dialog, setDialog] = useState<DialogKind>();
  const [notice, setNotice] = useState<SuccessNotice>();
  const [exportError, setExportError] = useState<string>();
  const [renameError, setRenameError] = useState<string>();

  const ready = loaded === true;
  const selection = presets.filter(({ key }) => selected.has(key));
  const count = selection.length;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), successNoticeMs);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function closeDialog(kind: DialogKind) {
    setDialog((current) => (current === kind ? undefined : current));
  }

  function setPresetEditing(key: string, editing: boolean) {
    setEditingKey((current) => {
      if (editing) return key;
      return current === key ? undefined : current;
    });
  }

  function exportSelection() {
    setExportError(undefined);
    try {
      if (downloadPresets(selection)) {
        setNotice({ action: 'Exported', count });
        return;
      }
      setExportError('The export file is too large. Select fewer presets.');
    } catch (error) {
      warn('Could not export presets.', error);
      setExportError('Could not export presets. Try again.');
    }
    setNotice((current) => (current?.action === 'Exported' ? undefined : current));
  }

  return (
    <section aria-labelledby={headingId} className="flex grow flex-col">
      <h2 id={headingId} className="leading-normal tracking-heading uppercase">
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
        highlighted={notice?.highlighted}
        disabled={!ready}
        empty={presetTableEmptyMessage(loaded)}
        renderName={(preset) => (
          <RenamePresetField
            preset={preset}
            editing={editingKey === preset.key}
            disabled={!ready}
            edit={(editing) => setPresetEditing(preset.key, editing)}
            rename={(name) => {
              setRenameError(undefined);
              return rename(preset, name);
            }}
            reportFailure={() => setRenameError(preset.name)}
          />
        )}
      />
      <output>
        {notice && (
          <span className="mt-2.5 flex items-center gap-1.75 border border-shade border-r-white border-b-white px-2 py-1">
            <span className="size-3 flex-none border border-line bg-live" aria-hidden="true" />
            {notice.action} {notice.count} {notice.count === 1 ? 'preset' : 'presets'}.
          </span>
        )}
      </output>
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
          setNotice({ action: 'Imported', count: keys.length, highlighted: new Set(keys) });
        }}
      />
      <DeletePresetsDialog
        open={dialog === dialogKind.delete}
        presets={selection}
        remove={remove}
        close={() => closeDialog(dialogKind.delete)}
        removed={(count) => {
          closeDialog(dialogKind.delete);
          setSelected(new Set());
          if (count) setNotice({ action: 'Deleted', count });
        }}
      />
    </section>
  );
}
