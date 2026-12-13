import { useId, useState, type JSX } from 'react';
import { warn } from '@/lib/log';
import { Button } from '@/components/Button';
import { NoticeMessage } from '@/components/StatusLight';
import { PresetManagerDialog } from './PresetManagerDialog';

type ResetPresetsDialogProps = Readonly<{
  open: boolean;
  reset: () => Promise<void>;
  close: () => void;
}>;

export function ResetPresetsDialog({ open, reset, close }: ResetPresetsDialogProps): JSX.Element {
  const textId = useId();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setPending(true);
    setFailed(false);
    try {
      await reset();
      close();
    } catch (error) {
      warn('Could not reset presets.', error);
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <PresetManagerDialog
      open={open}
      title="Reset presets"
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
        <p id={textId}>Delete every saved preset? You cannot undo this.</p>
        <div role="alert">
          {failed ? <NoticeMessage className="mt-3">Could not reset presets. Try again.</NoticeMessage> : null}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="large" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button size="large" primary disabled={pending} onClick={() => void confirm()}>
            {pending ? 'Resetting…' : 'Reset presets'}
          </Button>
        </div>
      </div>
    </PresetManagerDialog>
  );
}
