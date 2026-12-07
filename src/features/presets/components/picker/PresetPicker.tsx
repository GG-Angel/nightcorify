import { useLayoutEffect, useRef } from 'react';
import type { usePresetPicker } from '@/features/presets/hooks/use-preset-picker';
import { Button } from '@/components/Button';
import { glyph } from '@/components/glyphs';
import { PresetCombobox } from './PresetCombobox';
import { SavePresetAsForm } from './SavePresetAsForm';

type PresetPickerProps = Readonly<{
  presets: ReturnType<typeof usePresetPicker>;
  available: boolean;
  saveAs?: { name: string; key: number };
  closeSaveAs: () => boolean;
}>;

export function PresetPicker({ presets, available, saveAs, closeSaveAs }: PresetPickerProps) {
  const selector = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const savingAs = saveAs !== undefined;
  useLayoutEffect(() => {
    if (!savingAs && restoreFocus.current) {
      selector.current?.focus();
      restoreFocus.current = false;
    }
  }, [savingAs]);

  return (
    <>
      <div id="preset-row" className="mt-0.75 flex gap-0.75" hidden={savingAs}>
        <Button
          id="prev"
          className="h-6.5 w-6 text-2xs"
          aria-label="Previous preset"
          onClick={() => presets.choose({ step: -1 })}
        >
          {glyph.previous}
        </Button>
        <PresetCombobox presets={presets} selector={selector} inactive={!available || savingAs} />
        <Button
          id="next"
          className="h-6.5 w-6 text-2xs"
          aria-label="Next preset"
          onClick={() => presets.choose({ step: 1 })}
        >
          {glyph.next}
        </Button>
      </div>
      {saveAs && (
        <SavePresetAsForm
          key={saveAs.key}
          initialName={saveAs.name}
          save={presets.save}
          close={() => {
            restoreFocus.current = closeSaveAs();
          }}
        />
      )}
    </>
  );
}
