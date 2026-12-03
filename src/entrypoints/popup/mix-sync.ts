import { defaultMix, defaultPitch, type Command, type Mix, type PitchEdit, type PlayerState } from '@/utils/settings';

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
  let pendingPitch: PitchEdit | undefined;
  let method: NonNullable<PitchEdit['method']> = defaultPitch.method;
  let isRequestInFlight = false;

  function markUnavailable(error: unknown) {
    tabId = undefined;
    onUnavailable(error);
  }

  async function sync() {
    if (tabId === undefined || isRequestInFlight) return;
    const command: Command = hasUnsentChanges
      ? { type: 'nightcorify:set', ...mix, pitchEdit: pendingPitch }
      : { type: 'nightcorify:get' };
    isRequestInFlight = true;
    hasUnsentChanges = false;
    pendingPitch = undefined;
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
      method = tabState.pitch?.method ?? defaultPitch.method;
      onMixChange(mix);
      onPlayerStatus(tabState);
    }
  }

  return {
    get mix() {
      return mix;
    },
    get method() {
      return method;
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
    commit(nextMix: Mix, pitchEdit?: PitchEdit) {
      mix = nextMix;
      hasUnsentChanges = true;
      if (pitchEdit) pendingPitch = { ...pendingPitch, ...pitchEdit };
      method = pitchEdit?.method ?? method;
      onMixChange(mix);
      void sync();
    },
  };
}
