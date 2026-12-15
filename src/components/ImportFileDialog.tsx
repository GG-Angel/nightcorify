import { useId, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { cn } from '@/lib/class-names';
import { warn } from '@/lib/log';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { NoticeMessage } from './StatusLight';

export type ImportFileRows<Row> = { rows: Row[]; error?: never } | { error: string };

export interface ImportFileTableProps<Row> {
  rows: readonly Row[];
  selected: ReadonlySet<string>;
  select: (keys: ReadonlySet<string>) => void;
  disabled: boolean;
  className: string;
}

interface ImportFileFormProps<Row> {
  noun: string;
  nouns: string;
  note: string;
  read: (file: File) => Promise<ImportFileRows<Row>>;
  renderTable: (props: ImportFileTableProps<Row>) => ReactNode;
  selectionProblem?: ((count: number) => string | undefined) | undefined;
}

type ImportFileDialogProps<Row, Result> = Readonly<
  ImportFileFormProps<Row> & {
    open: boolean;
    add: (rows: readonly Row[]) => Promise<Result>;
    close: () => void;
    imported: (result: Result) => void;
  }
>;

function importButtonLabel(pending: boolean, reading: boolean, count: number, noun: string) {
  if (pending) return 'Importing…';
  if (reading) return 'Reading file…';
  if (count === 0) return 'Import';
  return `Import ${count} ${noun}`;
}

export function ImportFileDialog<Row extends { key: string }, Result>({
  open,
  add,
  close,
  imported,
  ...form
}: ImportFileDialogProps<Row, Result>): JSX.Element {
  const [pending, setPending] = useState(false);

  async function submit(rows: readonly Row[]) {
    setPending(true);
    try {
      imported(await add(rows));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      title={`Import ${form.nouns}`}
      busy={pending}
      className="h-88 max-h-[calc(100dvh-2rem)] w-110 grid-rows-[auto_minmax(0,1fr)] overflow-hidden open:grid"
      onClose={close}
    >
      <ImportForm form={form} pending={pending} cancel={close} submit={submit} />
    </Dialog>
  );
}

type ImportFormProps<Row> = Readonly<{
  form: ImportFileFormProps<Row>;
  pending: boolean;
  cancel: () => void;
  submit: (rows: readonly Row[]) => Promise<void>;
}>;

function ImportForm<Row extends { key: string }>({ form, pending, cancel, submit }: ImportFormProps<Row>) {
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  const reads = useRef(0);
  const errorId = useId();
  const [file, setFile] = useState<{ name: string; rows: Row[] } | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [failed, setFailed] = useState(false);

  const selection = file?.rows.filter(({ key }) => selected.has(key)) ?? [];
  const count = selection.length;
  const problem = form.selectionProblem?.(count);

  useLayoutEffect(() => {
    if (!reading && (file || error)) chooser.current?.focus();
  }, [file, error, reading]);

  async function read(chosen: File) {
    const attempt = ++reads.current;
    setReading(true);
    setError(undefined);
    setFailed(false);
    const result = await form.read(chosen);
    if (attempt !== reads.current) return;
    setReading(false);
    if (result.error !== undefined) {
      setFile(undefined);
      setError(result.error);
      return;
    }
    setFile({ name: chosen.name, rows: result.rows });
    setSelected(new Set(result.rows.map(({ key }) => key)));
  }

  function importSelection() {
    setFailed(false);
    submit(selection).catch((importError: unknown) => {
      warn(`Could not import ${form.nouns}.`, importError);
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
      <legend className="sr-only">File to import</legend>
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
          <p className="mt-3">{form.note}</p>
          {form.renderTable({
            rows: file.rows,
            selected,
            select: setSelected,
            disabled: pending || reading,
            className: 'mt-3 min-h-16 flex-1',
          })}
        </>
      ) : (
        <>
          <p>Choose a Nightcorify {form.noun} file (.json).</p>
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
        {problem ? <NoticeMessage className="mt-3">{problem}</NoticeMessage> : null}
        {failed ? <NoticeMessage className="mt-3">Couldn’t import {form.nouns}. Try again.</NoticeMessage> : null}
      </div>
      <div className="mt-3 flex shrink-0 justify-end gap-2">
        <Button size="large" disabled={pending} onClick={cancel}>
          Cancel
        </Button>
        <Button
          size="large"
          primary
          disabled={count === 0 || problem !== undefined || pending || reading}
          onClick={importSelection}
        >
          {importButtonLabel(pending, reading, count, count === 1 ? form.noun : form.nouns)}
        </Button>
      </div>
    </fieldset>
  );
}
