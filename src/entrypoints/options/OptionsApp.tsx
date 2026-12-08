import { AppWindow, TitleBar, ToolbarButton } from '@/components/AppWindow';
import { glyph } from '@/components/glyphs';
import { closeOptionsTab } from '@/extension/close-options-tab';
import { useExtensionSkin } from '@/features/skins/hooks/use-extension-skin';
import { warn } from '@/lib/log';
import { useOptionsSection } from './hooks/use-options-section';
import { optionsSections } from './sections/options-sections';

export function OptionsApp() {
  useExtensionSkin();
  const { id: current, Content } = useOptionsSection();

  return (
    <AppWindow className="mx-auto flex min-h-120 max-w-190 flex-col">
      <TitleBar
        actions={
          <ToolbarButton
            aria-label="Close settings"
            title="Close settings"
            onClick={() => void closeOptionsTab().catch((error: unknown) => warn('Could not close settings.', error))}
          >
            <span aria-hidden="true" className="relative -top-0.5">
              {glyph.close}
            </span>
          </ToolbarButton>
        }
      >
        <h1>nightcorify.exe — Settings</h1>
      </TitleBar>
      <div className="grid flex-1 grid-cols-1 grid-rows-[auto_1fr] sm:grid-cols-[150px_minmax(0,1fr)] sm:grid-rows-none">
        <nav
          aria-label="Settings sections"
          className="grid content-start gap-0.5 border-b border-shade px-1.5 py-2 sm:border-r sm:border-b-0"
        >
          <p className="px-2 pb-0.5 leading-normal tracking-heading uppercase">Settings</p>
          {optionsSections.map(({ id, label }) => (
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
        <div className="flex min-w-0 flex-col p-3.5">
          <Content />
        </div>
      </div>
    </AppWindow>
  );
}
