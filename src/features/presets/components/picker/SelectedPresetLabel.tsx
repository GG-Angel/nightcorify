import { PresetDuplicateNumber } from '@/features/presets/components/PresetDuplicateNumber';
import type { PresetName } from '../../preset-types';
import { usePresetMarquee } from '../../hooks/use-preset-marquee';

export const unsavedPresetMarker = ' *';

type SelectedPresetLabelProps = Readonly<{
  label: PresetName;
  unsaved: boolean;
}>;

export function SelectedPresetLabel({ label: preset, unsaved }: SelectedPresetLabelProps) {
  const { frameRef, textRef } = usePresetMarquee();

  return (
    <span
      id="preset-label"
      className="pointer-events-none absolute inset-y-0 right-5 left-1.25 flex items-center gap-1.5 font-pixel text-sm/4.5 font-bold whitespace-nowrap"
    >
      <span
        ref={frameRef}
        id="preset-clip"
        className="flex min-w-0 flex-1 overflow-hidden mask-[linear-gradient(to_right,transparent,#000_var(--fade-left),#000_calc(100%-var(--fade-right)),transparent)]"
      >
        <span ref={textRef} className="shrink-0">
          {preset.name}
          {unsaved && unsavedPresetMarker}
        </span>
      </span>{' '}
      <PresetDuplicateNumber className="flex-none text-current/72" number={preset.duplicateNumber} />
    </span>
  );
}
