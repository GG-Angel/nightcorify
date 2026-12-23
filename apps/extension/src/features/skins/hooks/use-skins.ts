import { builtInSkins, cassetteSkin } from '@nightcorify/formats/skins/built-in-skins';
import type { Skin } from '@nightcorify/formats/skins/skin-types';
import { warn } from '@nightcorify/ui/lib/log';
import { useEffect, useState } from 'react';
import { loadActiveSkinId, loadCustomSkins, storeActiveSkinId, watchSkins } from '../skin-storage';
import { showSkinColors } from '../skin-theme';

export interface SkinCatalog {
  ready: boolean;
  failed: boolean;
  active: Skin;
  custom: readonly Skin[];
  choose: (id: string) => void;
}

interface StoredSkins {
  activeId: string;
  custom: readonly Skin[];
  failed: boolean;
}

async function loadCustomSkinsOrNothing(): Promise<Skin[] | undefined> {
  try {
    return await loadCustomSkins();
  } catch (error) {
    warn('Could not load custom skins.', error);
    return;
  }
}

async function loadSkins(): Promise<StoredSkins> {
  const [activeId, custom] = await Promise.all([loadActiveSkinId(), loadCustomSkinsOrNothing()]);
  return { activeId, custom: custom ?? [], failed: !custom };
}

export function useSkins(): SkinCatalog {
  const [stored, setStored] = useState<StoredSkins | undefined>();

  useEffect(() => {
    let active = true;
    function load() {
      void loadSkins().then(
        (loaded) => {
          if (active) {
            setStored(loaded);
          }
        },
        (error: unknown) => {
          warn('Could not load skin.', error);
          if (active) {
            setStored((current) => current ?? { activeId: cassetteSkin.id, custom: [], failed: true });
          }
        },
      );
    }
    load();
    const unwatch = watchSkins(load);
    return () => {
      active = false;
      unwatch();
    };
  }, []);

  const custom = stored?.custom ?? [];
  const active = [...builtInSkins, ...custom].find(({ id }) => id === stored?.activeId) ?? cassetteSkin;

  function choose(id: string) {
    setStored((current) => current && { ...current, activeId: id });
    void storeActiveSkinId(id).catch((error: unknown) => warn('Could not store skin.', error));
  }

  return { ready: stored !== undefined, failed: stored?.failed ?? false, active, custom, choose };
}

export function useExtensionSkin(): SkinCatalog {
  const skins = useSkins();
  const { colors } = skins.active;
  useEffect(() => showSkinColors(colors), [colors]);
  return skins;
}
