import { useLayoutEffect, useMemo, useRef, useState, type JSX, type KeyboardEvent, type RefObject } from 'react';
import { PixelIcon } from '@/components/PixelIcon';
import { PresetDuplicateNumber } from '@/features/presets/components/PresetDuplicateNumber';
import type { PresetName } from '../../preset-types';
import type { PresetPickerState } from '../../hooks/use-preset-picker';
import { Button } from '@/components/Button';
import { SelectedPresetLabel, unsavedPresetMarker } from './SelectedPresetLabel';

const listId = 'preset-options';
const optionId = (value: string) => `${listId}-${encodeURIComponent(value)}`;
const preferredListHeightPx = 150;
const listViewportGapPx = 2;
const typeaheadTimeoutMs = 500;
const isActivationKey = (key: string) => key === 'Enter' || key === ' ';

type PresetOption = PresetName & { value: string };
interface PresetGroup {
  label: string;
  options: readonly PresetOption[];
}

function groupPresetOptions(builtins: readonly PresetOption[], users: readonly PresetOption[]) {
  const groups: PresetGroup[] = [
    { label: 'Built-in', options: builtins },
    { label: 'Mine', options: users },
  ];
  return { groups, options: groups.flatMap((group) => group.options) };
}

function placePresetList(list: HTMLElement, trigger: HTMLElement) {
  const { top: spaceAbove, bottom, left, width } = trigger.getBoundingClientRect();
  const viewportHeight = document.documentElement.clientHeight;
  const spaceBelow = viewportHeight - bottom;
  const opensAbove = spaceBelow < Math.min(preferredListHeightPx, spaceAbove);

  const { style } = list;
  style.left = `${left}px`;
  style.width = `${width}px`;
  style.top = opensAbove ? 'auto' : `${bottom}px`;
  style.bottom = opensAbove ? `${viewportHeight - spaceAbove}px` : 'auto';
  style.maxHeight = `${(opensAbove ? spaceAbove : spaceBelow) - listViewportGapPx}px`;
}

type PresetComboboxProps = Readonly<{
  presets: PresetPickerState;
  selector: RefObject<HTMLButtonElement | null>;
  inactive: boolean;
}>;

export function PresetCombobox({ presets, selector, inactive }: PresetComboboxProps): JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState<string>();
  const search = useRef({ text: '', time: 0 });

  const { builtins, users } = presets;
  const { groups, options } = useMemo(() => groupPresetOptions(builtins, users), [builtins, users]);
  const selectedValue = presets.view.selectedValue;
  const activeIndex = open ? options.findIndex(({ value }) => value === activeValue) : -1;
  const activeOption = options[activeIndex];

  function show(index: number) {
    const trigger = selector.current;
    const popup = list.current;
    if (inactive || !trigger || !popup || !options.length) return;

    placePresetList(popup, trigger);
    search.current.text = '';
    setActiveValue(options[index]?.value ?? options[0]?.value);
    popup.showPopover();
    setOpen(true);
  }

  function hide() {
    list.current?.hidePopover();
    setOpen(false);
  }

  if (inactive && open) setOpen(false);

  useLayoutEffect(() => {
    if (inactive) list.current?.hidePopover();
  }, [inactive]);

  useLayoutEffect(() => {
    if (open && activeValue) document.getElementById(optionId(activeValue))?.scrollIntoView({ block: 'nearest' });
  }, [open, activeValue]);

  function select(value: string) {
    presets.choose({ value });
    hide();
  }

  function onClosedKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (key !== 'ArrowDown' && key !== 'ArrowUp' && !isActivationKey(key)) return;
    event.preventDefault();
    const selectedIndex = options.findIndex(({ value }) => value === selectedValue);
    if (selectedIndex >= 0) show(selectedIndex);
    else show(key === 'ArrowUp' ? options.length - 1 : 0);
  }

  function navigationTarget(key: string): number | undefined {
    switch (key) {
      case 'Home':
        return 0;
      case 'End':
        return options.length - 1;
      case 'ArrowDown':
        return Math.min(activeIndex + 1, options.length - 1);
      case 'ArrowUp':
        return Math.max(activeIndex - 1, 0);
      default:
        return undefined;
    }
  }

  function typeahead(key: string, timeStamp: number) {
    const letter = key.toLowerCase();
    const previous = timeStamp - search.current.time > typeaheadTimeoutMs ? '' : search.current.text;
    const text = previous === letter ? letter : `${previous}${letter}`;
    search.current = { text, time: timeStamp };

    const start = text.length === 1 ? activeIndex + 1 : Math.max(activeIndex, 0);
    const match = [...options.slice(start), ...options.slice(0, start)].find(({ name }) =>
      name.toLowerCase().startsWith(text),
    );
    if (match) setActiveValue(match.value);
  }

  function onOpenKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (key === 'Tab' || key === 'Escape') {
      if (key === 'Escape') event.preventDefault();
      hide();
      return;
    }

    if (isActivationKey(key)) {
      event.preventDefault();
      if (activeOption) select(activeOption.value);
      return;
    }

    const next = navigationTarget(key);
    if (next !== undefined) {
      event.preventDefault();
      setActiveValue(options[next]?.value);
    } else if (key.length === 1) {
      event.preventDefault();
      typeahead(key, event.timeStamp);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (open) onOpenKeyDown(event);
    else onClosedKeyDown(event);
  }

  return (
    <div className="relative flex min-w-0 flex-1">
      <Button
        ref={selector}
        id="preset"
        role="combobox"
        popoverTarget={listId}
        aria-label="Preset"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && activeOption ? optionId(activeOption.value) : undefined}
        data-value={selectedValue}
        className="relative block min-w-0 flex-1"
        onClick={(event) => {
          event.preventDefault();
          if (open) hide();
          else show(options.findIndex(({ value }) => value === selectedValue));
        }}
        onKeyDown={onKeyDown}
      >
        <SelectedPresetLabel label={presets.label} unsaved={presets.view.unsavedValue !== undefined} />
        <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center" aria-hidden="true">
          <PixelIcon name="dropdown" />
        </span>
      </Button>
      <div
        ref={list}
        id={listId}
        popover="auto"
        role="listbox"
        aria-label="Presets"
        className="border-line bg-button text-ink fixed inset-auto m-0 scrollbar-none overflow-y-auto overscroll-contain border"
        onToggle={(event) => setOpen(event.currentTarget.matches(':popover-open'))}
      >
        {open
          ? groups.map((group) =>
              group.options.length ? (
                <fieldset key={group.label} aria-label={group.label} className="min-w-0">
                  <div className="bg-bar text-bar-text px-2 py-0.75" aria-hidden="true">
                    {group.label}
                  </div>
                  {group.options.map((option) => (
                    <div
                      key={option.value}
                      id={optionId(option.value)}
                      role="option"
                      tabIndex={-1}
                      aria-selected={option.value === selectedValue}
                      data-active={option.value === activeValue}
                      className="hover:bg-on hover:text-on-ink data-[active=true]:bg-on data-[active=true]:text-on-ink relative flex cursor-pointer justify-between gap-2 py-0.75 pr-2 pl-6 wrap-anywhere"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => select(option.value)}
                      onKeyDown={(event) => {
                        if (!isActivationKey(event.key)) return;
                        event.preventDefault();
                        select(option.value);
                      }}
                    >
                      {option.value === selectedValue && <PixelIcon name="check" className="absolute top-1.5 left-2" />}
                      <span className="min-w-0">
                        {option.name}
                        {option.value === presets.view.unsavedValue && unsavedPresetMarker}
                      </span>{' '}
                      <PresetDuplicateNumber className="flex-none" number={option.duplicateNumber} />
                    </div>
                  ))}
                </fieldset>
              ) : null,
            )
          : null}
      </div>
    </div>
  );
}
