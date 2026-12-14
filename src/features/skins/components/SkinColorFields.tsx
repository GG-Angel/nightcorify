import { useId, useState, type JSX } from 'react';
import { NoticeMessage } from '@/components/StatusLight';
import { colorRoleGroups, colorRoleLabel, parseHexColor, type ColorRole, type ColorScheme } from '../skin-colors';

const hexColorHint = 'Use a hex color like #f472b6.';

type SkinColorFieldsProps = Readonly<{
  colors: ColorScheme;
  change: (role: ColorRole, color: string) => void;
  disabled?: boolean;
}>;

export function SkinColorFields({ colors, change, disabled }: SkinColorFieldsProps): JSX.Element {
  return (
    <div className="flex w-49 flex-col gap-2">
      {colorRoleGroups.map(({ name, roles }) => (
        <fieldset key={name} className="min-w-0" disabled={disabled}>
          <legend className="text-shade mb-0.5">{name}</legend>
          {roles.map((role) => (
            <ColorRoleField key={role} role={role} color={colors[role]} change={change} />
          ))}
        </fieldset>
      ))}
    </div>
  );
}

type ColorRoleFieldProps = Readonly<{
  role: ColorRole;
  color: string;
  change: (role: ColorRole, color: string) => void;
}>;

function ColorRoleField({ role, color, change }: ColorRoleFieldProps) {
  const [typed, setTyped] = useState<string | undefined>();
  const errorId = useId();
  const label = colorRoleLabel(role);
  const invalid = typed !== undefined && parseHexColor(typed) === undefined;

  function editHex(text: string) {
    setTyped(text);
    const parsed = parseHexColor(text);
    if (parsed !== undefined) change(role, parsed);
  }

  return (
    <div>
      <div className="flex h-7 items-center gap-2">
        <input
          className="border-line bg-button shadow-key [&::-moz-color-swatch]:border-line [&::-webkit-color-swatch]:border-line h-6 w-8 flex-none rounded-xs border p-0.75 [&::-webkit-color-swatch-wrapper]:p-0"
          type="color"
          aria-label={`${label} color`}
          value={color}
          onChange={({ currentTarget }) => change(role, currentTarget.value)}
        />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <input
          className="border-shade aria-invalid:border-notice h-6 w-[9ch] flex-none border border-r-white border-b-white bg-white px-1"
          type="text"
          aria-label={`${label} hex`}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          autoComplete="off"
          spellCheck={false}
          value={typed ?? color}
          onChange={({ currentTarget }) => editHex(currentTarget.value)}
          onBlur={() => setTyped(undefined)}
        />
      </div>
      {invalid ? (
        <NoticeMessage id={errorId} className="mb-1">
          {hexColorHint}
        </NoticeMessage>
      ) : null}
    </div>
  );
}
