import { useId, useLayoutEffect, useMemo, useRef, useState, type JSX } from 'react';
import { presetFileError, readPresetFile, type PresetFileError } from '@/features/presets/preset-json';
import { numberDuplicateNames } from '@/features/presets/preset-names';
import type { PresetFileEntry, PresetName } from '@/features/presets/preset-types';
import { cn } from '@/lib/class-names';
import { warn } from '@/lib/log';
import { Button } from '@/components/Button';
import { NoticeMessage } from '@/components/StatusLight';
import { PresetManagerDialog } from './PresetManagerDialog';
import { PresetTable } from './PresetTable';
import { PresetTableLabel } from './PresetTableLabel';

const fileErrorMessage: Record<PresetFileError, (file: string) => string> = {
  [presetFileError.read]: (file) => `Could not read “${file}”. Try again.`,
  [presetFileError.size]: (file) => `“${file}” is too large.`,
  [presetFileError.format]: (file) => `“${file}” is not a Nightcorify preset file.`,
  [presetFileError.empty]: (file) => `“${file}” has no presets.`,
  [presetFileError.preset]: (file) => `“${file}” has a preset that is not valid.`,
};

function importButtonLabel(pending: boolean, reading: boolean, count: number) {
  if (pending) return 'Importing…';
  if (reading) return 'Reading file…';
  if (count === 0) return 'Import';
  const noun = count === 1 ? 'preset' : 'presets';
  return `Import ${count} ${noun}`;
}

const nameKey = ({ mode, name }: Pick<PresetFileEntry, 'mode' | 'name'>) => `${mode}:${name}`;

type ImportRow = PresetFileEntry & PresetName & { key: string };
type ExistingPreset = PresetName & Pick<PresetFileEntry, 'mode'>;

type ImportPresetsDialogProps = Readonly<{
  open: boolean;
  existing: readonly ExistingPreset[];
  add: (presets: readonly PresetFileEntry[]) => Promise<string[]>;
  close: () => void;
  imported: (keys: string[]) => void;
}>;

export function ImportPresetsDialog({ open, existing, add, close, imported }: ImportPresetsDialogProps): JSX.Element {
  const [pending, setPending] = useState(false);

  async function submit(presets: readonly PresetFileEntry[]) {
    setPending(true);
    try {
      imported(await add(presets));
    } finally {
      setPending(false);
    }
  }

  return (
    <PresetManagerDialog
      open={open}
      title="Import presets"
      busy={pending}
      className="h-88 max-h-[calc(100dvh-2rem)] w-110 grid-rows-[auto_minmax(0,1fr)] overflow-hidden open:grid"
      onClose={close}
    >
      <ImportForm existing={existing} pending={pending} cancel={close} submit={submit} />
    </PresetManagerDialog>
  );
}

type ImportFormProps = Readonly<{
  existing: readonly ExistingPreset[];
  pending: boolean;
  cancel: () => void;
  submit: (presets: readonly PresetFileEntry[]) => Promise<void>;
}>;

function ImportForm({ existing, pending, cancel, submit }: ImportFormProps) {
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  const reads = useRef(0);
  const errorId = useId();
  const [file, setFile] = useState<{ name: string; rows: ImportRow[] } | undefined>();
  const [error, setError] = useState<string>();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [failed, setFailed] = useState(false);

  const existingNames = useMemo(() => new Set(existing.map(nameKey)), [existing]);
  const selection = file?.rows.filter(({ key }) => selected.has(key)) ?? [];
  const count = selection.length;
  const submitLabel = importButtonLabel(pending, reading, count);

  useLayoutEffect(() => {
    if (!reading && (file || error)) chooser.current?.focus();
  }, [file, error, reading]);

  async function read(chosen: File) {
    const attempt = ++reads.current;
    setReading(true);
    setError(undefined);
    setFailed(false);
    const result = await readPresetFile(chosen);
    if (attempt !== reads.current) return;
    setReading(false);
    if (result.error) {
      setFile(undefined);
      setError(fileErrorMessage[result.error](chosen.name));
      return;
    }
    const rows = numberDuplicateNames(
      result.presets.map((preset, index) => ({ ...preset, key: String(index) })),
      nameKey,
    );
    setFile({ name: chosen.name, rows });
    setSelected(new Set(rows.map(({ key }) => key)));
  }

  function importSelection() {
    setFailed(false);
    submit(selection).catch((importError: unknown) => {
      warn('Could not import presets.', importError);
      setFailed(true);
    });
  }

  return (
    <fieldset
      className="flex min-w-0 flex-col overflow-y-auto p-3"
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = pending ? 'none' : 'copy';
        setDragging(!pending);
      }}
      onDragLeave={({ currentTarget, relatedTarget }) => {
        if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget))) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const dropped = event.dataTransfer.files[0];
        if (dropped && !pending) void read(dropped);
      }}
    >
      <legend className="sr-only">Preset file</legend>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={({ currentTarget }) => {
          const chosen = currentTarget.files?.[0];
          currentTarget.value = '';
          if (chosen && !pending) void read(chosen);
        }}
      />
      {file ? (
        <>
          <div className="border-shade bg-button flex h-8 items-center justify-between gap-2 rounded-xs border pr-0.75 pl-2">
            <b className="min-w-0 truncate" title={file.name}>
              {file.name}
            </b>
            <Button
              ref={chooser}
              className="flex-none"
              icon="chooseFile"
              disabled={pending}
              onClick={() => input.current?.click()}
            >
              Change file&hellip;
            </Button>
          </div>
          <p className="mt-3">Your saved presets do not change. A preset with a name that exists is added as a copy.</p>
          <PresetTable
            className="mt-3 min-h-16 flex-1"
            label="Presets in file"
            rows={file.rows}
            selected={selected}
            select={setSelected}
            disabled={pending || reading}
            renderName={(row) => (
              <>
                <span>{row.name}</span>
                {row.duplicateNumber !== undefined && <PresetTableLabel>#{row.duplicateNumber}</PresetTableLabel>}
                {existingNames.has(nameKey(row)) && (
                  <PresetTableLabel title="You already have a preset with this name">Exists</PresetTableLabel>
                )}
              </>
            )}
          />
        </>
      ) : (
        <>
          <p>Choose a Nightcorify preset file (.json).</p>
          <div
            className={cn(
              'border-shade bg-button mt-3 grid min-h-28 flex-1 place-content-center justify-items-center gap-2 rounded-xs border-2 border-dashed p-3 text-center',
              error && 'border-notice',
              dragging && 'border-on bg-on/24',
            )}
          >
            <span>Drop a file here</span>
            <span className="text-shade">or</span>
            <Button
              ref={chooser}
              size="large"
              icon="chooseFile"
              aria-describedby={error ? errorId : undefined}
              onClick={() => input.current?.click()}
            >
              Choose file&hellip;
            </Button>
          </div>
        </>
      )}
      <div role="alert">
        {error ? (
          <NoticeMessage id={errorId} className="mt-3 wrap-anywhere">
            {error}
          </NoticeMessage>
        ) : null}
        {failed ? <NoticeMessage className="mt-3">Could not import presets. Try again.</NoticeMessage> : null}
      </div>
      <div className="mt-3 flex shrink-0 justify-end gap-2">
        <Button size="large" disabled={pending} onClick={cancel}>
          Cancel
        </Button>
        <Button size="large" primary disabled={!count || pending || reading} onClick={importSelection}>
          {submitLabel}
        </Button>
      </div>
    </fieldset>
  );
}
