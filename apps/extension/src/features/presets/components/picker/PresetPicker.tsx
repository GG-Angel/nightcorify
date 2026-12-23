import { Button } from '@nightcorify/ui/components/Button';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { type JSX, useLayoutEffect, useRef } from 'react';
import type { PresetPickerState } from '@/features/presets/hooks/use-preset-picker';
import { PresetCombobox } from './PresetCombobox';
import { SavePresetAsForm } from './SavePresetAsForm';

type PresetPickerProps = Readonly<{
  presets: PresetPickerState;
  available: boolean;
  saveAs?: { name: string; key: number } | undefined;
  closeSaveAs: () => boolean;
}>;

export function PresetPicker({ presets, available, saveAs, closeSaveAs }: PresetPickerProps): JSX.Element {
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
