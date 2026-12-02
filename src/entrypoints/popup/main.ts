import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { defaultMix, limits, PlayerStateSchema, presets, type Command, type Mix, type Phase, type PlayerState } from '../../settings';
import './style.css';
import './schemes.css';

function find<T extends HTMLElement>(id: string, kind: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof kind)) throw new Error(`Missing popup element: ${id}`);
  return element;
}

const controls = find('controls', HTMLFieldSetElement);
const power = find('power', HTMLButtonElement);
const powerState = find('power-state', HTMLSpanElement);
const status = find('status', HTMLOutputElement);
const light = find('status-light', HTMLSpanElement);
const keys = ['speed', 'pitch', 'reverb'] as const;
const sliders = keys.map((key) => ({
  key,
  input: find(key, HTMLInputElement),
  output: find(`${key}-value`, HTMLOutputElement),
}));
const presetName = find('preset-name', HTMLElement);
const presetNames = Object.keys(presets) as (keyof typeof presets)[];
const title = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
const tiles = presetNames.map((name) => {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'tile';
  tile.textContent = title(name);
  tile.addEventListener('click', () => commit({ enabled: true, settings: { ...presets[name] } }));
  find('all-presets', HTMLButtonElement).before(tile);
  return { name, tile };
});

const format = {
  speed: (speed: number) => `${speed.toFixed(2)}×`,
  pitch: (pitch: number) => `${pitch > 0 ? '+' : ''}${Number(pitch.toFixed(1))} st`,
  reverb: (reverb: number) => `${reverb}%`,
};

let mix: Mix = defaultMix;
let tabId: number | undefined;
let dirty = false;
let sending = false;

function renderMix() {
  power.setAttribute('aria-pressed', String(mix.enabled));
  powerState.textContent = mix.enabled ? 'ON' : 'OFF';
  for (const { key, input, output } of sliders) {
    input.value = String(mix.settings[key]);
    output.value = format[key](mix.settings[key]);
    input.setAttribute('aria-valuetext', output.value);
  }
  // Every setting counts, including tape, which has no slider.
  const settingKeys = Object.keys(limits) as (keyof typeof limits)[];
  const active = presetNames.find((name) => settingKeys.every((key) => mix.settings[key] === presets[name][key]));
  presetName.textContent = active ? title(active) : 'Custom';
  for (const { name, tile } of tiles) tile.setAttribute('aria-pressed', String(name === active));
}

function showStatus(text: string, mode: 'off' | 'live' | 'notice') {
  if (status.value !== text) status.value = text;
  light.dataset.mode = mode;
}

const statusText: Record<Phase, string> = {
  off: 'Bypassed. Pick a preset or turn on FX.',
  waiting: 'FX armed. Start audio or video in this tab.',
  live: 'Live on this tab.',
  gesture: 'Click the page once to unlock pitch and reverb.',
  loading: 'Loading the pitch processor…',
  limited: 'Stream limits pitch and reverb.',
  'pitch-error': 'Independent pitch unavailable.',
  'audio-error': 'Audio effects unavailable for this player.',
};

function renderStatus({ phase, actual, settings }: PlayerState) {
  let text = statusText[phase];
  if (actual && phase === 'live' && actual.speed !== settings.speed) {
    text = `Live. Player set to ${format.speed(actual.speed)}.`;
  } else if (actual && ['limited', 'pitch-error', 'audio-error'].includes(phase)) {
    text += ` ${format.speed(actual.speed)} / ${format.pitch(actual.pitch)}.`;
  }
  showStatus(text, phase === 'off' || phase === 'live' ? phase : 'notice');
}

function fail(error: unknown) {
  console.warn('[Nightcorify] Could not reach the tab player.', error);
  tabId = undefined;
  power.disabled = controls.disabled = true;
  showStatus('Cannot mix this tab. Open a media page and allow site access if asked.', 'notice');
}

async function sync() {
  if (tabId === undefined || sending) return;
  const command: Command = dirty ? { type: 'nightcorify:set', ...mix } : { type: 'nightcorify:get' };
  sending = true;
  dirty = false;
  try {
    const state: unknown = await browser.tabs.sendMessage(tabId, command, { frameId: 0 });
    if (!v.is(PlayerStateSchema, state)) throw new Error('Invalid response from the tab player.');
    if (!dirty) {
      mix = state;
      renderMix();
      renderStatus(state);
    }
  } catch (error) {
    fail(error);
  } finally {
    sending = false;
    if (dirty && tabId !== undefined) void sync();
  }
}

function commit(next: Mix) {
  mix = next;
  renderMix();
  dirty = true;
  void sync();
}

for (const { key, input } of sliders) {
  const { min, max, step } = limits[key];
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.addEventListener('input', () => {
    commit({ ...mix, settings: { ...mix.settings, [key]: input.valueAsNumber } });
  });
}

power.addEventListener('click', () => commit({ ...mix, enabled: !mix.enabled }));
renderMix();

async function connect() {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) throw new Error('No active tab.');
    if (tab.url && !/^https?:\/\//.test(tab.url)) throw new Error('This is not a web page.');
    const results = await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ['/player.js'] });
    if (!results.length || results.some((result) => 'error' in result && result.error !== undefined)) {
      throw new Error('Player injection failed.');
    }
    tabId = tab.id;
    await sync();
  } catch (error) {
    fail(error);
  }

  if (tabId !== undefined) {
    power.disabled = controls.disabled = false;
    window.setInterval(() => { void sync(); }, 900);
  }
}

await connect();
