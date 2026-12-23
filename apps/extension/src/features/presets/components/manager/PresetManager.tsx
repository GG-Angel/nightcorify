import { presetFileBlob } from '@nightcorify/formats/presets/preset-json';
import { Button } from '@nightcorify/ui/components/Button';
import { NoticeMessage } from '@nightcorify/ui/components/NoticeMessage';
import { SuccessNotice, useSuccessNotice } from '@nightcorify/ui/components/SuccessNotice';
import { warn } from '@nightcorify/ui/lib/log';
import { type JSX, useId, useState } from 'react';
import { usePresetManager } from '@/features/presets/hooks/use-preset-manager';
import { downloadFile } from '@/lib/download-file';
import { DeletePresetsDialog } from './DeletePresetsDialog';
import { ImportPresetsDialog } from './ImportPresetsDialog';
import { PresetTable } from './PresetTable';
import { RenamePresetField } from './RenamePresetField';
import { ResetPresetsDialog } from './ResetPresetsDialog';

const exportFileName = 'nightcorify-presets.json';

const dialogKind = { import: 'import', delete: 'delete', reset: 'reset' } as const;
type DialogKind = (typeof dialogKind)[keyof typeof dialogKind];
interface PresetNotice {
  action: 'Imported' | 'Exported' | 'Deleted';
  count: number;
  highlighted?: ReadonlySet<string> | undefined;
}

function presetTableEmptyMessage(loaded: boolean | undefined) {
  if (loaded === undefined) {
    return 'Loading…';
  }

  if (loaded) {
    return 'No presets yet. Create one or import a file.';
  }

  return 'No presets.';
}

export function PresetManager(): JSX.Element {
  const { loaded, presets, rename, remove, add, reset } = usePresetManager();
  const headingId = useId();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [editingKey, setEditingKey] = useState<string>();
  const [dialog, setDialog] = useState<DialogKind>();
  const [notice, setNotice] = useSuccessNotice<PresetNotice>();
  const [exportError, setExportError] = useState<string>();
  const [renameError, setRenameError] = useState<string>();

  const ready = loaded === true;
  const selection = presets.filter(({ key }) => selected.has(key));
  const count = selection.length;

  function closeDialog(kind: DialogKind) {
    setDialog((current) => (current === kind ? undefined : current));
  }

  function setPresetEditing(key: string, editing: boolean) {
    setEditingKey((current) => {
      if (editing) {
        return key;
      }

      return current === key ? undefined : current;
    });
  }

  function exportSelection() {
    setExportError(undefined);
    try {
      const file = presetFileBlob(selection);
      if (file) {
        downloadFile(file, exportFileName);
        setNotice({ action: 'Exported', count });
        return;
      }

      setExportError('Too many to export. Select fewer.');
    } catch (error) {
      warn('Could not export presets.', error);
      setExportError('Couldn’t export presets. Try again.');
    }
    setNotice((current) => (current?.action === 'Exported' ? undefined : current));
  }

  return (
    <section aria-labelledby={headingId} className="flex grow flex-col">
      <h2 id={headingId} className="tracking-heading uppercase">
        Your Presets
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="large" icon="import" disabled={!ready} onClick={() => setDialog(dialogKind.import)}>
          Import…
        </Button>
        <div className="ml-auto flex items-center gap-2">
          {count > 0 && <span>{count} selected</span>}
          <Button size="large" icon="export" disabled={!ready || !count} onClick={exportSelection}>
            Export
          </Button>
          <Button size="large" icon="delete" disabled={!ready || !count} onClick={() => setDialog(dialogKind.delete)}>
            Delete
          </Button>
        </div>
      </div>
      <PresetTable
        className="mt-2 max-h-120 min-h-36 grow"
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
      <SuccessNotice>
        {notice ? `${notice.action} ${notice.count} ${notice.count === 1 ? 'preset' : 'presets'}.` : null}
      </SuccessNotice>
      <div role="alert">
        {loaded === false && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <NoticeMessage>Couldn’t load presets. Reset them to keep saving.</NoticeMessage>
            <Button size="large" icon="delete" className="ml-auto" onClick={() => setDialog(dialogKind.reset)}>
              Reset presets…
            </Button>
          </div>
        )}
        {exportError ? <NoticeMessage className="mt-2">{exportError}</NoticeMessage> : null}
        {renameError ? (
          <NoticeMessage className="mt-2">Couldn’t rename “{renameError}”. Try again.</NoticeMessage>
        ) : null}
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
        removed={(deletedCount) => {
          closeDialog(dialogKind.delete);
          setSelected(new Set());
          if (deletedCount) {
            setNotice({ action: 'Deleted', count: deletedCount });
          }
        }}
      />
      <ResetPresetsDialog
        open={dialog === dialogKind.reset}
        reset={reset}
        close={() => closeDialog(dialogKind.reset)}
      />
    </section>
  );
}
