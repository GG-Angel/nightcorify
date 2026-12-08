import { useId, useLayoutEffect, useRef, type ComponentProps, type PointerEvent } from 'react';
import { cn } from '@/lib/class-names';
import { TitleBar } from '@/components/AppWindow';

type PresetManagerDialogProps = Readonly<
  Omit<
    ComponentProps<'dialog'>,
    'open' | 'title' | 'onCancel' | 'onPointerDown' | 'onPointerUp' | 'onPointerCancel'
  > & {
    open: boolean;
    title: string;
    busy?: boolean;
  }
>;

function isBackdrop({ currentTarget, target, clientX, clientY }: PointerEvent<HTMLDialogElement>) {
  if (target !== currentTarget) return false;
  const { left, right, top, bottom } = currentTarget.getBoundingClientRect();
  return clientX < left || clientX >= right || clientY < top || clientY >= bottom;
}

export function PresetManagerDialog({ open, title, busy, children, className, ...props }: PresetManagerDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef<number | null>(null);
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
        'm-auto max-w-[calc(100vw-2rem)] border border-line bg-chrome p-1 text-ink shadow-raised backdrop:bg-ink/40',
        className,
      )}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onPointerDown={(event) => {
        if (event.isPrimary && event.button === 0) {
          pressedBackdrop.current = isBackdrop(event) ? event.pointerId : null;
        }
      }}
      onPointerUp={(event) => {
        if (pressedBackdrop.current !== event.pointerId || event.button !== 0) return;
        pressedBackdrop.current = null;
        if (!busy && isBackdrop(event)) event.currentTarget.close();
      }}
      onPointerCancel={(event) => {
        if (pressedBackdrop.current === event.pointerId) pressedBackdrop.current = null;
      }}
    >
      <TitleBar>
        <h2 id={titleId}>{title}</h2>
      </TitleBar>
      {open ? children : null}
    </dialog>
  );
}
