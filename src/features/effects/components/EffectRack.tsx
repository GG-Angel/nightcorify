import autoAnimate, { type AnimationController } from '@formkit/auto-animate';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type JSX } from 'react';
import { effectType, maxChainLength, newUnit, type EffectType, type Settings } from '@/domain/mix-settings';
import { mixMode, type EditMix } from '@/domain/player-state';
import { SectionHeading } from '@/components/SectionHeading';
import { unitTitles } from '../format-effect-summary';
import { AddEffectMenu, addEffectButtonId } from './AddEffectMenu';
import { EffectControls, type EditUnit } from './EffectControls';
import { EffectUnitItem, removeButtonId, unitElementId, unitHeaderId } from './EffectUnitItem';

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
  const restoreFocus = useRef<{ element: HTMLElement; order: string } | null>(null);
  // After adding or removing a unit, focus moves to this element, opening the added unit's panel first.
  const focusAfterEdit = useRef<{ focus: string; open?: string } | null>(null);
  const press = useRef<{ id: string; pointer: number; startY: number; dragging: boolean } | null>(null);
  const animator = useRef<AnimationController | null>(null);
  const [dragging, setDragging] = useState(false);
  const [openUnits, setOpenUnits] = useState<ReadonlySet<string>>(new Set());
  // EQ controls load on first open, then stay mounted to keep their state.
  const [openedEqs, setOpenedEqs] = useState<ReadonlySet<string>>(new Set());
  const titles = unitTitles(settings.chain);
  const order = settings.chain.map((unit) => unit.id).join();
  const members = settings.chain
    .map((unit) => unit.id)
    .toSorted((a, b) => a.localeCompare(b))
    .join();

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
    (id: string, target: (ids: string[]) => number) => {
      edit((current) => {
        const index = target(current.chain.map((item) => item.id));
        const unit = current.chain.find((item) => item.id === id);
        if (!unit) return current;
        const moved = current.chain.filter((item) => item !== unit);
        moved.splice(Math.max(0, index), 0, unit);
        if (current.chain.every((item, i) => item === moved[i])) return current;

        const focused = document.activeElement;
        if (focused instanceof HTMLElement && chain.current?.contains(focused)) {
          restoreFocus.current = { element: focused, order: moved.map((item) => item.id).join() };
        }
        return { ...current, chain: moved };
      });
    },
    [edit],
  );

  useLayoutEffect(() => {
    const pending = restoreFocus.current;
    restoreFocus.current = null;
    if (pending?.order !== order) return;
    const { element } = pending;
    if (element.isConnected && document.activeElement !== element) element.focus();
  }, [order]);

  // Runs after every render, so it acts on the first render of the edited chain.
  useLayoutEffect(() => {
    const pending = focusAfterEdit.current;
    const target = pending && document.getElementById(pending.focus);
    if (!target) return;
    focusAfterEdit.current = null;
    const panel = pending.open && document.querySelector(`#${unitElementId(pending.open)} details`);
    if (panel instanceof HTMLDetailsElement) panel.open = true;
    target.focus();
  });

  useEffect(() => {
    if (!chain.current) return;
    const animation = autoAnimate(chain.current, { duration: reorderAnimationMs });
    animator.current = animation;
    return () => animation.destroy?.();
  }, []);

  // Units that join or leave the chain (add, remove, a preset) appear at once; only reordering animates. The
  // animator reacts to the DOM change in a microtask after this commit, so turning it back on next frame skips it.
  const lastMembers = useRef(members);
  useLayoutEffect(() => {
    if (lastMembers.current === members) return;
    lastMembers.current = members;
    animator.current?.disable();
    requestAnimationFrame(() => animator.current?.enable());
  });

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
      const { id, startY, dragging: active } = press.current;
      if (!active && Math.abs(event.clientY - startY) < dragThresholdPx) return;
      if (!active) {
        press.current.dragging = true;
        setDragging(true);
      }

      const index = Array.from(chain.current?.children ?? []).filter((item) => {
        if (item.id === unitElementId(id)) return false;
        const { top, height } = item.getBoundingClientRect();
        return top + height / 2 < event.clientY;
      }).length;
      move(id, () => index);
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

  function add(type: EffectType) {
    edit((current) => {
      if (current.chain.length >= maxChainLength) return current;
      const unit = newUnit(type, current.chain);
      focusAfterEdit.current = { focus: unitHeaderId(unit.id), open: unit.id };
      return { ...current, chain: [...current.chain, unit] };
    });
  }

  function remove(id: string) {
    const next = settings.chain[settings.chain.findIndex((unit) => unit.id === id) + 1];
    focusAfterEdit.current = { focus: next ? removeButtonId(next.id) : addEffectButtonId };
    edit((current) => ({ ...current, chain: current.chain.filter((unit) => unit.id !== id) }));
  }

  const editUnit =
    (id: string): EditUnit =>
    (update) =>
      edit((current) => ({ ...current, chain: current.chain.map((unit) => (unit.id === id ? update(unit) : unit)) }));

  function changeOpen(id: string, type: EffectType, open: boolean) {
    setOpenUnits((current) => {
      if (open === current.has(id)) return current;
      const next = new Set(current);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
    if (open && type === effectType.eq)
      setOpenedEqs((current) => (current.has(id) ? current : new Set(current).add(id)));
  }

  return (
    <>
      <SectionHeading id="effects-heading" hidden={hidden}>
        Effects chain
      </SectionHeading>
      <div
        ref={chain}
        id="chain"
        className="overflow-y-clip [overflow-clip-margin:4px] data-dragging:**:cursor-grabbing"
        data-dragging={dragging || undefined}
        hidden={hidden}
      >
        {settings.chain.map((unit, index) => (
          <EffectUnitItem
            key={unit.id}
            unit={unit}
            title={titles[index] ?? ''}
            startPress={(event) => {
              if (event.button !== 0 || disabled || press.current) return;
              press.current = { id: unit.id, pointer: event.pointerId, startY: event.clientY, dragging: false };
            }}
            moveBy={(step) => move(unit.id, (ids) => ids.indexOf(unit.id) + step)}
            toggle={(on) => editUnit(unit.id)((current) => ({ ...current, on }))}
            remove={() => remove(unit.id)}
            changeOpen={(open) => changeOpen(unit.id, unit.type, open)}
          >
            {unit.type !== effectType.eq || openedEqs.has(unit.id) ? (
              <EffectControls
                unit={unit}
                title={titles[index] ?? ''}
                disabled={disabled || hidden}
                tabId={openUnits.has(unit.id) ? tabId : undefined}
                sampleRate={sampleRate}
                editUnit={editUnit(unit.id)}
              />
            ) : null}
          </EffectUnitItem>
        ))}
      </div>
      <AddEffectMenu hidden={hidden || settings.chain.length >= maxChainLength} add={add} />
    </>
  );
}
