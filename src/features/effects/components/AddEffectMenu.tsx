import { useState, type JSX } from 'react';
import { Button } from '@/components/Button';
import { MenuItem } from '@/components/MenuItem';
import { effectTypes, type EffectType } from '@/domain/mix-settings';
import { effectTitle } from '../format-effect-summary';

export const addEffectButtonId = 'add-effect';
const effectTypesId = 'add-effect-types';

type AddEffectMenuProps = Readonly<{
  hidden: boolean;
  add: (type: EffectType) => void;
}>;

export function AddEffectMenu({ hidden, add }: AddEffectMenuProps): JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-1" hidden={hidden}>
      <Button
        id={addEffectButtonId}
        className="w-full justify-center"
        icon="add"
        aria-expanded={open}
        aria-controls={open ? effectTypesId : undefined}
        onClick={() => setOpen(!open)}
      >
        Add effect
      </Button>
      {open ? (
        <fieldset id={effectTypesId} className="border-line bg-chrome text-ink mt-1 border p-1">
          <legend className="sr-only">Effect types</legend>
          {effectTypes.map((type) => (
            <MenuItem
              key={type}
              onClick={() => {
                setOpen(false);
                add(type);
              }}
            >
              {effectTitle[type]}
            </MenuItem>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}
