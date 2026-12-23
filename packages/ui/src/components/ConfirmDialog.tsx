import { useId, useState, type JSX, type ReactNode } from 'react';
import { warn } from '../lib/log';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { NoticeMessage } from './NoticeMessage';

type ConfirmDialogProps = Readonly<{
  open: boolean;
  title: string;
  children: ReactNode;
  action: string;
  pendingAction: string;
  failure: string;
  disabled?: boolean | undefined;
  confirm: () => Promise<void>;
  close: () => void;
}>;

export function ConfirmDialog({
  open,
  title,
  children,
  action,
  pendingAction,
  failure,
  disabled,
  confirm,
  close,
}: ConfirmDialogProps): JSX.Element {
  const textId = useId();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const actionLabel = pending ? pendingAction : action;

  async function run() {
    setPending(true);
    setFailed(false);
    try {
      await confirm();
    } catch (error) {
      warn(failure, error);
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      title={title}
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
        <div id={textId}>{children}</div>
        <div role="alert">{failed ? <NoticeMessage className="mt-3">{failure}</NoticeMessage> : null}</div>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="large" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button size="large" primary disabled={pending || disabled} onClick={() => void run()}>
            {actionLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
