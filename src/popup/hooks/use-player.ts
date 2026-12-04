import { useCallback, useEffect, useRef, useState } from 'react';
import { injectPlayerIntoActiveTab, sendCommandToPlayer } from '@/bridge/popup-client';
import { warn } from '@/lib/log';
import type { Settings } from '@/model/settings';
import { defaultMix, mixMode, type Mix, type PlayerState } from '@/model/state';
import { createMixSync } from '../lib/mix-sync';

const tabPollIntervalMs = 900;

type PlayerView = {
  mix: Mix;
  fullSettings: Settings;
  player?: PlayerState;
  tabId?: number;
  sampleRate?: number;
  unavailable?: boolean;
  notice?: string;
};

export type EditMix = (edit: (mix: Mix) => Mix) => void;

export function usePlayer() {
  const [view, setView] = useState<PlayerView>({ mix: defaultMix, fullSettings: defaultMix.settings });
  const syncRef = useRef<ReturnType<typeof createMixSync> | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = createMixSync({
      openTab: injectPlayerIntoActiveTab,
      sendCommand: sendCommandToPlayer,
      onMixChange: (mix) =>
        setView((current) => ({
          ...current,
          mix,
          fullSettings: mix.mode === mixMode.full ? mix.settings : current.fullSettings,
        })),
      onPlayerStatus: (player) =>
        setView((current) => ({
          ...current,
          player,
          tabId: sync.tabId,
          sampleRate: player.actual?.sampleRate ?? current.sampleRate,
          notice: undefined,
        })),
      onUnavailable(error) {
        clearInterval(timer);
        warn('Could not reach the tab player.', error);
        setView((current) => ({
          ...current,
          tabId: undefined,
          unavailable: true,
          notice: undefined,
        }));
      },
    });
    syncRef.current = sync;
    const stop = () => {
      clearInterval(timer);
      sync.stop();
    };
    void sync.connect().then((connected) => {
      if (connected && sync.tabId !== undefined) timer = setInterval(() => void sync.sync(), tabPollIntervalMs);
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
    if (!sync) return;
    const current = sync.mix;
    const next = edit(current);
    if (next !== current) sync.commit(next);
  }, []);
  const showNotice = useCallback((notice: string) => setView((current) => ({ ...current, notice })), []);
  return { ...view, readMix, editMix, showNotice };
}
