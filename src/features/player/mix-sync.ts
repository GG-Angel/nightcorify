import { defaultMix, type Mix, type PlayerState } from '@/domain/state';
import { playerMessage, type Command } from '@/extension/protocol';

type MixSyncOptions = {
  openTab: () => Promise<number>;
  sendCommand: (tabId: number, command: Command) => Promise<PlayerState>;
  onMixChange: (mix: Mix) => void;
  onPlayerStatus: (state: PlayerState) => void;
  onUnavailable: (error: unknown) => void;
};

export function createMixSync({ openTab, sendCommand, onMixChange, onPlayerStatus, onUnavailable }: MixSyncOptions) {
  let mix: Mix = defaultMix;
  let tabId: number | undefined;
  let hasUnsentChanges = false;
  let isRequestInFlight = false;
  let stopped = false;

  function markUnavailable(error: unknown) {
    tabId = undefined;
    onUnavailable(error);
  }

  async function sync() {
    if (tabId === undefined || isRequestInFlight) return;

    const command: Command = hasUnsentChanges ? { type: playerMessage.set, ...mix } : { type: playerMessage.get };
    isRequestInFlight = true;
    hasUnsentChanges = false;

    let tabState: PlayerState;
    try {
      tabState = await sendCommand(tabId, command);
    } catch (error) {
      if (!stopped) markUnavailable(error);
      return;
    } finally {
      isRequestInFlight = false;
    }

    if (stopped) return;
    if (hasUnsentChanges) {
      void sync();
    } else {
      mix = tabState;
      onMixChange(mix);
      onPlayerStatus(tabState);
    }
  }

  return {
    get tabId() {
      return tabId;
    },
    get mix() {
      return mix;
    },
    async connect() {
      if (stopped) return false;
      try {
        const openedTab = await openTab();
        if (stopped) return false;
        tabId = openedTab;
      } catch (error) {
        if (!stopped) markUnavailable(error);
        return false;
      }
      await sync();
      return tabId !== undefined;
    },
    stop() {
      stopped = true;
      tabId = undefined;
    },
    sync,
    commit(nextMix: Mix) {
      if (stopped) return;
      mix = nextMix;
      hasUnsentChanges = true;
      onMixChange(mix);
      void sync();
    },
  };
}
