import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { defaultMix, limits, PlayerStateSchema, presets, SettingsSchema, type Command, type Mix, type Phase, type PlayerState, type Settings } from '../../settings';
import './style.css';
import './schemes.css';

function find<T extends HTMLElement>(id: string, kind: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof kind)) throw new Error(`Missing popup element: ${id}`);
  return element;
}

const controls = find('controls', HTMLFieldSetElement);
const power = find('power', HTMLButtonElement);
const status = find('status', HTMLOutputElement);
const light = find('status-light', HTMLSpanElement);
const keys = ['speed', 'pitch', 'reverb', 'tape'] as const;
const sliders = keys.map((key) => ({
  key,
  input: find(key, HTMLInputElement),
  output: find(`${key}-value`, HTMLOutputElement),
}));
const effects = (['reverb', 'tape'] as const).map((key) => ({
  key,
  toggle: find(`${key}-on`, HTMLInputElement),
  summary: find(`${key}-summary`, HTMLElement),
}));
const picker = find('preset', HTMLSelectElement);
const mineGroup = find('mine', HTMLOptGroupElement);
const saveButton = find('save', HTMLButtonElement);
const saveRow = find('save-row', HTMLDivElement);
const saveForm = find('save-form', HTMLFormElement);
const saveName = find('save-name', HTMLInputElement);
const deleteButton = find('delete', HTMLButtonElement);
const menu = find('menu', HTMLDivElement);
const schemeButtons = [...find('schemes', HTMLFieldSetElement).querySelectorAll('button')];

const settingKeys = Object.keys(limits) as (keyof typeof limits)[];
// Every setting counts, including ones a preset leaves at zero.
const same = (a: Settings | undefined, b: Settings) => a !== undefined && settingKeys.every((key) => a[key] === b[key]);
const title = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
find('builtin', HTMLOptGroupElement).append(...Object.keys(presets).map((name) => new Option(title(name), `b:${name}`)));

const stored = await browser.storage.local.get(['presets', 'scheme']).catch(() => ({} as Record<string, unknown>));
const MineSchema = v.record(v.pipe(v.string(), v.maxLength(24)), SettingsSchema);
let mine: Record<string, Settings> = v.is(MineSchema, stored.presets) ? stored.presets : {};
// The user preset that Save overwrites: the last one picked or saved.
let editing: string | undefined;

function presetOptions() {
  return [
    ...Object.entries(presets).map(([name, settings]) => ({ value: `b:${name}`, settings })),
    ...Object.entries(mine).map(([name, settings]) => ({ value: `m:${name}`, settings })),
  ];
}

function activePreset(settings: Settings) {
  if (editing !== undefined && same(mine[editing], settings)) return `m:${editing}`;
  return presetOptions().find((option) => same(option.settings, settings))?.value;
}

function renderMine() {
  mineGroup.replaceChildren(...Object.keys(mine).map((name) => new Option(name, `m:${name}`)));
  mineGroup.hidden = !mineGroup.childElementCount;
}

function setScheme(scheme: string) {
  if (scheme) document.documentElement.dataset.scheme = scheme;
  else delete document.documentElement.dataset.scheme;
  for (const button of schemeButtons) button.setAttribute('aria-pressed', String(button.dataset.scheme === scheme));
}

const format = {
  speed: (speed: number) => `${speed.toFixed(2)}×`,
  pitch: (pitch: number) => `${pitch > 0 ? '+' : ''}${Number(pitch.toFixed(1))} st`,
  reverb: (reverb: number) => `${reverb}%`,
  tape: (tape: number) => `${tape}%`,
};

let mix: Mix = defaultMix;
let tabId: number | undefined;
let dirty = false;
let sending = false;

function renderMix() {
  power.setAttribute('aria-pressed', String(mix.enabled));
  for (const { key, input, output } of sliders) {
    input.value = String(mix.settings[key]);
    output.value = format[key](mix.settings[key]);
    input.setAttribute('aria-valuetext', output.value);
  }
  for (const { key, toggle, summary } of effects) {
    toggle.checked = mix.settings[key] > 0;
    summary.textContent = toggle.checked ? format[key](mix.settings[key]) : 'off';
  }
  renderPicker();
}

function renderPicker() {
  const active = activePreset(mix.settings);
  // A reopened popup only knows the tab's settings, so a matching user preset becomes the one Save edits.
  if (editing === undefined && active?.startsWith('m:')) editing = active.slice(2);
  // A user preset with unsaved changes stays selected and marked, since Save still writes to it.
  const modified = editing !== undefined && !same(mine[editing], mix.settings);
  // Write only real changes: touching the list during a poll refreshes an open dropdown and can swallow the pick.
  for (const option of mineGroup.children) {
    if (!(option instanceof HTMLOptionElement)) continue;
    const text = option.value.slice(2) + (modified && option.value === `m:${editing}` ? ' *' : '');
    if (option.text !== text) option.text = text;
  }
  const value = modified ? `m:${editing}` : active ?? '';
  if (picker.value !== value) picker.value = value;
  saveButton.disabled = !modified;
  deleteButton.disabled = editing === undefined;
}

function showStatus(text: string, mode: 'off' | 'live' | 'notice') {
  if (status.value !== text) status.value = text;
  light.dataset.mode = mode;
}

const statusText: Record<Phase, string> = {
  off: 'Bypassed. Pick a preset or press power.',
  waiting: 'Effects armed. Start audio or video in this tab.',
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

// shortcut: the level an effect returns to lives only in this popup session; persist it if users miss it.
const lastLevel: Partial<Settings> = {};
for (const { key, toggle } of effects) {
  toggle.addEventListener('change', () => {
    if (!toggle.checked) lastLevel[key] = mix.settings[key];
    commit({ ...mix, settings: { ...mix.settings, [key]: toggle.checked ? lastLevel[key] ?? 30 : 0 } });
  });
}

function pick(value: string) {
  const option = presetOptions().find((candidate) => candidate.value === value);
  if (!option) return;
  editing = value.startsWith('m:') ? value.slice(2) : undefined;
  commit({ enabled: true, settings: { ...option.settings } });
}

picker.addEventListener('change', () => pick(picker.value));
for (const [id, step] of [['prev', -1], ['next', 1]] as const) {
  find(id, HTMLButtonElement).addEventListener('click', () => {
    const options = presetOptions();
    const index = options.findIndex((option) => option.value === picker.value);
    // From Custom (-1), ▶ lands on the first preset and ◀ wraps from 0 to the last.
    const from = index < 0 && step < 0 ? 0 : index;
    pick(options[(from + step + options.length) % options.length]?.value ?? '');
  });
}

async function storeMine(next: Record<string, Settings>) {
  mine = next;
  renderMine();
  renderMix();
  try {
    await browser.storage.local.set({ presets: mine });
  } catch (error) {
    console.warn('[Nightcorify] Could not store presets.', error);
    showStatus('Could not save presets.', 'notice');
  }
}

function showSaveForm(open: boolean) {
  saveForm.hidden = !open;
  saveRow.hidden = open;
  if (open) {
    saveName.value = editing ?? '';
    saveName.select();
  }
}

saveButton.addEventListener('click', () => {
  if (editing !== undefined) void storeMine({ ...mine, [editing]: { ...mix.settings } });
});
find('save-as', HTMLButtonElement).addEventListener('click', () => showSaveForm(true));
find('save-cancel', HTMLButtonElement).addEventListener('click', () => showSaveForm(false));
saveForm.addEventListener('keydown', (event) => { if (event.key === 'Escape') showSaveForm(false); });
saveForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = saveName.value.trim();
  if (!name) return;
  editing = name;
  showSaveForm(false);
  void storeMine({ ...mine, [name]: { ...mix.settings } });
});

deleteButton.addEventListener('click', () => {
  if (editing === undefined) return;
  const { [editing]: _deleted, ...rest } = mine;
  editing = undefined;
  menu.hidePopover();
  void storeMine(rest);
});

for (const button of schemeButtons) {
  button.addEventListener('click', () => {
    const scheme = button.dataset.scheme ?? '';
    setScheme(scheme);
    void browser.storage.local.set({ scheme }).catch((error: unknown) => console.warn('[Nightcorify] Could not store skin.', error));
  });
}

power.addEventListener('click', () => commit({ ...mix, enabled: !mix.enabled }));
setScheme(schemeButtons.some((button) => button.dataset.scheme === stored.scheme) ? String(stored.scheme) : '');
renderMine();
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
