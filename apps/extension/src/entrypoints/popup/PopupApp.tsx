import { type Mode, mixMode } from '@nightcorify/formats/domain/player-state';
import { builtInSkins } from '@nightcorify/formats/skins/built-in-skins';
import { AppWindow } from '@nightcorify/ui/components/AppWindow';
import { Button } from '@nightcorify/ui/components/Button';
import { MenuItem } from '@nightcorify/ui/components/MenuItem';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { TitleBar } from '@nightcorify/ui/components/TitleBar';
import { warn } from '@nightcorify/ui/lib/log';
import { type JSX, useEffect, useEffectEvent, useRef, useState } from 'react';
import { openOptionsPage } from '@/extension/open-options-page';
import { EffectRack } from '@/features/effects/components/EffectRack';
import { PlaybackControls } from '@/features/playback/components/PlaybackControls';
import { PlayerPowerButton } from '@/features/playback/components/PlayerPowerButton';
import { PlayerStatus } from '@/features/playback/components/PlayerStatus';
import { useTabPlayer } from '@/features/playback/hooks/use-tab-player';
import { PresetPicker } from '@/features/presets/components/picker/PresetPicker';
import { usePresetPicker } from '@/features/presets/hooks/use-preset-picker';
import { SkinBanner } from '@/features/skins/components/SkinBanner';
import { useSkinImageUrl } from '@/features/skins/hooks/use-skin-image';
import { useExtensionSkin } from '@/features/skins/hooks/use-skins';
import { MenuLabel } from './MenuLabel';
import { PopupMenu } from './PopupMenu';

const menuId = 'menu';
const saveShortcutKey = 's';
const saveShortcutLabel = saveShortcutKey.toUpperCase();
const presetAction = { save: 'save', delete: 'delete' } as const;
type PresetAction = (typeof presetAction)[keyof typeof presetAction];
const presetErrorMessage: Record<PresetAction, string> = {
  [presetAction.save]: 'Couldn’t save preset. Try again.',
  [presetAction.delete]: 'Couldn’t delete preset. Try again.',
};

export function PopupApp(): JSX.Element {
  const player = useTabPlayer();
  const presets = usePresetPicker(player.mix, player.tabId, player.readMix, player.editMix);
  const skin = useExtensionSkin();
  const bannerUrl = useSkinImageUrl(skin.active.banner);

  const menu = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [saveAs, setSaveAs] = useState<{ mode: Mode; name: string; key: number } | undefined>();
  const [presetError, setPresetError] = useState<PresetAction>();

  const mode = player.mix.mode;
  const limited = mode === mixMode.limited;
  const available = player.tabId !== undefined && presets.ready;

  if (saveAs && saveAs.mode !== mode) {
    setSaveAs(undefined);
  }

  function updatePresets(action: PresetAction) {
    const operation = action === presetAction.save ? presets.save : presets.deletePreset;
    void operation().then(
      (success) => {
        if (success) {
          setPresetError((current) => (current === action ? undefined : current));
        }
      },
      (error: unknown) => {
        warn(presetErrorMessage[action], error);
        setPresetError(action);
      },
    );
  }

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== saveShortcutKey || !(event.ctrlKey || event.metaKey)) {
      return;
    }

    event.preventDefault();
    if (presets.view.unsavedValue !== undefined) {
      updatePresets(presetAction.save);
    }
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
    <AppWindow id="popup-main">
      <TitleBar
        actions={
          <>
            <Button ref={menuButton} size="icon" popoverTarget={menuId} aria-label="Menu" title="Menu">
              <PixelIcon name="menu" />
            </Button>
            <PlayerPowerButton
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
        <fieldset id="skins" disabled={!skin.ready}>
          <MenuLabel as="legend">Skin</MenuLabel>
          {builtInSkins.map(({ id, name }) => (
            <MenuItem key={id} title={name} aria-pressed={skin.active.id === id} onClick={() => skin.choose(id)}>
              {name}
            </MenuItem>
          ))}
        </fieldset>
        <MenuLabel>Presets</MenuLabel>
        <MenuItem
          id={presetAction.save}
          icon="save"
          aria-keyshortcuts={`Control+${saveShortcutLabel} Meta+${saveShortcutLabel}`}
          disabled={presets.view.unsavedValue === undefined}
          onClick={() => chooseMenuAction(() => updatePresets(presetAction.save))}
        >
          Save
        </MenuItem>
        <MenuItem
          id="save-as"
          icon="saveAs"
          disabled={!presets.canSaveAs}
          onClick={() =>
            chooseMenuAction(() => {
              const name = presets.editedName ?? '';
              setSaveAs((previous) => ({ mode, name, key: (previous?.key ?? 0) + 1 }));
            })
          }
        >
          Save as…
        </MenuItem>
        <MenuItem
          id="init"
          icon="init"
          title="Reset playback controls and every effect"
          disabled={!presets.ready}
          onClick={() => chooseMenuAction(() => presets.choose('init'))}
        >
          Init preset
        </MenuItem>
        <MenuItem
          id={presetAction.delete}
          icon="delete"
          disabled={!presets.view.canDelete}
          onClick={() => chooseMenuAction(() => updatePresets(presetAction.delete))}
        >
          Delete preset
        </MenuItem>
        <hr className="border-shade my-1" />
        <MenuItem
          id="open-settings"
          icon="openTab"
          onClick={() =>
            chooseMenuAction(
              () => void openOptionsPage().catch((error: unknown) => warn('Could not open settings.', error)),
            )
          }
        >
          Open settings…
        </MenuItem>
      </PopupMenu>

      <fieldset id="controls" className="min-w-0" disabled={!available}>
        <legend className="sr-only">Media effects</legend>
        <SkinBanner url={bannerUrl} position={skin.active.bannerPosition} />
        <PresetPicker
          presets={presets}
          available={available}
          saveAs={saveAs?.mode === mode ? saveAs : undefined}
          closeSaveAs={() => {
            if (player.readMix().mode !== saveAs?.mode) {
              return false;
            }

            setSaveAs((current) => (current === saveAs ? undefined : current));
            return true;
          }}
        />
        <PlaybackControls mix={player.mix} player={player.player} editMix={player.editMix} />
        <EffectRack
          settings={player.fullSettings}
          hidden={limited}
          disabled={!available}
          tabId={limited || !player.mix.enabled ? undefined : player.tabId}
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
    </AppWindow>
  );
}
