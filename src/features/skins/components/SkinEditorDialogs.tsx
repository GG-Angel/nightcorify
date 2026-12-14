import { useId, useState, type JSX } from 'react';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { NoticeMessage } from '@/components/StatusLight';
import { warn } from '@/lib/log';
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
  const textId = useId();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setPending(true);
    setFailed(false);
    try {
      await deleteSkin(id);
      deleted();
    } catch (error) {
      warn('Could not delete skin.', error);
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Delete skin"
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
        <div id={textId}>
          <p>Delete “{name}”? You can’t undo this.</p>
          {active ? <p className="mt-2">It’s your active skin, so Cassette becomes active.</p> : null}
        </div>
        <div role="alert">
          {failed ? <NoticeMessage className="mt-3">Couldn’t delete “{name}”. Try again.</NoticeMessage> : null}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="large" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button size="large" primary disabled={pending} onClick={() => void confirm()}>
            {pending ? 'Deleting…' : 'Delete skin'}
          </Button>
        </div>
      </div>
    </Dialog>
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
