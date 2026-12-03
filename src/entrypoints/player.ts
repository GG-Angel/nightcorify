import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { Player } from '@/effects/player';
import { processorPath } from '@/effects/processor-path';
import { CommandSchema, type Mode } from '@/utils/settings';
import { warn } from '@/utils/log';

async function loadPlayer() {
  const key = `limitedOrigin:${location.origin}`;
  let mode: Mode = 'full';
  try {
    const stored = await browser.storage.local.get(key);
    if (stored[key] === true) mode = 'limited';
  } catch (error) {
    warn('Could not load the site playback mode.', error);
  }
  return new Player(new URL(processorPath, browser.runtime.getURL('/')).href, mode, (nextMode) => {
    const write =
      nextMode === 'limited' ? browser.storage.local.set({ [key]: true }) : browser.storage.local.remove(key);
    void write.catch((error: unknown) => warn('Could not remember the site playback mode.', error));
  });
}

export default defineUnlistedScript(() => {
  const installed = Symbol.for('nightcorify.player');
  if (Reflect.has(globalThis, installed)) return;
  const playerReady = loadPlayer();

  browser.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    if (sender.id !== browser.runtime.id) return;
    if (!v.is(CommandSchema, message)) {
      warn('Invalid player message.');
      return;
    }
    void playerReady
      .then((player) =>
        respond(message.type === 'nightcorify:set' ? player.setMix(message, message.pitchMethod) : player.update()),
      )
      .catch((error: unknown) => {
        warn('Could not update tab playback.', error);
        respond(undefined);
      });
    return true;
  });
  Reflect.set(globalThis, installed, true);
});
