import { useId, useLayoutEffect, useRef, type ComponentProps, type MouseEvent } from 'react';
import { cn } from '@/lib/class-names';
import { TitleBar } from '@/components/AppWindow';

type PresetManagerDialogProps = Readonly<
  Omit<ComponentProps<'dialog'>, 'open' | 'title' | 'onCancel' | 'onClick' | 'onPointerDown'> & {
    open: boolean;
    title: string;
    busy?: boolean;
  }
>;

function isBackdrop({ currentTarget, target, clientX, clientY }: MouseEvent<HTMLDialogElement>) {
  if (target !== currentTarget) return false;
  const { left, right, top, bottom } = currentTarget.getBoundingClientRect();
  return clientX < left || clientX >= right || clientY < top || clientY >= bottom;
}

export function PresetManagerDialog({ open, title, busy, children, className, ...props }: PresetManagerDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const titleId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element || element.open === open) return;
    if (open) element.showModal();
    else element.close();
  }, [open]);

  return (
    <dialog
      {...props}
      ref={dialog}
      aria-labelledby={titleId}
      className={cn(
        'm-auto max-w-[calc(100vw-2rem)] border border-line bg-chrome p-0.75 text-ink shadow-raised backdrop:bg-ink/40',
        className,
      )}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.button === 0 && isBackdrop(event);
      }}
      onClick={(event) => {
        const dismiss = pressedBackdrop.current && !busy && isBackdrop(event);
        pressedBackdrop.current = false;
        if (dismiss) event.currentTarget.close();
      }}
    >
      <TitleBar>
        <h2 id={titleId}>{title}</h2>
      </TitleBar>
      {open && children}
    </dialog>
  );
}
