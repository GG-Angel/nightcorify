import { AppWindow } from '@/components/AppWindow';
import { TitleBar } from '@/components/TitleBar';
import { PixelIcon } from '@/components/PixelIcon';
import { Button } from '@/components/Button';
import { closeOptionsTab } from '@/extension/close-options-tab';
import { useExtensionSkin } from '@/features/skins/hooks/use-skins';
import { holdLeaving, leave } from '@/lib/leave-guard';
import { warn } from '@/lib/log';
import { useOptionsSection } from './hooks/use-options-section';
import { optionsSections } from './sections/options-sections';
import { DesktopIcon } from '@/components/DesktopIcon';
import { Taskbar } from '@/components/Taskbar';
import type { JSX } from 'react';

function closeSettings() {
  void closeOptionsTab().catch((error: unknown) => warn('Could not close settings.', error));
}

export function OptionsApp(): JSX.Element {
  useExtensionSkin();
  const { id: current, Content } = useOptionsSection();

  return (
    <>
      <div className="absolute top-6 left-6 flex flex-col gap-2">
        <DesktopIcon iconClassName="icon-recycle-bin" label="Recycle Bin" />
        <DesktopIcon iconClassName="icon-github" label="GitHub" href="https://github.com/GG-Angel/nightcorify" />
      </div>
      <AppWindow className="relative mx-auto flex max-h-[calc(100dvh-5.25rem)] min-h-120 max-w-240 flex-col">
        <TitleBar
          actions={
            <Button size="icon" aria-label="Close settings" title="Close settings" onClick={() => leave(closeSettings)}>
              <PixelIcon name="close" />
            </Button>
          }
        >
          <h1>nightcorify.exe — Settings</h1>
        </TitleBar>
        <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_1fr] sm:grid-cols-[160px_minmax(0,1fr)] sm:grid-rows-none">
          <nav
            aria-label="Settings sections"
            className="border-shade flex flex-col gap-1 border-b px-2 pt-4 pb-2 sm:border-r sm:border-b-0"
          >
            <p className="tracking-heading mb-2 px-2 uppercase">Settings</p>
            {optionsSections.map(({ id, label }) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={id === current ? 'page' : undefined}
                onClick={(event) => {
                  if (id === current) return;
                  const open = () => {
                    window.location.hash = id;
                  };
                  if (holdLeaving(open)) event.preventDefault();
                }}
                className="hover:bg-on/12 aria-[current=page]:bg-on aria-[current=page]:text-on-ink aria-[current=page]:shadow-key-pressed aria-[current=page]:inset-ring-line flex h-7 items-center px-2 aria-[current=page]:inset-ring"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="mt-1 flex min-h-0 min-w-0 flex-col overflow-y-auto p-4 pt-3">
            <Content />
          </div>
        </div>
      </AppWindow>
      <Taskbar />
    </>
  );
}
