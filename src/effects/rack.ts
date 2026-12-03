import './quiet-tone';
import { PhaseVocoderNode, PROCESSOR_NAME } from '@soundtouchjs/phase-vocoder-worklet';
import {
  Context,
  CrossFade,
  FeedbackDelay,
  Filter,
  Gain,
  Reverb,
  Vibrato,
  connectSeries,
} from 'tone/build/esm/classes.js';
import { setContext } from 'tone/build/esm/core/Global.js';
import { effects, isEffectOn, type Effect, type Phase, type Settings } from '@/utils/settings';
import { warn } from '@/utils/log';

const targets = new WeakMap<object, number>();
const pitchFadeOutSeconds = 0.015;
const pitchWarmupSeconds = 0.18;
const fadeInSeconds = 0.05;

function glide(param: { rampTo(value: number, time: number): unknown }, value: number) {
  if (targets.get(param) === value) return;
  param.rampTo(value, fadeInSeconds);
  targets.set(param, value);
}

class Effects {
  readonly input: Record<Effect, Gain | FeedbackDelay | Reverb>;
  readonly output: Record<Effect, CrossFade | FeedbackDelay | Reverb>;
  private readonly tapeMix: CrossFade;
  private readonly filter: Filter;
  private readonly wobble: Vibrato;
  private readonly delay: FeedbackDelay;
  private readonly reverb: Reverb;
  private reverbWet?: number;

  constructor(context: Context, decay: number) {
    const tape = new Gain({ context });
    this.tapeMix = new CrossFade({ context, fade: 0 });
    this.filter = new Filter({ context, type: 'lowpass', frequency: 20000, Q: 0 });
    this.wobble = new Vibrato({ context, frequency: 0.5, depth: 0, maxDelay: 0.02 });
    this.delay = new FeedbackDelay({ context, maxDelay: 1, feedback: 0, wet: 0 });
    this.reverb = new Reverb({ context, decay, wet: 0 });
    tape.connect(this.tapeMix.a);
    connectSeries(tape, this.filter, this.wobble, this.tapeMix.b);
    this.input = { tape, delay: this.delay, reverb: this.reverb };
    this.output = { tape: this.tapeMix, delay: this.delay, reverb: this.reverb };
  }

  tune(settings: Settings) {
    glide(this.tapeMix.fade, Number(isEffectOn('tape', settings)));
    glide(this.filter.frequency, settings.tapeTone * 1000);
    glide(this.wobble.depth, (0.3 * settings.tapeWow) / 100);
    glide(this.delay.wet, settings.delay / 100);
    glide(this.delay.delayTime, settings.delayTime);
    glide(this.delay.feedback, settings.delayFeedback / 100);

    const wet = settings.reverb / 100;
    const decayChanged = wet > 0 && this.reverb.decay !== settings.reverbDecay;
    if (decayChanged) this.reverb.decay = settings.reverbDecay;
    if (!decayChanged && wet === this.reverbWet) return;
    this.reverbWet = wet;
    if (wet === 0) glide(this.reverb.wet, 0);
    const ready = this.reverb.ready;
    void ready.then(
      () => {
        if (this.reverb.ready === ready && this.reverbWet === wet) glide(this.reverb.wet, wet);
      },
      (error: unknown) => warn('The reverb could not be generated.', error),
    );
  }
}

class Pitch {
  readonly input: Gain;
  readonly output: CrossFade;
  private target?: number;

  constructor(
    context: Context,
    node: AudioWorkletNode,
    private readonly semitones: AudioParam,
    fail: (error: Event) => void,
  ) {
    this.input = new Gain({ context });
    this.output = new CrossFade({ context, fade: 0 });
    this.input.connect(this.output.a);
    connectSeries(this.input, node, this.output.b);
    node.addEventListener('processorerror', fail);
  }

  tune(pitch: number, now: number) {
    if (pitch === this.target) return;
    // Keep dry audio audible while the worklet fills its buffers at the new pitch.
    const fade = this.output.fade;
    const retuneAt = now + pitchFadeOutSeconds;
    fade.cancelAndHoldAtTime(now);
    fade.linearRampTo(0, pitchFadeOutSeconds, now);
    this.semitones.cancelScheduledValues(now);
    this.semitones.setValueAtTime(pitch, retuneAt);
    if (pitch !== 0) fade.linearRampTo(1, fadeInSeconds, retuneAt + pitchWarmupSeconds);
    this.target = pitch;
  }

  disconnect(now: number) {
    this.output.disconnect();
    this.output.fade.cancelScheduledValues(now);
    this.output.fade.setValueAtTime(0, now);
    this.target = undefined;
  }
}

interface Route {
  source: MediaElementAudioSourceNode;
  shifter?: Pitch;
  order: readonly Effect[];
}

export class AudioRack {
  // Keep native worklet loading where possible: some pages block the compatibility loader's blob URLs.
  private readonly nativeContext =
    typeof AudioParam.prototype.cancelAndHoldAtTime === 'function' ? new AudioContext() : undefined;
  private readonly context = new Context({ context: this.nativeContext, clockSource: 'offline', lookAhead: 0 });
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private rack?: Effects;
  private route?: Route;
  private pitchState: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  private shifter?: Pitch;

  constructor(
    private readonly processorUrl: string,
    private readonly refresh: () => void,
  ) {
    setContext(this.context);
    this.context.on('statechange', refresh);
  }

  resume() {
    if (this.context.state !== 'running') {
      void this.context.resume().catch((error: unknown) => warn('Audio output did not resume.', error));
    }
  }

  preparePitch() {
    if (this.context.state === 'running' && this.pitchState === 'idle') this.loadShifter();
    return this.pitchState;
  }

  apply(media: HTMLMediaElement, pitch: number | null, settings: Settings): Phase {
    const hasEffects = effects.some((effect) => isEffectOn(effect, settings));
    if (this.context.state !== 'running') {
      this.bypass();
      return 'gesture';
    }
    if (pitch !== null) this.preparePitch();
    const shifter = pitch !== null && this.pitchState === 'ready' ? this.shifter : undefined;
    if (shifter || hasEffects) {
      this.rack ??= new Effects(this.context, settings.reverbDecay);
      this.rack.tune(settings);
      this.rewire(media, shifter, settings.chain, this.rack);
      if (shifter && pitch !== null) shifter.tune(pitch, this.context.currentTime);
    } else {
      this.bypass();
    }

    if (pitch !== null && this.pitchState === 'loading') return 'loading';
    if (pitch !== null && this.pitchState === 'error') return 'pitch-error';
    return 'live';
  }

  bypass() {
    if (!this.route) return;
    const { source, shifter } = this.route;
    source.disconnect();
    source.connect(this.context.rawContext.destination);
    shifter?.disconnect(this.context.currentTime);
    for (const effect of effects) this.rack?.output[effect].disconnect();
    this.route = undefined;
  }

  private loadShifter() {
    if (!this.context.rawContext.audioWorklet) {
      warn('AudioWorklet is unavailable in this document.');
      this.pitchState = 'error';
      return;
    }
    this.pitchState = 'loading';
    const fail = (error?: unknown) => {
      warn('The pitch processor is unavailable.', error);
      this.pitchState = 'error';
      this.refresh();
    };
    void this.createShifter()
      .then((node) => {
        const semitones = node.parameters.get('pitchSemitones');
        if (!semitones) throw new Error('The pitch processor is missing its semitone parameter.');
        this.shifter = new Pitch(this.context, node, semitones, fail);
        this.pitchState = 'ready';
        this.refresh();
      })
      .catch(fail);
  }

  private async createShifter() {
    if (this.nativeContext) {
      await PhaseVocoderNode.register(this.nativeContext, this.processorUrl);
      return new PhaseVocoderNode({ context: this.nativeContext });
    }

    await this.context.addAudioWorkletModule(this.processorUrl);
    return this.context.createAudioWorkletNode(PROCESSOR_NAME, { outputChannelCount: [2] });
  }

  private rewire(media: HTMLMediaElement, shifter: Pitch | undefined, order: readonly Effect[], rack: Effects) {
    const route = this.route;
    if (route?.source.mediaElement === media && route.shifter === shifter && route.order.join() === order.join())
      return;

    this.bypass();
    let source = this.sources.get(media);
    if (source) source.disconnect();
    else {
      source = this.context.createMediaElementSource(media);
      this.sources.set(media, source);
    }
    if (shifter) connectSeries(source, shifter.input);
    let output: AudioNode | Effects['output'][Effect] = shifter?.output ?? source;
    for (const effect of order) {
      connectSeries(output, rack.input[effect]);
      output = rack.output[effect];
    }
    output.connect(this.context.rawContext.destination);
    this.route = { source, shifter, order };
  }
}
