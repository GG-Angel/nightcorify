import { useState, type JSX } from 'react';
import { Dialog } from './Dialog';
import { ImportForm, type ImportFileFormProps } from './ImportForm';

type ImportFileDialogProps<Row, Result> = Readonly<
  ImportFileFormProps<Row> & {
    open: boolean;
    add: (rows: readonly Row[]) => Promise<Result>;
    close: () => void;
    imported: (result: Result) => void;
  }
>;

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
