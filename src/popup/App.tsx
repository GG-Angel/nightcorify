import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { warn } from '@/lib/log';
import { mixMode, type Mode } from '@/domain/state';
import { Effects } from './effects/Effects';
import { Playback } from './player/Playback';
import { PlayerStatus } from './player/PlayerStatus';
import { usePlayer } from '../features/player/use-player';
import { PresetExport } from './presets/PresetExport';
import { PresetPicker } from './presets/PresetPicker/PresetPicker';
import type { ExportPreset } from '../features/presets/types';
import { usePresets } from '../features/presets/use-presets';
import { schemes, useScheme } from './appearance/use-scheme';

const menuButtonClass = 'block w-full py-0.75 pr-1.5 pl-5 text-left enabled:hover:bg-on enabled:hover:text-on-ink';
const toolbarButtonClass = 'key h-5.5 min-w-7 px-1.5';

export function App() {
  const player = usePlayer();
  const presets = usePresets(player.mix, player.tabId, player.readMix, player.editMix);
  const skin = useScheme();
  const menu = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const focusMenu = useRef(false);
  const [exportRows, setExportRows] = useState<ExportPreset[]>();
  const [saveAs, setSaveAs] = useState<{ mode: Mode; name: string; key: number }>();
  const mode = player.mix.mode;
  const limited = mode === mixMode.limited;
  const powerLabel = limited ? 'Playback controls' : 'Effects';
  const available = player.tabId !== undefined && presets.ready && skin.ready;

  useLayoutEffect(() => {
    if (!exportRows && focusMenu.current) {
      focusMenu.current = false;
      menuButton.current?.focus();
    }
  }, [exportRows]);
  useLayoutEffect(() => {
    setSaveAs((current) => (current?.mode === mode ? current : undefined));
  }, [mode]);

  function updatePresets(action: () => Promise<unknown>) {
    void action().catch((error: unknown) => {
      warn('Could not store presets.', error);
      player.showNotice('Could not save presets.');
    });
  }
  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 's' || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!exportRows && presets.view.unsavedValue !== undefined) updatePresets(presets.save);
  });
  useEffect(() => {
    const handle = (event: KeyboardEvent) => shortcut(event);
    document.addEventListener('keydown', handle);
    return () => document.removeEventListener('keydown', handle);
  }, []);

  function chooseMenuAction(action: () => void) {
    menu.current?.hidePopover();
    action();
  }

  return (
    <>
      <main id="popup-main" className="raised p-0.75" hidden={exportRows !== undefined}>
        <header className="flex min-h-6.5 items-center justify-between bg-bar py-0.5 pr-0.5 pl-1.75 font-pixel text-xs/normal font-bold tracking-[.04em] text-bar-text">
          <h1>nightcorify.exe</h1>
          <span className="flex gap-0.75">
            <button
              ref={menuButton}
              className={toolbarButtonClass}
              type="button"
              popoverTarget="menu"
              aria-label="Menu"
              title="Menu"
            >
              &#x2630;&#xfe0e;
            </button>
            <button
              id="power"
              className={toolbarButtonClass}
              type="button"
              aria-label={powerLabel}
              title={powerLabel}
              aria-pressed={player.mix.enabled}
              disabled={!available}
              onClick={() => player.editMix((mix) => ({ ...mix, enabled: !mix.enabled }))}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="M8 1v7M4.5 3.5a6 6 0 1 0 7 0" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
          </span>
        </header>

        <div
          ref={menu}
          id="menu"
          className="raised fixed inset-auto top-9 right-3.5 m-0 min-w-37.5 p-0.75 text-ink"
          popover="auto"
        >
          <fieldset
            id="schemes"
            className="[&>button]:relative [&>button]:block [&>button]:w-full [&>button]:py-0.75 [&>button]:pr-1.5 [&>button]:pl-5 [&>button]:text-left [&>button]:hover:bg-on [&>button]:hover:text-on-ink [&>button]:aria-pressed:before:absolute [&>button]:aria-pressed:before:-translate-x-3.5 [&>button]:aria-pressed:before:content-['✓']"
            disabled={!skin.ready}
          >
            <legend className="w-full bg-bar px-1.5 py-0.75 font-pixel text-xs/normal font-bold text-bar-text">
              Skin
            </legend>
            {Object.entries(schemes).map(([id, name]) => (
              <button
                key={id}
                type="button"
                data-scheme={id}
                aria-pressed={skin.scheme === id}
                onClick={() => skin.choose(id)}
              >
                {name}
              </button>
            ))}
          </fieldset>
          <p className="bg-bar px-1.5 py-0.75 font-pixel text-xs/normal font-bold text-bar-text">Presets</p>
          <button
            id="save"
            className={menuButtonClass}
            type="button"
            aria-keyshortcuts="Control+S Meta+S"
            disabled={presets.view.unsavedValue === undefined}
            onClick={() => chooseMenuAction(() => updatePresets(presets.save))}
          >
            Save
          </button>
          <button
            id="save-as"
            className={menuButtonClass}
            type="button"
            disabled={!presets.canSaveAs}
            onClick={() =>
              chooseMenuAction(() => {
                const name = presets.editedName ?? '';
                setSaveAs((previous) => ({ mode, name, key: (previous?.key ?? 0) + 1 }));
              })
            }
          >
            Save as&hellip;
          </button>
          <button
            id="init"
            className={menuButtonClass}
            type="button"
            title="Reset playback controls and every effect"
            disabled={!presets.ready}
            onClick={() => chooseMenuAction(() => presets.choose('init'))}
          >
            Init settings
          </button>
          <button
            id="delete"
            className={menuButtonClass}
            type="button"
            disabled={!presets.view.canDelete}
            onClick={() => chooseMenuAction(() => updatePresets(presets.deletePreset))}
          >
            Delete preset
          </button>
          <hr className="my-0.5 border-shade" />
          <button
            id="open-preset-export"
            className={menuButtonClass}
            type="button"
            disabled={!presets.ready}
            onClick={() => chooseMenuAction(() => setExportRows(presets.exportRows()))}
          >
            Export presets&hellip;
          </button>
        </div>

        <fieldset id="controls" className="min-w-0" disabled={!available}>
          <legend className="sr-only">Media effects</legend>
          <div className="mt-0.75 h-20 overflow-hidden border border-line bg-panel">
            <img
              className="size-full object-cover object-[50%_30%] [image-rendering:pixelated]"
              src="/miku.png"
              alt=""
              width="128"
              height="128"
            />
          </div>
          <PresetPicker
            presets={presets}
            saveAs={saveAs?.mode === mode ? saveAs : undefined}
            showingExport={exportRows !== undefined}
            closeSaveAs={() => {
              if (player.readMix().mode !== saveAs?.mode || exportRows) return false;
              setSaveAs((current) => (current === saveAs ? undefined : current));
              return true;
            }}
          />
          <Playback mix={player.mix} player={player.player} editMix={player.editMix} />
          <Effects
            settings={player.fullSettings}
            hidden={limited}
            disabled={!available}
            tabId={limited || exportRows || !player.mix.enabled ? undefined : player.tabId}
            sampleRate={player.sampleRate}
            editMix={player.editMix}
          />
        </fieldset>
        <PlayerStatus player={player.player} unavailable={player.unavailable} notice={player.notice} />
      </main>
      <PresetExport
        presets={exportRows}
        close={() => {
          focusMenu.current = true;
          setExportRows(undefined);
        }}
      />
    </>
  );
}
