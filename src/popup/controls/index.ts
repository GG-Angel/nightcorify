import { effectBypass, effectId, isEffectOn, type Effect, type SettingKey, type Settings } from '@/model/settings';
import { mixMode, type Mix } from '@/model/state';
import { semitonesPerOctave } from '@/lib/units';
import {
  effectChain,
  effectsHeading,
  effectUnits,
  mixControls,
  powerButton,
  preservePitchInput,
  resultingPitch,
  sliders,
} from './control-elements';
import { bindEffectOrder, renderEffectOrder } from './effect-order';
import { formatSetting, summarizeEffect } from './format';

const firstTurnedOnSettings: Record<keyof typeof effectBypass, Partial<Settings>> = {
  reverb: { reverb: 30 },
  tape: { tapeTone: 10.7, tapeWow: 30 },
  distortion: { distortionMix: 35 },
  pitch: { pitchShift: 3 },
};

export function bindControls(readMix: () => Mix, commit: (mix: Mix) => void) {
  for (const { key, input, scale } of sliders) {
    const { min, max, step, toSetting } = scale;
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);

    input.addEventListener('input', () => {
      const mix = readMix();
      const value = toSetting(input.valueAsNumber);
      if (mix.mode === mixMode.full) commit({ ...mix, settings: { ...mix.settings, [key]: value } });
      else if (key === 'speed') commit({ ...mix, settings: { ...mix.settings, speed: value } });
    });
  }

  preservePitchInput.addEventListener('change', () => {
    const mix = { ...readMix() };
    mix.settings = { ...mix.settings, preservePitch: preservePitchInput.checked };
    commit(mix);
  });

  const settingsBeforeTurnedOff: Partial<Record<Effect, Partial<Settings>>> = {};
  for (const { effect, toggle } of effectUnits) {
    toggle.addEventListener('change', () => {
      const mix = readMix();
      if (mix.mode !== mixMode.full) return;

      if (effect === effectId.eq) {
        commit({ ...mix, settings: { ...mix.settings, eq: { ...mix.settings.eq, enabled: toggle.checked } } });
        return;
      }
      if (effect === effectId.clipper) {
        commit({ ...mix, settings: { ...mix.settings, clipperEnabled: toggle.checked } });
        return;
      }

      const bypass: Partial<Settings> = effectBypass[effect];
      if (!toggle.checked) {
        const keys = Object.keys(bypass) as SettingKey[];
        settingsBeforeTurnedOff[effect] = Object.fromEntries(keys.map((key) => [key, mix.settings[key]]));
      }
      const effectSettings = toggle.checked
        ? (settingsBeforeTurnedOff[effect] ?? firstTurnedOnSettings[effect])
        : bypass;
      commit({ ...mix, settings: { ...mix.settings, ...effectSettings } });
    });
  }

  bindEffectOrder(readMix, commit);
  powerButton.addEventListener('click', () => {
    const mix = readMix();
    commit({ ...mix, enabled: !mix.enabled });
  });
}

export function setControlsAvailable(available: boolean) {
  powerButton.disabled = mixControls.disabled = !available;
}

export function renderResultingPitch(speed: number, preservePitch: boolean) {
  const semitones = preservePitch || speed <= 0 ? 0 : Number((semitonesPerOctave * Math.log2(speed)).toFixed(1));
  resultingPitch.value = formatSetting.pitchShift(semitones);
}

export function renderControls(mix: Mix) {
  const limited = mix.mode === mixMode.limited;
  effectsHeading.hidden = effectChain.hidden = limited;

  powerButton.setAttribute('aria-pressed', String(mix.enabled));
  const powerLabel = limited ? 'Playback controls' : 'Effects';
  powerButton.setAttribute('aria-label', powerLabel);
  powerButton.title = powerLabel;

  for (const { key, input, output, scale } of sliders) {
    if (mix.mode === mixMode.limited && key !== 'speed') continue;
    const value = mix.mode === mixMode.full ? mix.settings[key] : mix.settings.speed;
    input.value = String(scale.toPosition(value));
    output.value = formatSetting[key](value);
    input.setAttribute('aria-valuetext', output.value);
  }

  if (mix.mode === mixMode.full) {
    for (const { effect, toggle, summary } of effectUnits) {
      toggle.checked = isEffectOn(effect, mix.settings);
      summary.textContent = toggle.checked ? summarizeEffect(effect, mix.settings) : 'off';
    }
    renderEffectOrder(mix.settings.chain);
  }

  preservePitchInput.checked = mix.settings.preservePitch;
  renderResultingPitch(mix.settings.speed, mix.settings.preservePitch);
}
