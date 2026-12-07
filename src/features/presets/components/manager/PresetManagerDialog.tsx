import { useId, useLayoutEffect, useRef, type ComponentProps } from 'react';
import { cn } from '@/lib/class-names';
import { TitleBar } from '@/components/AppWindow';

type PresetManagerDialogProps = Readonly<
  Omit<ComponentProps<'dialog'>, 'open' | 'title' | 'onCancel'> & {
    open: boolean;
    title: string;
    busy?: boolean;
  }
>;

export function PresetManagerDialog({ open, title, busy, children, className, ...props }: PresetManagerDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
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
    >
      <TitleBar>
        <h2 id={titleId}>{title}</h2>
      </TitleBar>
      {open && children}
    </dialog>
  );
}
