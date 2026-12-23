import type { Settings } from '@nightcorify/formats/domain/mix-settings';
import { type EditMix, type Mix, mixMode, type PlayerState } from '@nightcorify/formats/domain/player-state';
import { warn } from '@nightcorify/ui/lib/log';
import { useCallback, useEffect, useRef, useState } from 'react';
import { injectPlayerIntoActiveTab, sendCommandToPlayer } from '@/features/playback/popup/popup-player-client';
import { defaultMix } from '../default-player-mix';
import { createMixSync, type MixSync } from '../popup/player-mix-sync';

const tabPollIntervalMs = 900;

interface PlayerView {
  mix: Mix;
  fullSettings: Settings;
  player?: PlayerState | undefined;
  tabId?: number | undefined;
  sampleRate?: number | undefined;
  unavailable?: boolean | undefined;
}

export interface TabPlayer extends PlayerView {
  readMix: () => Mix;
  editMix: EditMix;
}

export function useTabPlayer(): TabPlayer {
  const [view, setView] = useState<PlayerView>({ mix: defaultMix, fullSettings: defaultMix.settings });
  const syncRef = useRef<MixSync | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = createMixSync({
      openTab: injectPlayerIntoActiveTab,
      sendCommand: sendCommandToPlayer,
      onEdit: (mix) =>
        setView((current) => ({
          ...current,
          mix,
          fullSettings: mix.mode === mixMode.full ? mix.settings : current.fullSettings,
        })),
      onPlayerState: (player) =>
        setView((current) => ({
          ...current,
          mix: player,
          fullSettings: player.mode === mixMode.full ? player.settings : current.fullSettings,
          player,
          tabId: sync.tabId,
          sampleRate: player.actual?.sampleRate ?? current.sampleRate,
        })),
      onUnavailable(error) {
        clearInterval(timer);
        warn('Could not reach the tab player.', error);
        setView((current) => ({
          ...current,
          tabId: undefined,
          unavailable: true,
        }));
      },
    });
    syncRef.current = sync;
    const stop = () => {
      clearInterval(timer);
      sync.stop();
    };
    void sync.connect().then((connected) => {
      if (connected && sync.tabId !== undefined) {
        timer = setInterval(() => void sync.sync(), tabPollIntervalMs);
      }
    });
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      stop();
      syncRef.current = null;
    };
  }, []);

  const readMix = useCallback(() => syncRef.current?.mix ?? defaultMix, []);
  const editMix: EditMix = useCallback((edit) => {
    const sync = syncRef.current;
    if (!sync) {
      return;
    }

    const current = sync.mix;
    const next = edit(current);
    if (next !== current) {
      sync.commit(next);
    }
  }, []);
  return { ...view, readMix, editMix };
}
