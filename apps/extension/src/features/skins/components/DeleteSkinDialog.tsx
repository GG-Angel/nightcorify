import type { JSX } from 'react';
import { ConfirmDialog } from '@nightcorify/ui/components/ConfirmDialog';
import { cassetteSkin } from '@nightcorify/formats/skins/built-in-skins';
import { deleteSkin } from '../skin-library';

type DeleteSkinDialogProps = Readonly<{
  open: boolean;
  id: string;
  name: string;
  active: boolean;
  close: () => void;
  deleted: () => void;
}>;

export function DeleteSkinDialog({ open, id, name, active, close, deleted }: DeleteSkinDialogProps): JSX.Element {
  return (
    <ConfirmDialog
      open={open}
      title="Delete skin"
      action="Delete skin"
      pendingAction="Deleting…"
      failure={`Couldn’t delete “${name}”. Try again.`}
      confirm={async () => {
        await deleteSkin(id);
        deleted();
      }}
      close={close}
    >
      <p>Delete “{name}”? You can’t undo this.</p>
      {active ? <p className="mt-2">{cassetteSkin.name} becomes your active skin.</p> : null}
    </ConfirmDialog>
  );
}
