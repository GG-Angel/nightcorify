import type { PointerEvent, ReactNode } from 'react';
import { effectId, isEffectOn, type Effect, type Settings } from '@/domain/mix-settings';
import { summarizeEffect } from '../format-effect-summary';
import { glyph } from '@/components/glyphs';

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
  changeOpen?: (open: boolean) => void;
  children: ReactNode;
}>;

export function EffectUnit({ effect, settings, startPress, moveBy, toggle, changeOpen, children }: EffectUnitProps) {
  const title = panelTitle[effect];
  const enabled = isEffectOn(effect, settings);

  return (
    <div className="relative mt-0.75 border border-line bg-panel text-text" id={effectUnitId(effect)}>
      <button
        id={`${effect}-move`}
        className="absolute top-0.5 left-0.5 h-5.5 w-5 cursor-grab touch-none text-shade select-none"
        type="button"
        aria-label={`Move ${title}`}
        aria-keyshortcuts="ArrowUp ArrowDown"
        title={`Drag, or press ${glyph.arrowUp} ${glyph.arrowDown}, to reorder`}
        onPointerDown={startPress}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          moveBy(event.key === 'ArrowUp' ? -1 : 1);
        }}
      >
        {glyph.dragHandle}
      </button>
      <input
        id={`${effect}-on`}
        className="peer absolute top-1.5 left-6 size-3.25 accent-on"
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
          className="flex min-h-6.5 cursor-pointer list-none items-center gap-2 py-0.5 pr-2 pl-11 select-none focus-visible:-outline-offset-3 after:content-['▸'] details-marker:hidden in-open:after:content-['▾']"
          onPointerDown={startPress}
        >
          {title}{' '}
          <span id={`${effect}-summary`} className="ml-auto text-text">
            {enabled ? summarizeEffect(effect, settings) : 'off'}
          </span>
        </summary>
        {children}
      </details>
    </div>
  );
}
