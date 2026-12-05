import autoAnimate from '@formkit/auto-animate';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { isEffectAvailable } from '@/model/effect-availability';
import { eqMatches, type EqSettings } from '@/model/eq-settings';
import { effectBypass, effectId, isEffectOn, type Effect, type SettingKey, type Settings } from '@/model/settings';
import { mixMode } from '@/model/state';
import type { EditMix } from '../hooks/use-player';
import { summarizeEffect } from '../lib/format';
import { ClipScope } from './ClipScope';
import { Equalizer } from './Equalizer';
import { Slider } from './Slider';

const panelTitle: Record<Effect, string> = {
  pitch: 'Pitch Shift',
  tape: 'Tape',
  distortion: 'Distortion',
  eq: 'EQ',
  reverb: 'Reverb',
  clipper: 'Hard Clipper',
};
const firstTurnedOnSettings: Record<keyof typeof effectBypass, Partial<Settings>> = {
  reverb: { reverb: 30 },
  tape: { tapeTone: 10.7, tapeWow: 30 },
  distortion: { distortionMix: 35 },
  pitch: { pitchShift: 3 },
};
const sliderGrid =
  'grid grid-cols-[48px_minmax(0,1fr)_60px] items-center gap-x-2 border-t border-dashed border-shade px-2.5 py-0.5 text-text';
const dragThresholdPx = 4;

export function Effects({
  settings,
  hidden,
  disabled,
  tabId,
  sampleRate,
  editMix,
}: Readonly<{
  settings: Settings;
  hidden: boolean;
  disabled: boolean;
  tabId?: number;
  sampleRate?: number;
  editMix: EditMix;
}>) {
  const chain = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const beforeBypass = useRef<Partial<Record<Effect, Partial<Settings>>>>({});
  const press = useRef<{ effect: Effect; pointer: number; startY: number; dragging: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [clipperOpen, setClipperOpen] = useState(false);
  const edit = useCallback(
    (update: (settings: Settings) => Settings) => {
      editMix((mix) => {
        if (mix.mode !== mixMode.full) return mix;
        const next = update(mix.settings);
        return next === mix.settings ? mix : { ...mix, settings: next };
      });
    },
    [editMix],
  );

  const move = useCallback(
    (effect: Effect, target: (visible: Effect[]) => number) => {
      edit((current) => {
        const visible = current.chain.filter(isEffectAvailable);
        const index = target(visible);
        if (!visible.includes(effect)) return current;
        const reordered = visible.filter((item) => item !== effect);
        reordered.splice(Math.max(0, index), 0, effect);
        if (visible.every((item, i) => item === reordered[i])) return current;
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && chain.current?.contains(focused)) restoreFocus.current = focused;
        let next = 0;
        return {
          ...current,
          chain: current.chain.map((item) => (isEffectAvailable(item) ? reordered[next++]! : item)),
        };
      });
    },
    [edit],
  );

  useLayoutEffect(() => {
    const focused = restoreFocus.current;
    if (focused?.isConnected && document.activeElement !== focused) focused.focus();
    restoreFocus.current = null;
  }, [settings.chain]);

  useEffect(() => {
    if (!chain.current) return;
    const animation = autoAnimate(chain.current, { duration: 150 });
    return () => animation.destroy?.();
  }, []);

  useEffect(() => {
    let afterDrag = false;
    let timer: ReturnType<typeof setTimeout>;
    function cancel() {
      press.current = null;
      setDragging(false);
    }
    function onMove(event: PointerEvent) {
      if (press.current?.pointer !== event.pointerId) return;
      if (!event.buttons) return cancel();
      const { effect, startY, dragging: active } = press.current;
      if (!active && Math.abs(event.clientY - startY) < dragThresholdPx) return;
      if (!active) {
        press.current.dragging = true;
        setDragging(true);
      }
      const index = Array.from(chain.current?.children ?? []).filter((item) => {
        if (item.id === `${effect}-unit`) return false;
        const { top, height } = item.getBoundingClientRect();
        return top + height / 2 < event.clientY;
      }).length;
      move(effect, () => index);
    }
    function onUp(event: PointerEvent) {
      if (press.current?.pointer !== event.pointerId) return;
      if (press.current.dragging) {
        afterDrag = true;
        timer = setTimeout(() => {
          afterDrag = false;
        });
      }
      cancel();
    }
    function onClick(event: MouseEvent) {
      if (!afterDrag) return;
      afterDrag = false;
      event.preventDefault();
      event.stopPropagation();
    }
    if (disabled || hidden) {
      cancel();
      return;
    }
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('click', onClick, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', cancel);
      document.removeEventListener('click', onClick, true);
    };
  }, [disabled, hidden, move]);

  function toggle(effect: Effect, enabled: boolean) {
    edit((current) => {
      if (effect === effectId.eq) return { ...current, eq: { ...current.eq, enabled } };
      if (effect === effectId.clipper) return { ...current, clipperEnabled: enabled };
      const bypass = effectBypass[effect];
      if (!enabled) {
        const keys = Object.keys(bypass) as SettingKey[];
        beforeBypass.current[effect] = Object.fromEntries(keys.map((key) => [key, current[key]]));
      }
      return { ...current, ...(enabled ? (beforeBypass.current[effect] ?? firstTurnedOnSettings[effect]) : bypass) };
    });
  }

  function updateEq(update: (eq: EqSettings) => EqSettings) {
    edit((current) => {
      const next = update(current.eq);
      return eqMatches(next, current.eq) ? current : { ...current, eq: next };
    });
  }

  function slider(setting: SettingKey, label: string, accessibleLabel: string, stacked = false) {
    return (
      <Slider
        setting={setting}
        label={label}
        accessibleLabel={accessibleLabel}
        value={settings[setting]}
        change={(key, value) => edit((current) => ({ ...current, [key]: value }))}
        stacked={stacked}
        disabled={stacked && !settings.clipperEnabled}
      />
    );
  }
  function panel(effect: Effect): ReactNode {
    switch (effect) {
      case effectId.pitch:
        return <div className={sliderGrid}>{slider('pitchShift', 'Shift', 'Pitch shift in semitones')}</div>;
      case effectId.tape:
        return (
          <div className={sliderGrid}>
            {slider('tapeTone', 'Tone', 'Tape tone')}
            {slider('tapeWow', 'Wow', 'Tape wow')}
          </div>
        );
      case effectId.distortion:
        return (
          <div className={sliderGrid}>
            {slider('distortionPreamp', 'Preamp', 'Distortion preamp')}
            {slider('distortionDrive', 'Drive', 'Distortion drive')}
            {slider('distortionTone', 'Tone', 'Distortion tone')}
            {slider('distortionMix', 'Mix', 'Distortion mix')}
          </div>
        );
      case effectId.eq:
        return <Equalizer eq={settings.eq} sampleRate={sampleRate} disabled={disabled || hidden} update={updateEq} />;
      case effectId.reverb:
        return (
          <div className={sliderGrid}>
            {slider('reverb', 'Mix', 'Reverb mix')}
            {slider('reverbDecay', 'Decay', 'Reverb decay')}
          </div>
        );
      case effectId.clipper:
        return (
          <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 border-t border-dashed border-shade px-2.5 py-1.5 text-text">
            <ClipScope
              tabId={clipperOpen && settings.clipperEnabled ? tabId : undefined}
              ceiling={settings.clipperEnabled ? settings.clipperCeiling : undefined}
            />
            <div className="grid grid-cols-[minmax(0,1fr)_56px] items-center gap-x-2 gap-y-0.5">
              {slider('clipperDrive', 'Drive', 'Hard Clipper drive', true)}
              {slider('clipperCeiling', 'Ceiling', 'Hard Clipper ceiling', true)}
            </div>
          </div>
        );
    }
  }

  return (
    <>
      <h2 id="effects-heading" className="mt-1.5 mb-0.75 border-b border-line px-0.5 pb-0.5" hidden={hidden}>
        Effects chain
      </h2>
      <div
        ref={chain}
        id="chain"
        className="data-dragging:**:cursor-grabbing"
        data-dragging={dragging || undefined}
        hidden={hidden}
      >
        {settings.chain.filter(isEffectAvailable).map((effect) => {
          const title = panelTitle[effect];
          const enabled = isEffectOn(effect, settings);
          const isClipper = effect === effectId.clipper;
          const startPress = (event: React.PointerEvent) => {
            if (event.button !== 0 || disabled || press.current) return;
            press.current = { effect, pointer: event.pointerId, startY: event.clientY, dragging: false };
          };
          return (
            <div key={effect} className="relative mt-0.75 border border-line bg-panel text-text" id={`${effect}-unit`}>
              <button
                id={`${effect}-move`}
                className="absolute top-0.5 left-0.5 h-5.5 w-5 cursor-grab touch-none text-shade select-none"
                type="button"
                aria-label={`Move ${title}`}
                aria-keyshortcuts="ArrowUp ArrowDown"
                title="Drag, or press ↑ ↓, to reorder"
                onPointerDown={startPress}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                  event.preventDefault();
                  move(effect, (visible) => visible.indexOf(effect) + (event.key === 'ArrowUp' ? -1 : 1));
                }}
              >
                &#x283f;
              </button>
              <input
                id={`${effect}-on`}
                className="peer absolute top-1.5 left-6 size-3.25 accent-on"
                type="checkbox"
                aria-label={`${title} on`}
                checked={enabled}
                onChange={({ currentTarget: { checked } }) => toggle(effect, checked)}
              />
              <details
                id={isClipper ? 'clipper-panel' : undefined}
                className="group text-title peer-not-checked:text-shade"
                name="fx"
                onToggle={isClipper ? ({ currentTarget }) => setClipperOpen(currentTarget.open) : undefined}
              >
                <summary
                  id={`${effect}-header`}
                  title={effect === effectId.pitch ? 'Experimental Signalsmith Stretch effect' : undefined}
                  className="select-none flex min-h-6.5 cursor-pointer list-none items-center gap-2 py-0.5 pr-2 pl-11 group-open:after:content-['▾'] after:content-['▸'] focus-visible:-outline-offset-3 [&::-webkit-details-marker]:hidden"
                  onPointerDown={startPress}
                >
                  {title}{' '}
                  <span id={`${effect}-summary`} className="ml-auto text-text">
                    {enabled ? summarizeEffect(effect, settings) : 'off'}
                  </span>
                </summary>
                {panel(effect)}
              </details>
            </div>
          );
        })}
      </div>
    </>
  );
}
