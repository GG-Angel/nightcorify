import { effects, isEffectOn, type Effect, type Phase, type Settings } from '@/utils/settings';
import { warn } from '@/utils/log';

type WorkletModule = 'idle' | 'loading' | 'ready' | 'error';

const glideSeconds = 0.015;
const wobbleMaxDelay = 0.02;
const reverbPreDelay = 0.01;
const reverbRebuildDelayMs = 150;

const targets = new WeakMap<AudioParam, number>();

function glide(context: BaseAudioContext, param: AudioParam, value: number) {
  if (targets.get(param) === value) return;
  targets.set(param, value);
  param.setTargetAtTime(value, context.currentTime, glideSeconds);
}

function setParam(node: AudioWorkletNode, name: string, value: number) {
  const param = node.parameters.get(name);
  if (param && param.value !== value) param.value = value;
}

function tuneShifter(shifter: AudioWorkletNode, rate: number, semitones: number) {
  setParam(shifter, 'playbackRate', rate);
  setParam(shifter, 'pitchSemitones', semitones);
}

function workletPhase(state: WorkletModule): Phase {
  if (state === 'loading') return 'loading';
  if (state === 'error') return 'pitch-error';
  return 'live';
}

interface Unit {
  readonly input: AudioNode;
  readonly output: AudioNode;
}

class WetDry implements Unit {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly dry: GainNode;
  private readonly wet: GainNode;

  constructor(
    private readonly context: AudioContext,
    send: AudioNode,
    effectReturn: AudioNode,
  ) {
    this.input = new GainNode(context);
    this.output = new GainNode(context);
    this.dry = new GainNode(context, { gain: 1 });
    this.wet = new GainNode(context, { gain: 0 });
    this.input.connect(this.dry).connect(this.output);
    this.input.connect(send);
    effectReturn.connect(this.wet).connect(this.output);
  }

  setWet(amount: number) {
    glide(this.context, this.dry.gain, Math.cos((amount * Math.PI) / 2));
    glide(this.context, this.wet.gain, Math.sin((amount * Math.PI) / 2));
  }
}

class Tape implements Unit {
  readonly input: BiquadFilterNode;
  readonly output: DelayNode;
  private readonly wobbleDepth: GainNode;

  constructor(private readonly context: AudioContext) {
    this.input = new BiquadFilterNode(context, { type: 'lowpass', frequency: 20000, Q: 0 });
    this.output = new DelayNode(context, { maxDelayTime: wobbleMaxDelay, delayTime: wobbleMaxDelay / 2 });
    this.wobbleDepth = new GainNode(context, { gain: 0 });
    const wobble = new OscillatorNode(context, { frequency: 0.5 });
    wobble.connect(this.wobbleDepth).connect(this.output.delayTime);
    wobble.start();
    this.input.connect(this.output);
  }

  tune(toneKhz: number, wow: number) {
    glide(this.context, this.input.frequency, toneKhz * 1000);
    glide(this.context, this.wobbleDepth.gain, ((0.3 * wow) / 2) * wobbleMaxDelay);
  }
}

class Echo implements Unit {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly mix: WetDry;
  private readonly delay: DelayNode;
  private readonly feedback: GainNode;

  constructor(private readonly context: AudioContext) {
    this.delay = new DelayNode(context, { maxDelayTime: 1 });
    this.feedback = new GainNode(context, { gain: 0 });
    this.delay.connect(this.feedback).connect(this.delay);
    this.mix = new WetDry(context, this.delay, this.delay);
    this.input = this.mix.input;
    this.output = this.mix.output;
  }

  tune(wet: number, time: number, feedback: number) {
    this.mix.setWet(wet);
    glide(this.context, this.delay.delayTime, time);
    glide(this.context, this.feedback.gain, feedback);
  }
}

function reverbImpulse(context: BaseAudioContext, decay: number) {
  const rate = context.sampleRate;
  const preDelayLength = Math.round(reverbPreDelay * rate);
  const decayLength = Math.max(1, Math.round(decay * rate));
  const fadeStart = Math.round(0.9 * decayLength);
  const falloff = Math.exp(-Math.log(200) / (Math.log(decay + 1) * rate));
  const fadeFrom = falloff ** fadeStart;
  const impulse = context.createBuffer(2, preDelayLength + decayLength, rate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const samples = impulse.getChannelData(channel);
    let envelope = 1;
    for (let i = 0; i < decayLength; i++) {
      const gain = i < fadeStart ? envelope : (fadeFrom * (decayLength - i)) / (decayLength - fadeStart);
      samples[preDelayLength + i] = (Math.random() * 2 - 1) * gain;
      envelope *= falloff;
    }
  }
  return impulse;
}

class Reverb implements Unit {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly mix: WetDry;
  private readonly convolver: ConvolverNode;
  private decay?: number;
  private rebuildTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly context: AudioContext) {
    this.convolver = new ConvolverNode(context);
    this.mix = new WetDry(context, this.convolver, this.convolver);
    this.input = this.mix.input;
    this.output = this.mix.output;
  }

  tune(wet: number, decay: number) {
    this.mix.setWet(wet);
    if (decay === this.decay) return;
    this.decay = decay;
    clearTimeout(this.rebuildTimer);
    const rebuild = () => {
      this.convolver.buffer = reverbImpulse(this.context, decay);
    };
    if (this.convolver.buffer) this.rebuildTimer = setTimeout(rebuild, reverbRebuildDelayMs);
    else rebuild();
  }
}

interface Chain {
  shifter?: AudioWorkletNode;
  units: Record<Effect, Unit | undefined>;
  order: readonly Effect[];
}

interface Route extends Chain {
  source: MediaElementAudioSourceNode;
}

export class AudioRack {
  private readonly context = new AudioContext();
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private workletModule: WorkletModule = 'idle';
  private shifter?: AudioWorkletNode;
  private tape?: Tape;
  private echo?: Echo;
  private reverb?: Reverb;
  private route?: Route;

  constructor(
    private readonly processorUrl: string,
    private readonly refresh: () => void,
  ) {
    this.context.addEventListener('statechange', refresh);
  }

  resume() {
    if (this.context.state !== 'running') {
      void this.context.resume().catch((error: unknown) => {
        warn('Audio output did not resume.', error);
      });
    }
  }

  apply(media: HTMLMediaElement, rate: number, shifterSemitones: number | null, settings: Settings): Phase {
    const { phase, shifter } = this.shifterFor(shifterSemitones !== null);
    const on = (effect: Effect) => isEffectOn(effect, settings);
    if (!shifter && !effects.some(on)) {
      this.bypass();
      return phase;
    }
    if (this.context.state !== 'running') {
      this.bypass();
      return 'gesture';
    }

    if (on('tape')) this.tape ??= new Tape(this.context);
    if (on('delay')) this.echo ??= new Echo(this.context);
    if (on('reverb')) this.reverb ??= new Reverb(this.context);
    const tape = on('tape') ? this.tape : undefined;
    const echo = on('delay') ? this.echo : undefined;
    const reverb = on('reverb') ? this.reverb : undefined;
    tape?.tune(settings.tapeTone, settings.tapeWow / 100);
    echo?.tune(settings.delay / 100, settings.delayTime, settings.delayFeedback / 100);
    reverb?.tune(settings.reverb / 100, settings.reverbDecay);
    if (shifter && shifterSemitones !== null) tuneShifter(shifter, rate, shifterSemitones);
    this.rewireIfChanged(media, { shifter, units: { tape, delay: echo, reverb }, order: settings.chain });
    return phase;
  }

  bypass() {
    if (!this.route) return;
    const { source, shifter, units } = this.route;
    source.disconnect();
    source.connect(this.context.destination);
    shifter?.disconnect();
    for (const effect of effects) units[effect]?.output.disconnect();
    this.route = undefined;
  }

  private shifterFor(needsShifter: boolean): { phase: Phase; shifter?: AudioWorkletNode } {
    if (!needsShifter) return { phase: 'live' };
    const state = this.loadWorkletModule();
    return { phase: workletPhase(state), shifter: state === 'ready' ? this.shifter : undefined };
  }

  private loadWorkletModule(): WorkletModule {
    if (this.workletModule !== 'idle') return this.workletModule;
    if (!this.context.audioWorklet) {
      warn('AudioWorklet is unavailable in this document.');
      this.workletModule = 'error';
      return this.workletModule;
    }
    this.workletModule = 'loading';
    void this.createShifter().then(
      (shifter) => {
        this.shifter = shifter;
        this.setWorkletModule('ready');
      },
      (error: unknown) => {
        warn('The effect processors could not be loaded.', error);
        this.setWorkletModule('error');
      },
    );
    return this.workletModule;
  }

  private async createShifter(): Promise<AudioWorkletNode> {
    await this.context.audioWorklet.addModule(this.processorUrl);
    const shifter = new AudioWorkletNode(this.context, 'soundtouch-processor', { outputChannelCount: [2] });
    shifter.addEventListener('processorerror', () => {
      warn('An effect processor stopped.');
      this.setWorkletModule('error');
    });
    return shifter;
  }

  private setWorkletModule(state: WorkletModule) {
    this.workletModule = state;
    this.refresh();
  }

  private rewireIfChanged(media: HTMLMediaElement, chain: Chain) {
    const route = this.route;
    if (
      route?.source.mediaElement === media &&
      route.shifter === chain.shifter &&
      effects.every((effect) => route.units[effect] === chain.units[effect]) &&
      route.order.join() === chain.order.join()
    )
      return;
    this.bypass();
    this.route = this.connect(media, chain);
  }

  private disconnectedSourceFor(media: HTMLMediaElement) {
    let source = this.sources.get(media);
    if (source) {
      source.disconnect();
    } else {
      source = this.context.createMediaElementSource(media);
      this.sources.set(media, source);
    }
    return source;
  }

  private connect(media: HTMLMediaElement, chain: Chain): Route {
    const source = this.disconnectedSourceFor(media);
    const { shifter, units, order } = chain;
    let output: AudioNode = source;
    for (const unit of [shifter && { input: shifter, output: shifter }, ...order.map((effect) => units[effect])]) {
      if (!unit) continue;
      output.connect(unit.input);
      output = unit.output;
    }
    output.connect(this.context.destination);
    return { source, ...chain };
  }
}
