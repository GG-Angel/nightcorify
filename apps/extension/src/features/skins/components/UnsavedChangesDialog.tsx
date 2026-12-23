import { Button } from '@nightcorify/ui/components/Button';
import { Dialog } from '@nightcorify/ui/components/Dialog';
import { NoticeMessage } from '@nightcorify/ui/components/NoticeMessage';
import { type JSX, useId } from 'react';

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
