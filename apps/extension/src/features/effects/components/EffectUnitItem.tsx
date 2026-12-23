import type { EffectUnit } from '@nightcorify/formats/domain/mix-settings';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { cn } from '@nightcorify/ui/lib/class-names';
import type { JSX, PointerEvent, ReactNode } from 'react';
import { summarizeUnit } from '../format-effect-summary';

export const unitElementId = (id: string) => `${id}-unit`;
export const removeButtonId = (id: string) => `${id}-remove`;
export const unitHeaderId = (id: string) => `${id}-header`;

type EffectUnitItemProps = Readonly<{
  unit: EffectUnit;
  title: string;
  startPress: (event: PointerEvent) => void;
  moveBy: (step: number) => void;
  toggle: (on: boolean) => void;
  remove: () => void;
  changeOpen: (open: boolean) => void;
  children: ReactNode;
}>;

export function EffectUnitItem({
  unit,
  title,
  startPress,
  moveBy,
  toggle,
  remove,
  changeOpen,
  children,
}: EffectUnitItemProps): JSX.Element {
  const { id, on } = unit;

  return (
    <div className="border-line bg-panel text-text relative mt-1 border" id={unitElementId(id)}>
      <button
        id={`${id}-move`}
        className="text-shade absolute top-0 left-0 grid h-7 w-5.5 cursor-grab touch-none place-items-center select-none"
        type="button"
        aria-label={`Move ${title}`}
        aria-keyshortcuts="ArrowUp ArrowDown"
        title="Drag, or press ↑ ↓, to reorder"
        onPointerDown={startPress}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
            return;
          }

          event.preventDefault();
          moveBy(event.key === 'ArrowUp' ? -1 : 1);
        }}
      >
        <PixelIcon name="dragHandle" />
      </button>
      <input
        id={`${id}-on`}
        className="peer accent-on absolute top-1.75 left-5.5 size-3.5"
        type="checkbox"
        aria-label={`${title} on`}
        checked={on}
        onChange={({ currentTarget: { checked } }) => toggle(checked)}
      />
      <button
        id={removeButtonId(id)}
        className="text-shade enabled:hover:text-text absolute top-0 right-0 grid h-7 w-6 place-items-center"
        type="button"
        aria-label={`Remove ${title}`}
        title="Remove"
        onClick={remove}
      >
        <PixelIcon name="close" />
      </button>
      <details
        className="text-title peer-not-checked:text-shade"
        onToggle={({ currentTarget }) => changeOpen(currentTarget.open)}
      >
        <summary
          id={unitHeaderId(id)}
          className="details-marker:hidden mr-6 flex h-7 cursor-pointer list-none items-center gap-2 pr-1 pl-11 select-none focus-visible:-outline-offset-3"
          onPointerDown={startPress}
        >
          {title}{' '}
          <span id={`${id}-summary`} className={cn('ml-auto', on && 'text-text')}>
            {on ? summarizeUnit(unit) : 'off'}
          </span>
          <PixelIcon name="expand" className="in-open:hidden" />
          <PixelIcon name="collapse" className="hidden in-open:block" />
        </summary>
        {children}
      </details>
    </div>
  );
}
