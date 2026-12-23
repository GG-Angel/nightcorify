import type { ManagedPreset } from '@nightcorify/formats/presets/preset-types';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { TableLabel } from '@nightcorify/ui/components/TableLabel';
import { type JSX, useLayoutEffect, useRef } from 'react';
import { controlsLabel, presetText } from './preset-table-labels';
import { RenameInput } from './RenameInput';

type RenamePresetFieldProps = Readonly<{
  preset: ManagedPreset;
  editing: boolean;
  disabled?: boolean;
  edit: (editing: boolean) => void;
  rename: (name: string) => Promise<unknown>;
  reportFailure: () => void;
}>;

export function RenamePresetField({
  preset,
  editing,
  disabled,
  edit,
  rename,
  reportFailure,
}: RenamePresetFieldProps): JSX.Element {
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const label = presetText(preset);

  useLayoutEffect(() => {
    if (editing || !refocus.current) {
      return;
    }

    refocus.current = false;
    button.current?.focus();
  }, [editing]);

  return (
    <div className="-mx-1.25 -my-0.75 h-[calc(1lh+0.375rem)]">
      {editing ? (
        <RenameInput
          initialName={preset.name}
          rename={rename}
          reportFailure={reportFailure}
          close={(restoreFocus) => {
            refocus.current = restoreFocus;
            edit(false);
          }}
        />
      ) : (
        <button
          ref={button}
          type="button"
          className="group enabled:hover:border-shade focus-visible:border-shade relative z-1 flex w-full items-baseline border border-dashed border-transparent px-1 py-0.5 text-left enabled:cursor-text"
          aria-label={`Rename ${label}, ${controlsLabel[preset.mode]}`}
          title={label}
          disabled={disabled}
          onClick={() => edit(true)}
        >
          <span className="min-w-0 truncate">{preset.name}</span>
          {preset.duplicateNumber !== undefined && <TableLabel>#{preset.duplicateNumber}</TableLabel>}
          <PixelIcon
            name="pencil"
            className="ml-2 self-center opacity-0 group-focus-visible:opacity-70 group-enabled:group-hover:opacity-70"
          />
        </button>
      )}
    </div>
  );
}
