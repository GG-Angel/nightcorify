import * as v from 'valibot';
import { browser } from 'wxt/browser';
import type { PlayerState } from '@/mix/state';
import { ClipScopeSchema, PlayerStateSchema, type Command } from './protocol';

export async function injectPlayerIntoActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error('No active tab.');
  if (tab.url && !/^https?:\/\//.test(tab.url)) throw new Error('This is not a web page.');
  const target = { tabId: tab.id };
  const [probe] = await browser.scripting.executeScript({
    target,
    func: () => Reflect.has(globalThis, Symbol.for('nightcorify.player')),
  });
  if (probe?.result === true) return tab.id;
  const injectionResults = await browser.scripting.executeScript({ target, files: ['/player.js'] });
  if (!injectionResults.length || injectionResults.some((result) => 'error' in result && result.error !== undefined)) {
    throw new Error('Player injection failed.');
  }
  return tab.id;
}

export async function sendCommandToPlayer(tabId: number, command: Command): Promise<PlayerState> {
  const state: unknown = await browser.tabs.sendMessage(tabId, command, { frameId: 0 });
  const parsed = v.safeParse(PlayerStateSchema, state);
  if (!parsed.success) throw new Error('Invalid response from the tab player.');
  return parsed.output;
}

export async function readClipScope(tabId: number) {
  const response: unknown = await browser.tabs.sendMessage(tabId, { type: 'nightcorify:clip-scope' }, { frameId: 0 });
  const parsed = v.safeParse(ClipScopeSchema, response);
  if (!parsed.success) throw new Error('Invalid clip scope response from the tab player.');
  return parsed.output;
}
