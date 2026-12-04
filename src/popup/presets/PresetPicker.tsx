import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { warn } from '@/lib/log';
import { millisecondsPerSecond } from '@/lib/units';
import { fullPresetConfig } from './config';
import { presetNameMaxLength } from './storage';
import { type usePresets } from './use-presets';

const marqueePixelsPerSecond = 25;
const marqueePauseMs = 3000;
const marqueeFadePx = 12;

function PresetLabel({ text }: { text: string }) {
  const label = useRef<HTMLSpanElement>(null);
  const clip = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const text = label.current;
    const frame = clip.current;
    if (!text || !frame) return;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let animations: Animation[] = [];
    function cancel() {
      for (const animation of animations) animation.cancel();
      animations = [];
    }
    const measure = () => {
      cancel();
      const overflow = text.offsetWidth - frame.clientWidth;
      const fade = `${marqueeFadePx}px`;
      const noFade = '0px';
      frame.style.setProperty('--fade-right', overflow > 0 ? fade : noFade);
      if (overflow <= 0 || reducedMotion.matches) return;
      const duration = (overflow / marqueePixelsPerSecond) * millisecondsPerSecond + marqueePauseMs;
      const hold = marqueePauseMs / 2 / duration;
      const fadeTurn = hold + (1 - 2 * hold) * Math.min(marqueeFadePx / overflow, 0.5);
      const timing = { duration, iterations: Infinity, direction: 'alternate' } as const;
      const end = `${-overflow}px`;
      animations = [
        text.animate(
          [
            { translate: '0', offset: 0 },
            { translate: '0', offset: hold },
            { translate: end, offset: 1 - hold },
            { translate: end, offset: 1 },
          ],
          timing,
        ),
        frame.animate(
          [
            { '--fade-left': noFade, '--fade-right': fade, offset: 0 },
            { '--fade-left': noFade, '--fade-right': fade, offset: hold },
            { '--fade-left': fade, '--fade-right': fade, offset: fadeTurn },
            { '--fade-left': fade, '--fade-right': fade, offset: 1 - fadeTurn },
            { '--fade-left': fade, '--fade-right': noFade, offset: 1 - hold },
            { '--fade-left': fade, '--fade-right': noFade, offset: 1 },
          ],
          timing,
        ),
      ];
    };
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    observer.observe(frame);
    reducedMotion.addEventListener('change', measure);
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', measure);
      cancel();
    };
  }, []);

  return (
    <span
      ref={clip}
      id="preset-clip"
      className="pointer-events-none absolute inset-y-0 right-5 left-1.25 flex items-center overflow-hidden font-pixel text-[14px] font-bold whitespace-nowrap"
      aria-hidden="true"
    >
      <span ref={label} id="preset-label" className="inline-block">
        {text}
      </span>
    </span>
  );
}

function SaveAsForm({
  initialName,
  save,
  close,
  showingExport,
}: {
  initialName: string;
  save: (name: string) => Promise<boolean>;
  close: () => void;
  showingExport: boolean;
}) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const viewVersion = useRef(0);
  useLayoutEffect(() => {
    active.current = true;
    input.current?.select();
    return () => {
      active.current = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (showingExport) viewVersion.current++;
  }, [showingExport]);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') close();
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    const submittedFrom = viewVersion.current;
    setSaving(true);
    setFailed(false);
    try {
      const saved = await save(trimmed);
      if (saved && active.current && submittedFrom === viewVersion.current) close();
    } catch (error) {
      warn('Could not store presets.', error);
      if (active.current) setFailed(true);
    } finally {
      if (active.current) setSaving(false);
    }
  }

  return (
    <>
      <form id="save-form" className="mt-0.75 flex gap-0.75" onSubmit={(event) => void submit(event)}>
        <input
          ref={input}
          id="save-name"
          className="h-6.5 min-w-0 flex-1 border border-t-shade border-r-white border-b-white border-l-shade bg-white px-1"
          type="text"
          aria-label="Preset name"
          aria-describedby={failed ? 'save-error' : undefined}
          placeholder="Preset name"
          maxLength={presetNameMaxLength}
          value={name}
          readOnly={saving}
          onChange={(event) => setName(event.currentTarget.value)}
          onKeyDown={closeOnEscape}
          required
        />
        <button className="key h-6.5 px-2.5" type="submit" disabled={saving} onKeyDown={closeOnEscape}>
          OK
        </button>
        <button
          id="save-cancel"
          className="key h-6.5 px-2.5"
          type="button"
          aria-label="Cancel"
          onClick={close}
          onKeyDown={closeOnEscape}
        >
          &#x2715;&#xfe0e;
        </button>
      </form>
      {failed && (
        <p id="save-error" className="mt-0.75 px-1" role="alert">
          Could not save presets. Try again.
        </p>
      )}
    </>
  );
}

export function PresetPicker({
  presets,
  saveAs,
  closeSaveAs,
  showingExport,
}: {
  presets: ReturnType<typeof usePresets>;
  saveAs?: { name: string; key: number };
  closeSaveAs: () => boolean;
  showingExport: boolean;
}) {
  const selector = useRef<HTMLSelectElement>(null);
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
        <div className="relative flex min-w-0 flex-1">
          <select
            ref={selector}
            id="preset"
            className="key block h-6.5 min-w-0 flex-1 px-1 font-pixel text-[14px] font-bold text-transparent"
            aria-label="Preset"
            value={presets.view.selectedValue}
            onChange={(event) => presets.choose({ value: event.currentTarget.value })}
          >
            <option value="" hidden disabled>
              Custom
            </option>
            <option id="preset-initial" value={fullPresetConfig.initialOption} hidden disabled>
              Init
            </option>
            <optgroup id="builtin" label="Built-in">
              {presets.builtins.map(({ label, value }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </optgroup>
            <optgroup id="mine" label="Mine" hidden={presets.users.length === 0}>
              {presets.users.map(({ label, value }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </optgroup>
          </select>
          <PresetLabel text={presets.label} />
        </div>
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
