import { useLayoutEffect, useRef } from 'react';
import type { usePresets } from '../../../features/presets/use-presets';
import { PresetCombobox } from './PresetCombobox';
import { SaveAsForm } from './SaveAsForm';

type PresetPickerProps = Readonly<{
  presets: ReturnType<typeof usePresets>;
  saveAs?: { name: string; key: number };
  closeSaveAs: () => boolean;
  showingExport: boolean;
}>;

export function PresetPicker({ presets, saveAs, closeSaveAs, showingExport }: PresetPickerProps) {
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
        <button
          id="prev"
          className="key h-6.5 w-6 text-[10px]"
          type="button"
          aria-label="Previous preset"
          onClick={() => presets.choose({ step: -1 })}
        >
          &#x25c0;&#xfe0e;
        </button>
        <PresetCombobox presets={presets} selector={selector} hidden={savingAs || showingExport} />
        <button
          id="next"
          className="key h-6.5 w-6 text-[10px]"
          type="button"
          aria-label="Next preset"
          onClick={() => presets.choose({ step: 1 })}
        >
          &#x25b6;&#xfe0e;
        </button>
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
