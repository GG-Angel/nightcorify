import { useSyncExternalStore } from 'react';
import { AppWindow, TitleBar } from '@/components/AppWindow';
import { useExtensionSkin } from '@/features/skins/hooks/use-extension-skin';
import { PresetManager } from '@/features/presets/components/manager/PresetManager';

const sections = [{ id: 'preset-manager', label: 'Presets', Content: PresetManager }] as const;

function watchHash(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

const readHash = () => window.location.hash.slice(1);

export function OptionsApp() {
  useExtensionSkin();
  const hash = useSyncExternalStore(watchHash, readHash);
  const { id: current, Content } = sections.find(({ id }) => id === hash) ?? sections[0];

  return (
    <AppWindow className="mx-auto max-w-190">
      <TitleBar>
        <h1>nightcorify.exe — Settings</h1>
      </TitleBar>
      <div className="grid grid-cols-1 sm:grid-cols-[150px_minmax(0,1fr)]">
        <nav
          aria-label="Settings sections"
          className="grid content-start gap-0.5 border-b border-shade px-1.5 py-2 sm:border-r sm:border-b-0"
        >
          <p className="px-2 pb-0.5 font-pixel text-xs/normal font-bold">Settings</p>
          {sections.map(({ id, label }) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={id === current ? 'page' : undefined}
              className="border border-transparent px-2 py-1 hover:bg-on/12 aria-[current=page]:border-line aria-[current=page]:bg-on aria-[current=page]:text-on-ink aria-[current=page]:shadow-key-pressed"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="p-3.5">
          <Content />
        </div>
      </div>
    </AppWindow>
  );
}
