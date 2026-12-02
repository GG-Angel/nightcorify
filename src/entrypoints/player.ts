import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { Player } from '@/effects/player';
import { processorPath } from '@/effects/processor-path';
import { CommandSchema } from '@/utils/settings';
import { warn } from '@/utils/log';

export default defineUnlistedScript(() => {
  const installed = Symbol.for('nightcorify.player');
  if (Reflect.has(globalThis, installed)) return;
  const player = new Player(new URL(processorPath, browser.runtime.getURL('/')).href);

  browser.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    if (sender.id !== browser.runtime.id) return;
    if (!v.is(CommandSchema, message)) {
      warn('Invalid player message.');
      return;
    }
    respond(message.type === 'nightcorify:set' ? player.setMix(message) : player.update());
  });
  Reflect.set(globalThis, installed, true);
});
