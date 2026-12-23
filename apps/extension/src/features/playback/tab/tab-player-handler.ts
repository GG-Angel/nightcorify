// The tab handler installs the player once and dispatches valid extension messages to it.

import { warn } from '@nightcorify/ui/lib/log';
import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { MediaPlayer } from '@/features/playback/tab/media-element-player';
import { ClipScopeRequestSchema, CommandSchema, playerMarkerKey, playerMessage } from '../player-message-protocol';
import { siteMode } from './site-playback-mode-storage';

async function loadPlayer() {
  const { load, remember } = siteMode(location.origin);
  return new MediaPlayer(await load(), remember);
}

export function installPlayer(): void {
  const installed = Symbol.for(playerMarkerKey);
  if (Reflect.has(globalThis, installed)) {
    return;
  }

  const playerReady = loadPlayer();

  browser.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    if (sender.id !== browser.runtime.id) {
      return;
    }

    if (v.is(ClipScopeRequestSchema, message)) {
      void playerReady
        .then((player) => respond(player.readClipScope(message.unitId)))
        .catch((error: unknown) => {
          warn('Could not read the clip scope.', error);
          respond(undefined);
        });
      return true;
    }

    const parsed = v.safeParse(CommandSchema, message);
    if (!parsed.success) {
      warn('Invalid player message.');
      return;
    }

    const command = parsed.output;
    void playerReady
      .then((player) => respond(command.type === playerMessage.set ? player.setMix(command) : player.update()))
      .catch((error: unknown) => {
        warn('Could not update tab playback.', error);
        respond(undefined);
      });
    return true;
  });
  Reflect.set(globalThis, installed, true);
}
