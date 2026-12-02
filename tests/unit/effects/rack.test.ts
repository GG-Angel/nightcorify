import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initSettings, type Settings } from '@/utils/settings';
import { warn } from '@/utils/log';
import {
  fakeAudio,
  FakeAudioContext,
  FakeAudioWorkletNode,
  FakeBiquadFilterNode,
  FakeConvolverNode,
  FakeDelayNode,
  FakeGainNode,
  FakeNode,
  FakeOscillatorNode,
  fakeWebAudioGlobals,
  nodesOfType,
  stagesBetween,
} from './fake-web-audio';
import { AudioRack } from '@/effects/rack';

vi.mock('@/utils/log', () => ({ warn: vi.fn() }));

const processorUrl = 'chrome-extension://nightcorify/effect-processors.js';
const reverbOn = { reverb: 30 };
const tapeOn = { tapeTone: 10, tapeWow: 50 };
const delayOn = { delay: 40 };
const allOn = { ...reverbOn, ...tapeOn, ...delayOn };

const mix = (overrides: Partial<Settings> = {}): Settings => ({ ...initSettings, ...overrides });
const newMedia = () => ({}) as HTMLMediaElement;

function setUp() {
  const refresh = vi.fn();
  const rack = new AudioRack(processorUrl, refresh);
  const context = FakeAudioContext.latest();
  const sourceOf = (media: HTMLMediaElement) => {
    const source = context.sources.get(media);
    if (!source) throw new Error('The media has no source node.');
    return source;
  };
  const stagesOf = (media: HTMLMediaElement) => stagesBetween(sourceOf(media), context.destination);
  const only = <T extends FakeNode>(media: HTMLMediaElement, type: new (...args: never[]) => T) => {
    const [node, ...others] = nodesOfType(sourceOf(media), type);
    if (!node || others.length) throw new Error(`Expected one ${type.name} in the route.`);
    return node;
  };
  return { rack, refresh, context, sourceOf, stagesOf, only };
}

const flushPromises = () => new Promise<void>((resolve) => setTimeout(resolve));

function outputsOf(node: FakeNode) {
  return [...node.outputs];
}

function wetDryGainsAround(effect: FakeNode, input: FakeNode) {
  const [wet] = outputsOf(effect).filter((node) => node instanceof FakeGainNode);
  const [dry] = outputsOf(input).filter((node) => node instanceof FakeGainNode);
  if (!(wet instanceof FakeGainNode) || !(dry instanceof FakeGainNode)) throw new Error('Missing wet/dry gains.');
  return { wet, dry };
}

beforeEach(() => {
  FakeAudioContext.reset();
  for (const [name, value] of Object.entries(fakeWebAudioGlobals)) vi.stubGlobal(name, value);
  vi.mocked(warn).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('phases', () => {
  it('passes the signal through untouched when every effect is off and pitch is linked', () => {
    const { rack, context } = setUp();
    expect(rack.apply(newMedia(), 1.26, null, mix())).toBe('live');
    expect(context.sources.size).toBe(0);
  });

  it('asks for a page gesture before it routes audio through a suspended context', () => {
    fakeAudio.initialState = 'suspended';
    const { rack, context } = setUp();
    expect(rack.apply(newMedia(), 1, null, mix(reverbOn))).toBe('gesture');
    expect(context.sources.size).toBe(0);
  });

  it('goes back to the dry signal when the context suspends mid-route', () => {
    const { rack, context, stagesOf } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix(reverbOn));
    context.setState('suspended');
    expect(rack.apply(media, 1, null, mix(reverbOn))).toBe('gesture');
    expect(stagesOf(media)).toEqual([]);
  });

  it('asks the player to refresh when the context changes state', () => {
    const { refresh, context } = setUp();
    context.setState('suspended');
    expect(refresh).toHaveBeenCalledOnce();
  });
});

describe('routing', () => {
  it('routes the source through the effects that are on', () => {
    const { rack, stagesOf } = setUp();
    const media = newMedia();
    expect(rack.apply(media, 1, null, mix(reverbOn))).toBe('live');
    expect(stagesOf(media)).toEqual(['reverb']);
  });

  it('wires the effects in the chain order from the settings', () => {
    const { rack, stagesOf } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix({ ...allOn, chain: ['tape', 'delay', 'reverb'] }));
    expect(stagesOf(media)).toEqual(['tape', 'delay', 'reverb']);
    rack.apply(media, 1, null, mix({ ...allOn, chain: ['reverb', 'tape', 'delay'] }));
    expect(stagesOf(media)).toEqual(['reverb', 'tape', 'delay']);
  });

  it('leaves the wiring alone when nothing about the route changes', () => {
    const { rack, sourceOf } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix(allOn));
    const disconnects = sourceOf(media).disconnectCount;
    rack.apply(media, 1, null, mix({ ...allOn, reverb: 60, delayTime: 0.5 }));
    expect(sourceOf(media).disconnectCount).toBe(disconnects);
  });

  it('drops an effect that turns off and reuses its nodes when it turns back on', () => {
    const { rack, stagesOf, only } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix({ ...reverbOn, ...delayOn }));
    const convolver = only(media, FakeConvolverNode);
    rack.apply(media, 1, null, mix(delayOn));
    expect(stagesOf(media)).toEqual(['delay']);
    rack.apply(media, 1, null, mix({ ...reverbOn, ...delayOn }));
    expect(only(media, FakeConvolverNode)).toBe(convolver);
  });

  it('makes one source per media element and reuses it after a bypass', () => {
    const { rack, context, stagesOf } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix(reverbOn));
    rack.bypass();
    rack.apply(media, 1, null, mix(reverbOn));
    expect(context.sources.size).toBe(1);
    expect(stagesOf(media)).toEqual(['reverb']);
  });

  it('moves the effects to a newly selected media element and leaves the old one dry', () => {
    const { rack, stagesOf } = setUp();
    const first = newMedia();
    const second = newMedia();
    rack.apply(first, 1, null, mix(reverbOn));
    rack.apply(second, 1, null, mix(reverbOn));
    expect(stagesOf(first)).toEqual([]);
    expect(stagesOf(second)).toEqual(['reverb']);
  });

  it('connects the source straight to the output on bypass', () => {
    const { rack, context, sourceOf } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix(allOn));
    rack.bypass();
    expect(outputsOf(sourceOf(media))).toEqual([context.destination]);
  });

  it('does nothing on bypass before anything is routed', () => {
    const { rack, context } = setUp();
    expect(() => rack.bypass()).not.toThrow();
    expect(context.sources.size).toBe(0);
  });
});

describe('pitch shifter', () => {
  it('loads the worklet module once and refreshes when it is ready', async () => {
    const { rack, refresh, context } = setUp();
    const media = newMedia();
    expect(rack.apply(media, 1.26, 4, mix())).toBe('loading');
    expect(rack.apply(media, 1.26, 4, mix())).toBe('loading');
    await flushPromises();
    expect(context.addedModules).toEqual([processorUrl]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('keeps the other effects live while the worklet loads', () => {
    const { rack, stagesOf } = setUp();
    const media = newMedia();
    expect(rack.apply(media, 1.26, 4, mix(reverbOn))).toBe('loading');
    expect(stagesOf(media)).toEqual(['reverb']);
  });

  it('puts the shifter first and tunes it to the rate and semitones', async () => {
    const { rack, stagesOf, only } = setUp();
    const media = newMedia();
    rack.apply(media, 1.26, 4, mix(allOn));
    await flushPromises();
    expect(rack.apply(media, 1.26, 4, mix(allOn))).toBe('live');
    expect(stagesOf(media)).toEqual(['shifter', 'tape', 'delay', 'reverb']);
    const shifter = only(media, FakeAudioWorkletNode);
    expect(shifter.name).toBe('soundtouch-processor');
    expect(shifter.options.outputChannelCount).toEqual([2]);
    expect(shifter.parameters.get('playbackRate')?.value).toBe(1.26);
    expect(shifter.parameters.get('pitchSemitones')?.value).toBe(4);
  });

  it('takes the shifter out when pitch goes back to linked', async () => {
    const { rack, stagesOf } = setUp();
    const media = newMedia();
    rack.apply(media, 1.26, 4, mix(reverbOn));
    await flushPromises();
    rack.apply(media, 1.26, 4, mix(reverbOn));
    expect(rack.apply(media, 1.26, null, mix(reverbOn))).toBe('live');
    expect(stagesOf(media)).toEqual(['reverb']);
  });

  it('reports a pitch error when the module fails to load', async () => {
    fakeAudio.addModule = () => Promise.reject(new Error('blocked'));
    const { rack, refresh, stagesOf } = setUp();
    const media = newMedia();
    rack.apply(media, 1, 4, mix(reverbOn));
    await flushPromises();
    expect(refresh).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith('The effect processors could not be loaded.', expect.any(Error));
    expect(rack.apply(media, 1, 4, mix(reverbOn))).toBe('pitch-error');
    expect(stagesOf(media)).toEqual(['reverb']);
  });

  it('reports a pitch error when the document has no AudioWorklet', () => {
    fakeAudio.hasAudioWorklet = false;
    const { rack } = setUp();
    expect(rack.apply(newMedia(), 1, 4, mix())).toBe('pitch-error');
    expect(warn).toHaveBeenCalledWith('AudioWorklet is unavailable in this document.');
  });

  it('reports a pitch error when the processor stops', async () => {
    const { rack, refresh, only } = setUp();
    const media = newMedia();
    rack.apply(media, 1, 4, mix(reverbOn));
    await flushPromises();
    rack.apply(media, 1, 4, mix(reverbOn));
    only(media, FakeAudioWorkletNode).dispatchEvent(new Event('processorerror'));
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(rack.apply(media, 1, 4, mix(reverbOn))).toBe('pitch-error');
  });
});

describe('effect parameters', () => {
  it('mixes wet and dry at equal power', () => {
    const { rack, sourceOf, only } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix({ reverb: 50 }));
    const [input] = outputsOf(sourceOf(media));
    if (!(input instanceof FakeNode)) throw new Error('Missing reverb input.');
    const { wet, dry } = wetDryGainsAround(only(media, FakeConvolverNode), input);
    expect(wet.gain.value).toBeCloseTo(Math.SQRT1_2);
    expect(dry.gain.value).toBeCloseTo(Math.SQRT1_2);
    rack.apply(media, 1, null, mix({ reverb: 100 }));
    expect(wet.gain.value).toBeCloseTo(1);
    expect(dry.gain.value).toBeCloseTo(0);
  });

  it('sets the delay time and feedback, with a delay line long enough for the slider', () => {
    const { rack, only } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix({ delay: 40, delayTime: 0.42, delayFeedback: 60 }));
    const delay = only(media, FakeDelayNode);
    const [feedback] = outputsOf(delay).filter(
      (node): node is FakeGainNode => node instanceof FakeGainNode && node.outputs.has(delay),
    );
    expect(delay.maxDelayTime).toBe(1);
    expect(delay.delayTime.value).toBe(0.42);
    expect(feedback?.gain.value).toBeCloseTo(0.6);
  });

  it('muffles with a lowpass at the tape tone and wobbles around a 10 ms delay', () => {
    const { rack, only, context } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix({ tapeTone: 4.7, tapeWow: 70 }));
    const muffle = only(media, FakeBiquadFilterNode);
    const [wobbleDelay] = outputsOf(muffle);
    if (!(wobbleDelay instanceof FakeDelayNode)) throw new Error('Missing wobble delay.');
    const wobble = wobbleModulating(wobbleDelay, context.nodes);
    expect(muffle.type).toBe('lowpass');
    expect(muffle.frequency.value).toBe(4700);
    expect(wobbleDelay.delayTime.value).toBe(0.01);
    expect(wobble.oscillator.isStarted).toBe(true);
    expect(wobble.oscillator.frequency.value).toBe(0.5);
    expect(wobble.depth.gain.value).toBeCloseTo(0.3 * 0.7 * 0.01);
  });

  it('glides each changed parameter from the current time', () => {
    const { rack, only, context } = setUp();
    const media = newMedia();
    context.currentTime = 7;
    rack.apply(media, 1, null, mix({ delay: 40, delayTime: 0.42 }));
    expect(only(media, FakeDelayNode).delayTime.targets).toEqual([
      { value: 0.42, startTime: 7, timeConstant: expect.any(Number) },
    ]);
  });

  it('schedules nothing when a poll repeats the same settings', () => {
    const { rack } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix(allOn));
    const scheduled = fakeAudio.targetCount;
    rack.apply(media, 1, null, mix(allOn));
    expect(fakeAudio.targetCount).toBe(scheduled);
    rack.apply(media, 1, null, mix({ ...allOn, delayTime: 0.5 }));
    expect(fakeAudio.targetCount).toBe(scheduled + 1);
  });
});

function wobbleModulating(delay: FakeDelayNode, nodes: FakeNode[]) {
  for (const oscillator of nodes.filter((node) => node instanceof FakeOscillatorNode)) {
    const [depth] = outputsOf(oscillator);
    if (depth instanceof FakeGainNode && depth.outputs.has(delay.delayTime)) return { oscillator, depth };
  }
  throw new Error('No oscillator modulates the wobble delay.');
}

describe('reverb impulse', () => {
  const rate = 48_000;
  const preDelay = Math.round(0.01 * rate);

  function impulseFor(decay: number) {
    const { rack, only } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix({ reverb: 30, reverbDecay: decay }));
    const buffer = only(media, FakeConvolverNode).buffer;
    if (!buffer) throw new Error('The reverb has no impulse.');
    return buffer;
  }

  it('is a stereo burst as long as the decay plus a 10 ms pre-delay', () => {
    const impulse = impulseFor(1.8);
    expect(impulse.numberOfChannels).toBe(2);
    expect(impulse.sampleRate).toBe(rate);
    expect(impulse.length).toBe(preDelay + Math.round(1.8 * rate));
    expect(
      impulse
        .getChannelData(0)
        .subarray(0, preDelay)
        .every((sample) => sample === 0),
    ).toBe(true);
  });

  it('uses separate noise in each channel', () => {
    const impulse = impulseFor(1.8);
    expect(impulse.getChannelData(0)).not.toEqual(impulse.getChannelData(1));
  });

  it('decays exponentially, then fades linearly to silence over the last tenth', () => {
    vi.spyOn(Math, 'random').mockReturnValue(1);
    const decay = 2;
    const impulse = impulseFor(decay);
    const samples = impulse.getChannelData(1);
    const timeConstant = Math.log(decay + 1) / Math.log(200);
    const at = (seconds: number) => samples[preDelay + Math.round(seconds * rate)] ?? Number.NaN;
    expect(at(0)).toBeCloseTo(1);
    expect(at(0.5)).toBeCloseTo(Math.exp(-0.5 / timeConstant), 4);
    expect(at(1.5)).toBeCloseTo(Math.exp(-1.5 / timeConstant), 4);
    const fadeFrom = Math.exp(-(0.9 * decay) / timeConstant);
    expect(at(0.95 * decay)).toBeCloseTo(fadeFrom / 2, 4);
    expect(samples.at(-1)).toBeLessThan(fadeFrom / 1000);
  });

  it('rebuilds once, after the decay slider settles', () => {
    vi.useFakeTimers();
    const { rack, only, context } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix({ reverb: 30, reverbDecay: 1 }));
    const convolver = only(media, FakeConvolverNode);
    const first = convolver.buffer;
    for (const reverbDecay of [2, 3, 4]) rack.apply(media, 1, null, mix({ reverb: 30, reverbDecay }));
    vi.advanceTimersByTime(149);
    expect(convolver.buffer).toBe(first);
    vi.advanceTimersByTime(1);
    expect(context.buffers).toHaveLength(2);
    expect(convolver.buffer?.length).toBe(preDelay + 4 * rate);
  });

  it('keeps the impulse when only the wet amount changes', () => {
    vi.useFakeTimers();
    const { rack, context } = setUp();
    const media = newMedia();
    rack.apply(media, 1, null, mix({ reverb: 30 }));
    rack.apply(media, 1, null, mix({ reverb: 80 }));
    vi.runAllTimers();
    expect(context.buffers).toHaveLength(1);
  });
});

describe('resume', () => {
  it('resumes a suspended context', () => {
    fakeAudio.initialState = 'suspended';
    const { rack, context } = setUp();
    rack.resume();
    expect(context.resumeCount).toBe(1);
  });

  it('leaves a running context alone', () => {
    const { rack, context } = setUp();
    rack.resume();
    expect(context.resumeCount).toBe(0);
  });

  it('warns when the browser refuses to resume', async () => {
    fakeAudio.initialState = 'suspended';
    fakeAudio.resume = () => Promise.reject(new Error('not allowed'));
    const { rack } = setUp();
    rack.resume();
    await flushPromises();
    expect(warn).toHaveBeenCalledWith('Audio output did not resume.', expect.any(Error));
  });
});
