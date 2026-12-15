import { useId, type JSX } from 'react';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Dialog } from '@/components/Dialog';
import { NoticeMessage } from '@/components/StatusLight';
import { cassetteSkin } from '../built-in-skins';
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
      {active ? <p className="mt-2">It’s your active skin, so {cassetteSkin.name} becomes active.</p> : null}
    </ConfirmDialog>
  );
}

type UnsavedChangesDialogProps = Readonly<{
  open: boolean;
  name: string;
  canSave: boolean;
  saving: boolean;
  keepEditing: () => void;
  discard: () => void;
  save: () => void;
}>;

export function UnsavedChangesDialog({
  open,
  name,
  canSave,
  saving,
  keepEditing,
  discard,
  save,
}: UnsavedChangesDialogProps): JSX.Element {
  const textId = useId();

  return (
    <Dialog
      open={open}
      title="Unsaved changes"
      role="alertdialog"
      aria-describedby={textId}
      busy={saving}
      className="w-80"
      onClose={keepEditing}
    >
      <div className="p-3">
        <div id={textId}>
          <p>Save changes to “{name}” before leaving?</p>
          {canSave ? null : <NoticeMessage className="mt-3">Enter a name to save.</NoticeMessage>}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="large" disabled={saving} onClick={keepEditing}>
            Keep editing
          </Button>
          <Button size="large" disabled={saving} onClick={discard}>
            Discard
          </Button>
          <Button size="large" primary disabled={saving || !canSave} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
