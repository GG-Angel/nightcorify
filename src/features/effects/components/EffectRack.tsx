import autoAnimate from '@formkit/auto-animate';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type JSX } from 'react';
import { isEffectAvailable } from '@/domain/effect-availability';
import { effectBypass, effectId, isSettingKey, type Effect, type Settings } from '@/domain/mix-settings';
import { mixMode, type EditMix } from '@/domain/player-state';
import { SectionHeading } from '@/components/SectionHeading';
import { EffectControls } from './EffectControls';
import { EffectUnit, effectUnitId } from './EffectUnit';

const firstTurnedOnSettings: Record<keyof typeof effectBypass, Partial<Settings>> = {
  reverb: { reverb: 30 },
  tape: { tapeTone: 10.7, tapeWow: 30 },
  distortion: { distortionMix: 35 },
  pitch: { pitchShift: 3 },
};
const dragThresholdPx = 4;
const reorderAnimationMs = 150;

type EffectRackProps = Readonly<{
  settings: Settings;
  hidden: boolean;
  disabled: boolean;
  tabId?: number | undefined;
  sampleRate?: number | undefined;
  editMix: EditMix;
}>;

export function EffectRack({ settings, hidden, disabled, tabId, sampleRate, editMix }: EffectRackProps): JSX.Element {
  const chain = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<{ element: HTMLElement; order: Settings['chain'] } | null>(null);
  const beforeBypass = useRef<Partial<Record<Effect, Partial<Settings>>>>({});
  const press = useRef<{ effect: Effect; pointer: number; startY: number; dragging: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [eqOpened, setEqOpened] = useState(false);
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

        const placements = reordered.values();
        const order = current.chain.map((item) => {
          if (!isEffectAvailable(item)) return item;
          const placed = placements.next().value;
          if (placed === undefined) throw new Error('Reordered effect chain is incomplete.');
          return placed;
        });
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && chain.current?.contains(focused)) {
          restoreFocus.current = { element: focused, order };
        }
        return { ...current, chain: order };
      });
    },
    [edit],
  );

  useLayoutEffect(() => {
    const pending = restoreFocus.current;
    restoreFocus.current = null;
    if (!pending || !settings.chain.every((effect, index) => effect === pending.order[index])) return;
    const { element } = pending;
    if (element.isConnected && document.activeElement !== element) element.focus();
  }, [settings.chain]);

  useEffect(() => {
    if (!chain.current) return;
    const animation = autoAnimate(chain.current, { duration: reorderAnimationMs });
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
        if (item.id === effectUnitId(effect)) return false;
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
        const keys = Object.keys(bypass).filter(isSettingKey);
        beforeBypass.current[effect] = Object.fromEntries(keys.map((key) => [key, current[key]]));
      }
      return { ...current, ...(enabled ? (beforeBypass.current[effect] ?? firstTurnedOnSettings[effect]) : bypass) };
    });
  }

  function mountEq(open: boolean) {
    if (open) setEqOpened(true);
  }

  function openChangeHandler(effect: Effect): ((open: boolean) => void) | undefined {
    if (effect === effectId.clipper) return setClipperOpen;
    return effect === effectId.eq && !eqOpened ? mountEq : undefined;
  }

  return (
    <>
      <SectionHeading id="effects-heading" hidden={hidden}>
        Effects chain
      </SectionHeading>
      <div
        ref={chain}
        id="chain"
        className="data-dragging:**:cursor-grabbing"
        data-dragging={dragging || undefined}
        hidden={hidden}
      >
        {settings.chain.filter(isEffectAvailable).map((effect) => (
          <EffectUnit
            key={effect}
            effect={effect}
            settings={settings}
            startPress={(event) => {
              if (event.button !== 0 || disabled || press.current) return;
              press.current = { effect, pointer: event.pointerId, startY: event.clientY, dragging: false };
            }}
            moveBy={(step) => move(effect, (visible) => visible.indexOf(effect) + step)}
            toggle={(checked) => toggle(effect, checked)}
            changeOpen={openChangeHandler(effect)}
          >
            {effect !== effectId.eq || eqOpened ? (
              <EffectControls
                effect={effect}
                settings={settings}
                disabled={disabled || hidden}
                tabId={clipperOpen ? tabId : undefined}
                sampleRate={sampleRate}
                edit={edit}
              />
            ) : null}
          </EffectUnit>
        ))}
      </div>
    </>
  );
}
