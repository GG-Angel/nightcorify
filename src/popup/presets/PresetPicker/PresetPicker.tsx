import { useLayoutEffect, useRef } from 'react';
import type { usePresets } from '../../../features/presets/use-presets';
import { Button } from '../../ui/Button';
import { glyph } from '../../ui/glyphs';
import { PresetCombobox } from './PresetCombobox';
import { SaveAsForm } from './SaveAsForm';

type PresetPickerProps = Readonly<{
  presets: ReturnType<typeof usePresets>;
  available: boolean;
  saveAs?: { name: string; key: number };
  closeSaveAs: () => boolean;
  showingExport: boolean;
}>;

export function PresetPicker({ presets, available, saveAs, closeSaveAs, showingExport }: PresetPickerProps) {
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
        <PresetCombobox presets={presets} selector={selector} inactive={!available || savingAs || showingExport} />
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
        <SaveAsForm
          key={saveAs.key}
          initialName={saveAs.name}
          save={presets.save}
          showingExport={showingExport}
          close={() => {
            restoreFocus.current = closeSaveAs();
          }}
        />
      )}
    </>
  );
}
