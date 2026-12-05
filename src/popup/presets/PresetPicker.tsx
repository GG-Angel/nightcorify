import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { warn } from '@/lib/log';
import { millisecondsPerSecond } from '@/lib/units';
import { PresetDuplicateNumber } from './PresetName';
import { presetNameMaxLength } from './storage';
import type { PresetName } from './types';
import { type usePresets } from './use-presets';

const marqueePixelsPerSecond = 25;
const marqueePauseMs = 3000;
const marqueeFadePx = 12;

function PresetLabel({ label: preset, unsaved }: { label: PresetName; unsaved: boolean }) {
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
      id="preset-label"
      className="pointer-events-none absolute inset-y-0 right-5 left-1.25 flex items-center gap-1.5 font-pixel text-[14px] font-bold whitespace-nowrap"
    >
      <span ref={clip} id="preset-clip" className="flex min-w-0 flex-1 overflow-hidden">
        <span ref={label} className="shrink-0">
          {preset.name}
          {unsaved && ' *'}
        </span>
      </span>{' '}
      <PresetDuplicateNumber number={preset.duplicateNumber} />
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

const listId = 'preset-options';
const optionId = (value: string) => `${listId}-${encodeURIComponent(value)}`;

function PresetCombobox({
  presets,
  selector,
  hidden,
}: {
  presets: ReturnType<typeof usePresets>;
  selector: React.RefObject<HTMLButtonElement | null>;
  hidden: boolean;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState<string>();
  const search = useRef({ text: '', time: 0 });
  const groups: { label: string; options: (PresetName & { value: string })[] }[] = [
    { label: 'Built-in', options: presets.builtins },
    { label: 'Mine', options: presets.users },
  ];
  const options = groups.flatMap(({ options }) => options);
  const selectedValue = presets.view.selectedValue;
  const activeIndex = options.findIndex(({ value }) => value === activeValue);
  const activeOption = options[activeIndex];

  function show(index: number) {
    const trigger = selector.current;
    const popup = list.current;
    if (!trigger || !popup || !options.length) return;
    const rect = trigger.getBoundingClientRect();
    const above = rect.top;
    const below = document.documentElement.clientHeight - rect.bottom;
    const attachAbove = below < Math.min(150, above);
    Object.assign(popup.style, {
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      top: attachAbove ? 'auto' : `${rect.bottom}px`,
      bottom: attachAbove ? `${document.documentElement.clientHeight - rect.top}px` : 'auto',
      maxHeight: `${(attachAbove ? above : below) - 2}px`,
    });
    search.current.text = '';
    setActiveValue(options[index]?.value ?? options[0]?.value);
    popup.showPopover();
    setOpen(true);
  }

  function hide() {
    list.current?.hidePopover();
    setOpen(false);
  }

  useLayoutEffect(() => {
    if (hidden) hide();
  }, [hidden]);

  useLayoutEffect(() => {
    if (open && activeValue) document.getElementById(optionId(activeValue))?.scrollIntoView({ block: 'nearest' });
  }, [open, activeValue]);

  function select(value: string) {
    presets.choose({ value });
    hide();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { key } = event;
    const selectedIndex = options.findIndex(({ value }) => value === selectedValue);
    if (!open) {
      if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Enter' && key !== ' ') return;
      event.preventDefault();
      show(selectedIndex >= 0 ? selectedIndex : key === 'ArrowUp' ? options.length - 1 : 0);
      return;
    }
    if (key === 'Tab' || key === 'Escape') {
      if (key === 'Escape') event.preventDefault();
      hide();
      return;
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (activeOption) select(activeOption.value);
      return;
    }
    const next =
      key === 'Home'
        ? 0
        : key === 'End'
          ? options.length - 1
          : key === 'ArrowDown'
            ? Math.min(activeIndex + 1, options.length - 1)
            : key === 'ArrowUp'
              ? Math.max(activeIndex - 1, 0)
              : undefined;
    if (next !== undefined) {
      event.preventDefault();
      setActiveValue(options[next]?.value);
    } else if (key.length === 1) {
      event.preventDefault();
      const letter = key.toLowerCase();
      const previous = event.timeStamp - search.current.time > 500 ? '' : search.current.text;
      const text = previous === letter ? letter : `${previous}${letter}`;
      search.current = { text, time: event.timeStamp };
      const start = text.length === 1 ? activeIndex + 1 : Math.max(activeIndex, 0);
      const match = [...options.slice(start), ...options.slice(0, start)].find(({ name }) =>
        name.toLowerCase().startsWith(text),
      );
      if (match) setActiveValue(match.value);
    }
  }

  return (
    <div className="relative flex min-w-0 flex-1">
      <button
        ref={selector}
        id="preset"
        type="button"
        role="combobox"
        popoverTarget={listId}
        aria-label="Preset"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && activeOption ? optionId(activeOption.value) : undefined}
        data-value={selectedValue}
        className="key relative block h-6.5 min-w-0 flex-1"
        onClick={(event) => {
          event.preventDefault();
          if (open) hide();
          else show(options.findIndex(({ value }) => value === selectedValue));
        }}
        onKeyDown={onKeyDown}
      >
        <PresetLabel label={presets.label} unsaved={presets.view.unsavedValue !== undefined} />
        <span
          className="pointer-events-none absolute inset-y-0 right-1.25 flex items-center text-[10px]"
          aria-hidden="true"
        >
          &#x25bc;&#xfe0e;
        </span>
      </button>
      <div
        ref={list}
        id={listId}
        popover="auto"
        role="listbox"
        aria-label="Presets"
        className="preset-options"
        onToggle={(event) => setOpen(event.currentTarget.matches(':popover-open'))}
      >
        {groups.map(({ label, options }) =>
          options.length ? (
            <div key={label} role="group" aria-label={label}>
              <div className="preset-option-group" aria-hidden="true">
                {label}
              </div>
              {options.map((option) => (
                <div
                  key={option.value}
                  id={optionId(option.value)}
                  role="option"
                  aria-selected={option.value === selectedValue}
                  data-active={option.value === activeValue}
                  className="preset-option"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(option.value)}
                >
                  <span className="min-w-0">
                    {option.name}
                    {option.value === presets.view.unsavedValue && ' *'}
                  </span>{' '}
                  <PresetDuplicateNumber number={option.duplicateNumber} />
                </div>
              ))}
            </div>
          ) : null,
        )}
      </div>
    </div>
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
