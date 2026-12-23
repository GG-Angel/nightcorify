import { type EffectType, effectTypes } from '@nightcorify/formats/domain/mix-settings';
import { Button } from '@nightcorify/ui/components/Button';
import { MenuItem } from '@nightcorify/ui/components/MenuItem';
import { type JSX, useLayoutEffect, useRef } from 'react';
import { placeFloatingList } from '@/lib/place-floating-list';
import { effectTitle } from '../format-effect-summary';

export const addEffectButtonId = 'add-effect';
const effectTypesId = 'add-effect-types';

type AddEffectMenuProps = Readonly<{
  hidden: boolean;
  add: (type: EffectType) => void;
}>;

export function AddEffectMenu({ hidden, add }: AddEffectMenuProps): JSX.Element {
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLFieldSetElement>(null);

  useLayoutEffect(() => {
    if (hidden) {
      list.current?.hidePopover();
    }
  }, [hidden]);

  return (
    <div className="mt-1" hidden={hidden}>
      <Button
        ref={trigger}
        id={addEffectButtonId}
        className="w-full justify-center"
        icon="add"
        popoverTarget={effectTypesId}
      >
        Add effect
      </Button>
      <fieldset
        ref={list}
        id={effectTypesId}
        popover="auto"
        aria-label="Effects"
        className="border-line bg-button text-ink fixed inset-auto m-0 scrollbar-none overflow-y-auto overscroll-contain border"
        onBeforeToggle={(event) => {
          if (event.newState === 'open' && trigger.current) {
            placeFloatingList(event.currentTarget, trigger.current, 'above');
          }
        }}
      >
        <div className="bg-bar text-bar-text px-2 py-0.75" aria-hidden="true">
          Effects
        </div>
        {effectTypes.map((type) => (
          <MenuItem
            key={type}
            onClick={() => {
              list.current?.hidePopover();
              add(type);
            }}
          >
            {effectTitle[type]}
          </MenuItem>
        ))}
      </fieldset>
    </div>
  );
}
