// The popup client injects the player into the active tab and validates its replies.

import type { PlayerState } from '@nightcorify/formats/domain/player-state';
import * as v from 'valibot';
import { browser } from 'wxt/browser';
import {
  ClipScopeSchema,
  type Command,
  PlayerStateSchema,
  playerMarkerKey,
  playerMessage,
} from '../player-message-protocol';

const playerScript = '/player.js';
const topFrame = { frameId: 0 };

export async function injectPlayerIntoActiveTab(): Promise<number> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) {
    throw new Error('No active tab.');
  }

  if (tab.url && !/^https?:\/\//.test(tab.url)) {
    throw new Error('This is not a web page.');
  }

  const target = { tabId: tab.id };
  const [probe] = await browser.scripting.executeScript({
    target,
    func: (key: string) => Reflect.has(globalThis, Symbol.for(key)),
    args: [playerMarkerKey],
  });
  if (probe?.result === true) {
    return tab.id;
  }

  const injectionResults = await browser.scripting.executeScript({ target, files: [playerScript] });
  if (!injectionResults.length || injectionResults.some((result) => 'error' in result && result.error !== undefined)) {
    throw new Error('Player injection failed.');
  }
  return tab.id;
}

export async function sendCommandToPlayer(tabId: number, command: Command): Promise<PlayerState> {
  const state: unknown = await browser.tabs.sendMessage(tabId, command, topFrame);
  const parsed = v.safeParse(PlayerStateSchema, state);
  if (!parsed.success) {
    throw new Error('Invalid response from the tab player.');
  }

  return parsed.output;
}

export async function readClipScope(
  tabId: number,
  unitId: string,
): Promise<{
  input: number[];
  output: number[];
} | null> {
  const request = { type: playerMessage.clipScope, unitId };
  const response: unknown = await browser.tabs.sendMessage(tabId, request, topFrame);
  const parsed = v.safeParse(ClipScopeSchema, response);
  if (!parsed.success) {
    throw new Error('Invalid clip scope response from the tab player.');
  }

  return parsed.output;
}
