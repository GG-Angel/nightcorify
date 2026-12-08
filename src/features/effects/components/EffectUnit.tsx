import type { JSX, PointerEvent, ReactNode } from 'react';
import { PixelIcon } from '@/components/PixelIcon';
import { effectId, isEffectOn, type Effect, type Settings } from '@/domain/mix-settings';
import { summarizeEffect } from '../format-effect-summary';
import { cn } from '@/lib/class-names';

const panelTitle: Record<Effect, string> = {
  pitch: 'Pitch Shift',
  tape: 'Tape',
  distortion: 'Distortion',
  eq: 'EQ',
  reverb: 'Reverb',
  clipper: 'Hard Clipper',
};

export const effectUnitId = (effect: Effect) => `${effect}-unit`;

type EffectUnitProps = Readonly<{
  effect: Effect;
  settings: Settings;
  startPress: (event: PointerEvent) => void;
  moveBy: (step: number) => void;
  toggle: (enabled: boolean) => void;
  changeOpen?: ((open: boolean) => void) | undefined;
  children: ReactNode;
}>;

export function EffectUnit({
  effect,
  settings,
  startPress,
  moveBy,
  toggle,
  changeOpen,
  children,
}: EffectUnitProps): JSX.Element {
  const title = panelTitle[effect];
  const enabled = isEffectOn(effect, settings);

  return (
    <div className="border-line bg-panel text-text relative mt-1 border" id={effectUnitId(effect)}>
      <button
        id={`${effect}-move`}
        className="text-shade absolute top-0 left-0 grid h-7 w-5.5 cursor-grab touch-none place-items-center select-none"
        type="button"
        aria-label={`Move ${title}`}
        aria-keyshortcuts="ArrowUp ArrowDown"
        title="Drag, or press ↑ ↓, to reorder"
        onPointerDown={startPress}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          moveBy(event.key === 'ArrowUp' ? -1 : 1);
        }}
      >
        <PixelIcon name="dragHandle" />
      </button>
      <input
        id={`${effect}-on`}
        className="peer accent-on absolute top-1.75 left-5.5 size-3.5"
        type="checkbox"
        aria-label={`${title} on`}
        checked={enabled}
        onChange={({ currentTarget: { checked } }) => toggle(checked)}
      />
      <details
        id={effect === effectId.clipper ? 'clipper-panel' : undefined}
        className="text-title peer-not-checked:text-shade"
        name="fx"
        onToggle={changeOpen ? ({ currentTarget }) => changeOpen(currentTarget.open) : undefined}
      >
        <summary
          id={`${effect}-header`}
          title={effect === effectId.pitch ? 'Experimental Signalsmith Stretch effect' : undefined}
          className="details-marker:hidden flex h-7 cursor-pointer list-none items-center gap-2 pr-2 pl-11 select-none focus-visible:-outline-offset-3"
          onPointerDown={startPress}
        >
          {title}{' '}
          <span id={`${effect}-summary`} className={cn('ml-auto', enabled && 'text-text')}>
            {enabled ? summarizeEffect(effect, settings) : 'off'}
          </span>
          <PixelIcon name="expand" className="in-open:hidden" />
          <PixelIcon name="collapse" className="hidden in-open:block" />
        </summary>
        {children}
      </details>
    </div>
  );
}
