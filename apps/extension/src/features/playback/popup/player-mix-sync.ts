import { limitedSettingsMatch, settingsMatch } from '@nightcorify/formats/domain/mix-settings';
import { type Mix, mixMode, type PlayerState } from '@nightcorify/formats/domain/player-state';
import { type Command, playerMessage } from '@/features/playback/player-message-protocol';
import { defaultMix } from '../default-player-mix';

interface MixSyncOptions {
  openTab: () => Promise<number>;
  sendCommand: (tabId: number, command: Command) => Promise<PlayerState>;
  onEdit: (mix: Mix) => void;
  onPlayerState: (state: PlayerState) => void;
  onUnavailable: (error: unknown) => void;
}

export interface MixSync {
  readonly tabId: number | undefined;
  readonly mix: Mix;
  connect: () => Promise<boolean>;
  stop: () => void;
  sync: () => Promise<void>;
  commit: (nextMix: Mix) => void;
}

function playerStatesMatch(a: PlayerState, b: PlayerState): boolean {
  if (
    a.enabled !== b.enabled ||
    a.userPresetId !== b.userPresetId ||
    a.phase !== b.phase ||
    a.actual?.speed !== b.actual?.speed ||
    a.actual?.sampleRate !== b.actual?.sampleRate
  ) {
    return false;
  }

  return a.mode === mixMode.full
    ? b.mode === mixMode.full && settingsMatch(a.settings, b.settings)
    : b.mode === mixMode.limited && limitedSettingsMatch(a.settings, b.settings);
}

export function createMixSync({ openTab, sendCommand, onEdit, onPlayerState, onUnavailable }: MixSyncOptions): MixSync {
  let mix: Mix = defaultMix;
  let confirmed: PlayerState | undefined;
  let tabId: number | undefined;
  let hasUnsentChanges = false;
  let isRequestInFlight = false;
  let stopped = false;

  function markUnavailable(error: unknown) {
    tabId = undefined;
    onUnavailable(error);
  }

  function shouldPublish(command: Command, tabState: PlayerState) {
    return command.type === playerMessage.set || !confirmed || !playerStatesMatch(confirmed, tabState);
  }

  function handleReply(command: Command, tabState: PlayerState) {
    if (hasUnsentChanges) {
      void sync();
    } else if (shouldPublish(command, tabState)) {
      confirmed = tabState;
      mix = tabState;
      onPlayerState(tabState);
    }
  }

  async function sync() {
    if (tabId === undefined || isRequestInFlight) {
      return;
    }

    const command: Command = hasUnsentChanges ? { type: playerMessage.set, ...mix } : { type: playerMessage.get };
    isRequestInFlight = true;
    hasUnsentChanges = false;

    let tabState: PlayerState;
    try {
      tabState = await sendCommand(tabId, command);
    } catch (error) {
      if (!stopped) {
        markUnavailable(error);
      }

      return;
    } finally {
      isRequestInFlight = false;
    }

    if (!stopped) {
      handleReply(command, tabState);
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
      if (stopped) {
        return false;
      }

      try {
        const openedTab = await openTab();
        if (stopped) {
          return false;
        }

        tabId = openedTab;
      } catch (error) {
        if (!stopped) {
          markUnavailable(error);
        }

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
      if (stopped) {
        return;
      }

      mix = nextMix;
      hasUnsentChanges = true;
      onEdit(mix);
      void sync();
    },
  };
}
