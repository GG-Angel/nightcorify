import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { warn } from '@/lib/log';
import { mixMode, type Mode } from '@/domain/state';
import { Effects } from './effects/Effects';
import { Playback } from './player/Playback';
import { PlayerStatus } from './player/PlayerStatus';
import { PowerButton } from './player/PowerButton';
import { usePlayer } from '../features/player/use-player';
import { PresetExport } from './presets/PresetExport';
import { PresetPicker } from './presets/PresetPicker/PresetPicker';
import type { ExportPreset } from '../features/presets/types';
import { usePresets } from '../features/presets/use-presets';
import { schemes, useScheme } from './appearance/use-scheme';
import { MenuItem, MenuLabel, PopupMenu } from './ui/PopupMenu';
import { PopupWindow, TitleBar, ToolbarButton } from './ui/PopupWindow';

const menuId = 'menu';
const saveShortcutKey = 's';
const saveShortcutLabel = saveShortcutKey.toUpperCase();
const presetAction = { save: 'save', delete: 'delete' } as const;
type PresetAction = (typeof presetAction)[keyof typeof presetAction];
const presetErrorMessage: Record<PresetAction, string> = {
  [presetAction.save]: 'Could not save presets.',
  [presetAction.delete]: 'Could not delete preset.',
};

export function App() {
  const player = usePlayer();
  const presets = usePresets(player.mix, player.tabId, player.readMix, player.editMix);
  const skin = useScheme();

  const menu = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const focusMenu = useRef(false);
  const [exportRows, setExportRows] = useState<ExportPreset[]>();
  const [saveAs, setSaveAs] = useState<{ mode: Mode; name: string; key: number }>();
  const [presetError, setPresetError] = useState<PresetAction>();

  const mode = player.mix.mode;
  const limited = mode === mixMode.limited;
  const available = player.tabId !== undefined && presets.ready;

  useLayoutEffect(() => {
    if (!exportRows && focusMenu.current) {
      focusMenu.current = false;
      menuButton.current?.focus();
    }
  }, [exportRows]);

  useLayoutEffect(() => {
    setSaveAs((current) => (current?.mode === mode ? current : undefined));
  }, [mode]);

  function updatePresets(action: PresetAction) {
    const operation = action === presetAction.save ? presets.save : presets.deletePreset;
    void operation().then(
      (success) => {
        if (success) setPresetError((current) => (current === action ? undefined : current));
      },
      (error: unknown) => {
        warn(presetErrorMessage[action], error);
        setPresetError(action);
      },
    );
  }

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== saveShortcutKey || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!exportRows && presets.view.unsavedValue !== undefined) updatePresets(presetAction.save);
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
      <PopupWindow id="popup-main" hidden={exportRows !== undefined}>
        <TitleBar
          actions={
            <>
              <ToolbarButton ref={menuButton} popoverTarget={menuId} aria-label="Menu" title="Menu">
                &#x2630;&#xfe0e;
              </ToolbarButton>
              <PowerButton
                limited={limited}
                enabled={player.mix.enabled}
                disabled={!available}
                toggle={() => player.editMix((mix) => ({ ...mix, enabled: !mix.enabled }))}
              />
            </>
          }
        >
          <h1>nightcorify.exe</h1>
        </TitleBar>

        <PopupMenu ref={menu} id={menuId}>
          <fieldset id="schemes" disabled={!skin.ready}>
            <MenuLabel as="legend">Skin</MenuLabel>
            {Object.entries(schemes).map(([id, name]) => (
              <MenuItem key={id} data-scheme={id} aria-pressed={skin.scheme === id} onClick={() => skin.choose(id)}>
                {name}
              </MenuItem>
            ))}
          </fieldset>
          <MenuLabel>Presets</MenuLabel>
          <MenuItem
            id={presetAction.save}
            aria-keyshortcuts={`Control+${saveShortcutLabel} Meta+${saveShortcutLabel}`}
            disabled={presets.view.unsavedValue === undefined}
            onClick={() => chooseMenuAction(() => updatePresets(presetAction.save))}
          >
            Save
          </MenuItem>
          <MenuItem
            id="save-as"
            disabled={!presets.canSaveAs}
            onClick={() =>
              chooseMenuAction(() => {
                const name = presets.editedName ?? '';
                setSaveAs((previous) => ({ mode, name, key: (previous?.key ?? 0) + 1 }));
              })
            }
          >
            Save as&hellip;
          </MenuItem>
          <MenuItem
            id="init"
            title="Reset playback controls and every effect"
            disabled={!presets.ready}
            onClick={() => chooseMenuAction(() => presets.choose('init'))}
          >
            Init settings
          </MenuItem>
          <MenuItem
            id={presetAction.delete}
            disabled={!presets.view.canDelete}
            onClick={() => chooseMenuAction(() => updatePresets(presetAction.delete))}
          >
            Delete preset
          </MenuItem>
          <hr className="my-0.5 border-shade" />
          <MenuItem
            id="open-preset-export"
            disabled={!presets.exportReady}
            onClick={() => chooseMenuAction(() => setExportRows(presets.exportRows()))}
          >
            Export presets&hellip;
          </MenuItem>
        </PopupMenu>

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
            available={available}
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
        <PlayerStatus
          player={player.player}
          unavailable={player.unavailable}
          presetError={presetError === undefined ? undefined : presetErrorMessage[presetError]}
          dismissPresetError={() => {
            menuButton.current?.focus();
            setPresetError(undefined);
          }}
        />
      </PopupWindow>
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
