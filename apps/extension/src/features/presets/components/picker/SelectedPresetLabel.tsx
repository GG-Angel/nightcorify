import { PresetDuplicateNumber } from '@/features/presets/components/PresetDuplicateNumber';
import type { PresetName } from '@nightcorify/formats/presets/preset-types';
import { usePresetMarquee } from '../../hooks/use-preset-marquee';
import type { JSX } from 'react';

export const unsavedPresetMarker = ' *';

type SelectedPresetLabelProps = Readonly<{
  label: PresetName;
  unsaved: boolean;
}>;

export function SelectedPresetLabel({ label: preset, unsaved }: SelectedPresetLabelProps): JSX.Element {
  const { frameRef, textRef } = usePresetMarquee();

  return (
    <span
      id="preset-label"
      className="pointer-events-none absolute inset-y-0 right-6 left-2 flex items-center gap-2 whitespace-nowrap"
    >
      <span
        ref={frameRef}
        id="preset-clip"
        className="flex min-w-0 flex-1 overflow-hidden mask-[linear-gradient(to_right,transparent,#000_var(--fade-left),#000_calc(100%-var(--fade-right)),transparent)]"
      >
        <span ref={textRef} className="shrink-0">
          {preset.name}
          {unsaved ? unsavedPresetMarker : null}
        </span>
      </span>{' '}
      <PresetDuplicateNumber className="flex-none" number={preset.duplicateNumber} />
    </span>
  );
}
