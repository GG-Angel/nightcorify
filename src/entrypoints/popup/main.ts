import { browser } from 'wxt/browser';
import { isPlayerState, limits, presets, type Command, type Mix, type PlayerState } from '../../settings';
import './style.css';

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
const buttons = [
  { button: find('nightcore', HTMLButtonElement), preset: presets.nightcore },
  { button: find('slowed', HTMLButtonElement), preset: presets.slowed },
  { button: find('reverb-mode', HTMLButtonElement), preset: presets.reverb },
];

const format = {
  speed: (speed: number) => `${speed.toFixed(2)}×`,
  pitch: (pitch: number) => `${pitch > 0 ? '+' : ''}${Number(pitch.toFixed(1))} st`,
  reverb: (reverb: number) => `${reverb}%`,
};

let mix: Mix = { enabled: false, settings: { ...presets.nightcore } };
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
  for (const { button, preset } of buttons) {
    button.setAttribute('aria-pressed', String(mix.enabled && keys.every((key) => mix.settings[key] === preset[key])));
  }
}

function showStatus(text: string, mode: 'off' | 'live' | 'notice') {
  if (status.value !== text) status.value = text;
  light.dataset.mode = mode;
}

function renderStatus({ phase, actual, settings }: PlayerState) {
  const playback = actual ? ` ${format.speed(actual.speed)} / ${format.pitch(actual.pitch)}.` : '';
  switch (phase) {
    case 'off': showStatus('Bypassed. Pick a preset or turn on FX.', 'off'); break;
    case 'waiting': showStatus('FX armed. Start audio or video in this tab.', 'notice'); break;
    case 'live':
      showStatus(actual && actual.speed !== settings.speed ? `Live. Player set to ${format.speed(actual.speed)}.` : 'Live on this tab.', 'live');
      break;
    case 'gesture': showStatus('Click the page once to unlock pitch and reverb.', 'notice'); break;
    case 'loading': showStatus('Loading the pitch processor…', 'notice'); break;
    case 'limited': showStatus(`Stream limits pitch and reverb.${playback}`, 'notice'); break;
    case 'pitch-error': showStatus(`Independent pitch unavailable.${playback}`, 'notice'); break;
    case 'audio-error': showStatus(`Audio effects unavailable for this player.${playback}`, 'notice'); break;
  }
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
    if (!isPlayerState(state)) throw new Error('Invalid response from the tab player.');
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
for (const { button, preset } of buttons) {
  button.addEventListener('click', () => commit({ enabled: true, settings: { ...preset } }));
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
