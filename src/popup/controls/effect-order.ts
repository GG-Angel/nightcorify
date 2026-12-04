import autoAnimate from '@formkit/auto-animate';
import { isEffectAvailable } from '@/model/effect-availability';
import type { Effect } from '@/model/settings';
import { mixMode, type Mix } from '@/model/state';
import { effectChain, effectUnits, mixControls } from './control-elements';

const dragThresholdPx = 4;
const reorderAnimationMs = 150;
const draggingAttribute = 'data-dragging';

export function bindEffectOrder(readMix: () => Mix, commit: (mix: Mix) => void) {
  autoAnimate(effectChain, { duration: reorderAnimationMs });
  let pressedUnit: { effect: Effect; startY: number; isDragging: boolean } | undefined;
  let isClickAfterDrag = false;

  function moveEffect(effect: Effect, index: number) {
    const mix = readMix();
    if (mix.mode !== mixMode.full) return;
    const visible = mix.settings.chain.filter((other) => isEffectAvailable(other) && other !== effect);
    visible.splice(Math.max(0, index), 0, effect);
    let next = 0;
    const chain = mix.settings.chain.map((other) => (isEffectAvailable(other) ? visible[next++]! : other));
    if (chain.join() !== mix.settings.chain.join()) commit({ ...mix, settings: { ...mix.settings, chain } });
  }

  function endPress() {
    pressedUnit = undefined;
    effectChain.removeAttribute(draggingAttribute);
  }

  for (const { effect, moveHandle, header } of effectUnits) {
    moveHandle.addEventListener('keydown', (event) => {
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      const mix = readMix();
      if (step === undefined || mix.mode !== mixMode.full) return;
      event.preventDefault();
      moveEffect(effect, mix.settings.chain.filter(isEffectAvailable).indexOf(effect) + step);
    });
    for (const dragZone of [moveHandle, header]) {
      dragZone.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || mixControls.disabled) return;
        pressedUnit = { effect, startY: event.clientY, isDragging: false };
      });
    }
  }

  document.addEventListener('pointermove', (event) => {
    if (!pressedUnit) return;
    if (!event.buttons) {
      endPress();
      return;
    }
    if (!pressedUnit.isDragging && Math.abs(event.clientY - pressedUnit.startY) < dragThresholdPx) return;
    pressedUnit.isDragging = true;
    effectChain.toggleAttribute(draggingAttribute, true);
    const draggedEffect = pressedUnit.effect;
    const index = effectUnits.filter(({ effect, unit }) => {
      const { top, height } = unit.getBoundingClientRect();
      return effect !== draggedEffect && top + height / 2 < event.clientY;
    }).length;
    moveEffect(draggedEffect, index);
  });
  document.addEventListener('pointerup', () => {
    if (pressedUnit?.isDragging) {
      isClickAfterDrag = true;
      setTimeout(() => {
        isClickAfterDrag = false;
      });
    }
    endPress();
  });
  document.addEventListener('pointercancel', endPress);
  document.addEventListener(
    'click',
    (event) => {
      if (!isClickAfterDrag) return;
      isClickAfterDrag = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
}

export function renderEffectOrder(chain: Effect[]) {
  const units = chain
    .filter(isEffectAvailable)
    .map((effect) => effectUnits.find((unit) => unit.effect === effect)?.unit);
  if (units.every((unit, index) => effectChain.children[index] === unit)) return;
  const focused = document.activeElement;
  effectChain.append(...units.filter((unit) => unit !== undefined));
  if (focused instanceof HTMLElement) focused.focus();
}
