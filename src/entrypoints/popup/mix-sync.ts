import { defaultMix, type Command, type Mix, type PitchMethod, type PlayerState } from '@/utils/settings';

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
  let pendingMethod: PitchMethod | undefined;
  let isRequestInFlight = false;

  function markUnavailable(error: unknown) {
    tabId = undefined;
    onUnavailable(error);
  }

  async function sync() {
    if (tabId === undefined || isRequestInFlight) return;
    const command: Command = hasUnsentChanges
      ? { type: 'nightcorify:set', ...mix, pitchMethod: pendingMethod }
      : { type: 'nightcorify:get' };
    isRequestInFlight = true;
    hasUnsentChanges = false;
    pendingMethod = undefined;
    let tabState: PlayerState;
    try {
      tabState = await sendCommand(tabId, command);
    } catch (error) {
      markUnavailable(error);
      return;
    } finally {
      isRequestInFlight = false;
    }

    if (hasUnsentChanges) {
      void sync();
    } else {
      mix = tabState;
      onMixChange(mix);
      onPlayerStatus(tabState);
    }
  }

  return {
    get mix() {
      return mix;
    },
    async connect() {
      try {
        tabId = await openTab();
      } catch (error) {
        markUnavailable(error);
        return false;
      }
      await sync();
      return tabId !== undefined;
    },
    sync,
    commit(nextMix: Mix, pitchMethod?: PitchMethod) {
      mix = nextMix;
      hasUnsentChanges = true;
      pendingMethod = pitchMethod ?? pendingMethod;
      onMixChange(mix);
      void sync();
    },
  };
}
