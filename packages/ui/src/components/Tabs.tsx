import { type JSX, type KeyboardEvent, type ReactNode, useId, useRef, useState } from 'react';

type Tab = Readonly<{ label: string; content: ReactNode }>;

type TabsProps = Readonly<{
  label: string;
  tabs: readonly Tab[];
  className?: string;
  panelClassName?: string;
}>;

export function Tabs({ label, tabs, className, panelClassName }: TabsProps): JSX.Element {
  const id = useId();
  const [selected, setSelected] = useState(0);
  const tabButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const last = tabs.length - 1;

  function moveFocus(event: KeyboardEvent) {
    const keyTargets: Record<string, number> = {
      ArrowRight: selected === last ? 0 : selected + 1,
      ArrowLeft: selected === 0 ? last : selected - 1,
      Home: 0,
      End: last,
    };
    const next = keyTargets[event.key];
    if (next === undefined) {
      return;
    }

    event.preventDefault();
    setSelected(next);
    tabButtons.current[next]?.focus();
  }

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="border-line flex border-b">
        {tabs.map((tab, index) => (
          <button
            key={tab.label}
            ref={(button) => {
              tabButtons.current[index] = button;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-controls={`${id}-panel-${index}`}
            aria-selected={index === selected}
            tabIndex={index === selected ? 0 : -1}
            className="aria-selected:border-line aria-selected:border-b-chrome hover:bg-on/12 -mb-px border border-transparent px-3 py-0.5 aria-selected:hover:bg-transparent"
            onClick={() => setSelected(index)}
            onKeyDown={moveFocus}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.label}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={index !== selected}
          className={panelClassName}
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
