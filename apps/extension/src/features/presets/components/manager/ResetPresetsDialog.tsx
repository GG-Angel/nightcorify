import type { JSX } from 'react';
import { ConfirmDialog } from '@nightcorify/ui/components/ConfirmDialog';

type ResetPresetsDialogProps = Readonly<{
  open: boolean;
  reset: () => Promise<void>;
  close: () => void;
}>;

export function ResetPresetsDialog({ open, reset, close }: ResetPresetsDialogProps): JSX.Element {
  return (
    <ConfirmDialog
      open={open}
      title="Reset presets"
      action="Reset presets"
      pendingAction="Resetting…"
      failure="Couldn’t reset presets. Try again."
      confirm={async () => {
        await reset();
        close();
      }}
      close={close}
    >
      <p>Delete every saved preset? You cannot undo this.</p>
    </ConfirmDialog>
  );
}
