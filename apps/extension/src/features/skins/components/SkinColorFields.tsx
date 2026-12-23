import {
  type ColorRole,
  type ColorScheme,
  colorRoleGroups,
  colorRoleLabel,
} from '@nightcorify/formats/skins/skin-colors';
import type { JSX } from 'react';
import { skinGroupHeadingClass } from './skin-group-heading';

type SkinColorFieldsProps = Readonly<{
  colors: ColorScheme;
  change: (role: ColorRole, color: string) => void;
  disabled?: boolean;
}>;

export function SkinColorFields({ colors, change, disabled }: SkinColorFieldsProps): JSX.Element {
  return (
    <div className="flex flex-col gap-5">
      {colorRoleGroups.map(({ name, roles }) => (
        <fieldset key={name} className="min-w-0" disabled={disabled}>
          <legend className={skinGroupHeadingClass}>{name}</legend>
          <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] items-start gap-2">
            {roles.map((role) => (
              <label key={role} className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
                <input
                  className="border-line bg-button shadow-key [&::-moz-color-swatch]:border-line [&::-webkit-color-swatch]:border-line h-8 w-full rounded-xs border p-0.75 [&::-webkit-color-swatch-wrapper]:p-0"
                  type="color"
                  value={colors[role]}
                  onChange={({ currentTarget }) => change(role, currentTarget.value)}
                />
                {colorRoleLabel(role)}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
