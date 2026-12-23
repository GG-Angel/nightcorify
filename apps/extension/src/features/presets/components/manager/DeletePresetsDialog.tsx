import type { ManagedPreset } from '@nightcorify/formats/presets/preset-types';
import { ConfirmDialog } from '@nightcorify/ui/components/ConfirmDialog';
import type { JSX } from 'react';

type DeletePresetsDialogProps = Readonly<{
  open: boolean;
  presets: readonly ManagedPreset[];
  remove: (presets: readonly ManagedPreset[]) => Promise<boolean>;
  close: () => void;
  removed: (count: number) => void;
}>;

export function DeletePresetsDialog({ open, presets, remove, close, removed }: DeletePresetsDialogProps): JSX.Element {
  const count = presets.length;
  const noun = count === 1 ? 'preset' : 'presets';

  return (
    <ConfirmDialog
      open={open}
      title="Delete presets"
      action={`Delete ${count} ${noun}`}
      pendingAction="Deleting…"
      failure="Couldn’t delete presets. Try again."
      disabled={!count}
      confirm={async () => removed((await remove(presets)) ? count : 0)}
      close={close}
    >
      <p>
        Delete {count} {noun}? You cannot undo this.
      </p>
    </ConfirmDialog>
  );
}
