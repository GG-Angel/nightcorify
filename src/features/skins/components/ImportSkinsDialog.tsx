import { useId, useLayoutEffect, useRef, useState, type JSX } from 'react';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { NoticeMessage } from '@/components/StatusLight';
import { PresetTableLabel } from '@/features/presets/components/manager/PresetTableLabel';
import { cn } from '@/lib/class-names';
import { warn } from '@/lib/log';
import { readSkinFile, skinFileError, type SkinFileEntry, type SkinFileError } from '../skin-file';
import type { Skin } from '../skin-types';

const fileErrorMessage: Record<SkinFileError, (file: string) => string> = {
  [skinFileError.read]: (file) => `Couldn’t read “${file}”. Try again.`,
  [skinFileError.size]: (file) => `“${file}” is larger than 3 MB.`,
  [skinFileError.format]: (file) => `“${file}” isn’t a skin file.`,
  [skinFileError.empty]: (file) => `“${file}” has no skins.`,
  [skinFileError.skin]: (file) => `“${file}” has a damaged skin.`,
};

function importButtonLabel(pending: boolean, reading: boolean, count: number) {
  if (pending) return 'Importing…';
  if (reading) return 'Reading file…';
  if (count === 0) return 'Import';
  const noun = count === 1 ? 'skin' : 'skins';
  return `Import ${count} ${noun}`;
}

function roomMessage(room: number) {
  if (room === 0) return 'No more skins fit. Delete skins first.';
  const fits = room === 1 ? 'skin fits' : 'skins fit';
  return `Only ${room} more ${fits}. Select ${room}, or delete skins first.`;
}

type SkinRow = SkinFileEntry & { key: string };

type ImportSkinsDialogProps = Readonly<{
  open: boolean;
  existingNames: ReadonlySet<string>;
  room: number;
  add: (skins: readonly SkinFileEntry[]) => Promise<Skin[]>;
  close: () => void;
  imported: (skins: readonly Skin[]) => void;
}>;

export function ImportSkinsDialog({
  open,
  existingNames,
  room,
  add,
  close,
  imported,
}: ImportSkinsDialogProps): JSX.Element {
  const [pending, setPending] = useState(false);

  async function submit(skins: readonly SkinFileEntry[]) {
    setPending(true);
    try {
      imported(await add(skins));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Import skins"
      busy={pending}
      className="h-88 max-h-[calc(100dvh-2rem)] w-110 grid-rows-[auto_minmax(0,1fr)] overflow-hidden open:grid"
      onClose={close}
    >
      <ImportForm existingNames={existingNames} room={room} pending={pending} cancel={close} submit={submit} />
    </Dialog>
  );
}

type ImportFormProps = Readonly<{
  existingNames: ReadonlySet<string>;
  room: number;
  pending: boolean;
  cancel: () => void;
  submit: (skins: readonly SkinFileEntry[]) => Promise<void>;
}>;

function ImportForm({ existingNames, room, pending, cancel, submit }: ImportFormProps) {
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  const reads = useRef(0);
  const errorId = useId();
  const [file, setFile] = useState<{ name: string; rows: SkinRow[] } | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [failed, setFailed] = useState(false);

  const selection = file?.rows.filter(({ key }) => selected.has(key)) ?? [];
  const count = selection.length;
  const tooMany = count > room;
  const submitLabel = importButtonLabel(pending, reading, count);

  useLayoutEffect(() => {
    if (!reading && (file || error)) chooser.current?.focus();
  }, [file, error, reading]);

  async function read(chosen: File) {
    const attempt = ++reads.current;
    setReading(true);
    setError(undefined);
    setFailed(false);
    const result = await readSkinFile(chosen);
    if (attempt !== reads.current) return;
    setReading(false);
    if (result.error) {
      setFile(undefined);
      setError(fileErrorMessage[result.error](chosen.name));
      return;
    }
    const rows = result.skins.map((skin, index) => ({ ...skin, key: String(index) }));
    setFile({ name: chosen.name, rows });
    setSelected(new Set(rows.map(({ key }) => key)));
  }

  function importSelection() {
    setFailed(false);
    submit(selection).catch((importError: unknown) => {
      warn('Could not import skins.', importError);
      setFailed(true);
    });
  }

  const chooseFile = () => input.current?.click();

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
      <legend className="sr-only">Skin file</legend>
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
            <Button ref={chooser} className="flex-none" icon="chooseFile" disabled={pending} onClick={chooseFile}>
              Change file…
            </Button>
          </div>
          <p className="mt-3">Your saved skins don’t change. A skin with a name that exists is added with a number.</p>
          <SkinChecklist
            className="mt-3 min-h-16 flex-1"
            rows={file.rows}
            existingNames={existingNames}
            selected={selected}
            select={setSelected}
            disabled={pending || reading}
          />
        </>
      ) : (
        <>
          <p>Choose a Nightcorify skin file (.json).</p>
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
              onClick={chooseFile}
            >
              Choose file…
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
        {tooMany ? <NoticeMessage className="mt-3">{roomMessage(room)}</NoticeMessage> : null}
        {failed ? <NoticeMessage className="mt-3">Couldn’t import skins. Try again.</NoticeMessage> : null}
      </div>
      <div className="mt-3 flex shrink-0 justify-end gap-2">
        <Button size="large" disabled={pending} onClick={cancel}>
          Cancel
        </Button>
        <Button size="large" primary disabled={count === 0 || tooMany || pending || reading} onClick={importSelection}>
          {submitLabel}
        </Button>
      </div>
    </fieldset>
  );
}

const cellsClass = '*:h-8 *:border-b *:border-rule *:px-2 *:py-1.5';
const headingClass = 'sticky top-0 z-3 bg-chrome';
const checkClass = 'relative z-1 block size-4 accent-on enabled:cursor-pointer';
const selectAllClass =
  'marked:grid marked:appearance-none marked:place-items-center marked:rounded-xs marked:bg-on marked:after:w-2.5 marked:after:border-t-2 marked:after:border-white';

type SkinChecklistProps = Readonly<{
  rows: readonly SkinRow[];
  existingNames: ReadonlySet<string>;
  selected: ReadonlySet<string>;
  select: (keys: ReadonlySet<string>) => void;
  disabled: boolean;
  className: string;
}>;

function SkinChecklist({ rows, existingNames, selected, select, disabled, className }: SkinChecklistProps) {
  const all = useRef<HTMLInputElement>(null);
  const id = useId();

  const count = rows.filter(({ key }) => selected.has(key)).length;
  const allSelected = count === rows.length;
  const bulkLabel = allSelected ? 'Deselect all skins' : 'Select all skins';

  useLayoutEffect(() => {
    if (all.current) all.current.indeterminate = count > 0 && !allSelected;
  }, [count, allSelected]);

  function toggle(key: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(key);
    else next.delete(key);
    select(next);
  }

  return (
    <div
      className={cn('border-shade bg-button relative scroll-pt-8 overflow-y-auto overscroll-contain border', className)}
    >
      <table className="w-full table-fixed border-separate border-spacing-0 text-left" aria-label="Skins in file">
        <thead>
          <tr className={cellsClass}>
            <th scope="col" className={cn(headingClass, 'w-8')} aria-label="Selection">
              <input
                ref={all}
                type="checkbox"
                className={cn(checkClass, selectAllClass)}
                aria-label={bulkLabel}
                title={bulkLabel}
                checked={allSelected}
                disabled={disabled}
                onChange={({ currentTarget: { checked } }) =>
                  select(new Set(checked ? rows.map(({ key }) => key) : []))
                }
              />
            </th>
            <th scope="col" className={headingClass}>
              Name
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const checkId = `${id}-${row.key}`;
            return (
              <tr
                key={row.key}
                className={cn(
                  cellsClass,
                  'hover:bg-on/12 has-checked:bg-on/24 has-checked:hover:bg-on/32 relative transition-colors last:*:border-b-0',
                )}
              >
                <td>
                  <input
                    id={checkId}
                    type="checkbox"
                    className={checkClass}
                    checked={selected.has(row.key)}
                    disabled={disabled}
                    onChange={({ currentTarget: { checked } }) => toggle(row.key, checked)}
                  />
                  <label htmlFor={checkId} className="absolute inset-0 cursor-pointer">
                    <span className="sr-only">{row.name}</span>
                  </label>
                </td>
                <td className="wrap-anywhere">
                  <span>{row.name}</span>
                  {existingNames.has(row.name) && (
                    <PresetTableLabel title="You already have a skin with this name">Exists</PresetTableLabel>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
