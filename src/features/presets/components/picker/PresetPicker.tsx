import { useLayoutEffect, useRef } from 'react';
import { PixelIcon } from '@/components/PixelIcon';
import type { usePresetPicker } from '@/features/presets/hooks/use-preset-picker';
import { Button } from '@/components/Button';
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
      <div id="preset-row" className="mt-1 flex gap-1" hidden={savingAs}>
        <Button id="prev" size="icon" aria-label="Previous preset" onClick={() => presets.choose({ step: -1 })}>
          <PixelIcon name="previous" />
        </Button>
        <PresetCombobox presets={presets} selector={selector} inactive={!available || savingAs} />
        <Button id="next" size="icon" aria-label="Next preset" onClick={() => presets.choose({ step: 1 })}>
          <PixelIcon name="next" />
        </Button>
      </div>
      {saveAs ? (
        <SavePresetAsForm
          key={saveAs.key}
          initialName={saveAs.name}
          save={presets.save}
          close={() => {
            restoreFocus.current = closeSaveAs();
          }}
        />
      ) : null}
    </>
  );
}
