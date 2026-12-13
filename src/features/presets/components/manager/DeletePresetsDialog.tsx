import { useId, useState, type JSX } from 'react';
import type { ManagedPreset } from '@/features/presets/preset-types';
import { warn } from '@/lib/log';
import { Button } from '@/components/Button';
import { NoticeMessage } from '@/components/StatusLight';
import { PresetManagerDialog } from './PresetManagerDialog';

type DeletePresetsDialogProps = Readonly<{
  open: boolean;
  presets: readonly ManagedPreset[];
  remove: (presets: readonly ManagedPreset[]) => Promise<boolean>;
  close: () => void;
  removed: (count: number) => void;
}>;

export function DeletePresetsDialog({ open, presets, remove, close, removed }: DeletePresetsDialogProps): JSX.Element {
  const textId = useId();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const count = presets.length;
  const noun = count === 1 ? 'preset' : 'presets';

  async function confirm() {
    setPending(true);
    setFailed(false);
    try {
      removed((await remove(presets)) ? count : 0);
    } catch (error) {
      warn('Could not delete presets.', error);
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <PresetManagerDialog
      open={open}
      title="Delete presets"
      role="alertdialog"
      aria-describedby={textId}
      busy={pending}
      className="w-80"
      onClose={() => {
        setFailed(false);
        close();
      }}
    >
      <div className="p-3">
        <p id={textId}>
          Delete {count} {noun}? You cannot undo this.
        </p>
        <div role="alert">
          {failed ? <NoticeMessage className="mt-3">Couldn’t delete presets. Try again.</NoticeMessage> : null}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="large" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button size="large" primary disabled={pending || !count} onClick={() => void confirm()}>
            {pending ? 'Deleting…' : `Delete ${count} ${noun}`}
          </Button>
        </div>
      </div>
    </PresetManagerDialog>
  );
}
