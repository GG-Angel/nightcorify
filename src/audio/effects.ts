import './quiet-tone';
import {
  type Context,
  CrossFade,
  FeedbackDelay,
  Filter,
  Gain,
  Reverb,
  Vibrato,
  connectSeries,
} from 'tone/build/esm/classes.js';
import { isEffectOn, type Effect, type Settings } from '@/mix/settings';
import { warn } from '@/utils/log';
import type { PitchShift } from './pitch';

const targets = new WeakMap<object, number>();
const fadeInSeconds = 0.05;

function glide(param: { rampTo(value: number, time: number): unknown }, value: number) {
  if (targets.get(param) === value) return;
  param.rampTo(value, fadeInSeconds);
  targets.set(param, value);
}

export class Effects {
  readonly input: Record<Effect, Gain | FeedbackDelay | Reverb>;
  readonly output: Record<Effect, CrossFade | FeedbackDelay | Reverb>;
  private readonly tapeMix: CrossFade;
  private readonly filter: Filter;
  private readonly wobble: Vibrato;
  private readonly delay: FeedbackDelay;
  private readonly reverb: Reverb;
  private reverbWet?: number;

  constructor(context: Context, decay: number, pitch: PitchShift) {
    const tape = new Gain({ context });
    this.tapeMix = new CrossFade({ context, fade: 0 });
    this.filter = new Filter({ context, type: 'lowpass', frequency: 20000, Q: 0 });
    this.wobble = new Vibrato({ context, frequency: 0.5, depth: 0, maxDelay: 0.02 });
    this.delay = new FeedbackDelay({ context, maxDelay: 1, feedback: 0, wet: 0 });
    this.reverb = new Reverb({ context, decay, wet: 0 });
    tape.connect(this.tapeMix.a);
    connectSeries(tape, this.filter, this.wobble, this.tapeMix.b);
    this.input = { tape, delay: this.delay, reverb: this.reverb, pitch: pitch.input };
    this.output = { tape: this.tapeMix, delay: this.delay, reverb: this.reverb, pitch: pitch.output };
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
