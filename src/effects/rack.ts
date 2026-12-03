import './quiet-tone';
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

interface Route {
  source: MediaElementAudioSourceNode;
  order: readonly Effect[];
}

export class AudioRack {
  private readonly context = new Context({ clockSource: 'offline', lookAhead: 0 });
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private rack?: Effects;
  private route?: Route;
  constructor(refresh: () => void) {
    setContext(this.context);
    this.context.on('statechange', refresh);
  }

  resume() {
    if (this.context.state !== 'running') {
      void this.context.resume().catch((error: unknown) => warn('Audio output did not resume.', error));
    }
  }

  apply(media: HTMLMediaElement, settings: Settings): Phase {
    const hasEffects = effects.some((effect) => isEffectOn(effect, settings));
    if (!hasEffects) {
      this.bypass();
      return 'live';
    }
    if (this.context.state !== 'running') {
      this.bypass();
      return 'gesture';
    }
    this.rack ??= new Effects(this.context, settings.reverbDecay);
    this.rack.tune(settings);
    this.rewire(media, settings.chain, this.rack);
    return 'live';
  }

  bypass() {
    if (!this.route) return;
    const { source } = this.route;
    source.disconnect();
    source.connect(this.context.rawContext.destination);
    for (const effect of effects) this.rack?.output[effect].disconnect();
    this.route = undefined;
  }

  private rewire(media: HTMLMediaElement, order: readonly Effect[], rack: Effects) {
    const route = this.route;
    if (route?.source.mediaElement === media && route.order.join() === order.join()) return;

    this.bypass();
    let source = this.sources.get(media);
    if (source) source.disconnect();
    else {
      source = this.context.createMediaElementSource(media);
      this.sources.set(media, source);
    }
    let output: AudioNode | Effects['output'][Effect] = source;
    for (const effect of order) {
      connectSeries(output, rack.input[effect]);
      output = rack.output[effect];
    }
    output.connect(this.context.rawContext.destination);
    this.route = { source, order };
  }
}
