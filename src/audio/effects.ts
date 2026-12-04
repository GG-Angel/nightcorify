import './quiet-tone';
import {
  type Context,
  CrossFade,
  Distortion,
  Filter,
  Gain,
  Reverb,
  Vibrato,
  connectSeries,
} from 'tone/build/esm/classes.js';
import { isEffectOn, type Effect, type Settings } from '@/mix/settings';
import { warn } from '@/utils/log';
import { Equalizer } from './eq';
import { HardClipper } from './hard-clipper';

type RackEffect = Exclude<Effect, 'pitch'>;

const targets = new WeakMap<object, number>();
const fadeInSeconds = 0.05;

function glide(param: { rampTo(value: number, time: number): unknown }, value: number) {
  if (targets.get(param) === value) return;
  param.rampTo(value, fadeInSeconds);
  targets.set(param, value);
}

export class Effects {
  readonly input: Record<RackEffect, Gain | Reverb>;
  readonly output: Record<RackEffect, CrossFade | Reverb | Gain>;
  readonly clipper: HardClipper;
  private readonly eq: Equalizer;
  private readonly tapeMix: CrossFade;
  private readonly filter: Filter;
  private readonly wobble: Vibrato;
  private readonly distortionPreamp: Gain<'decibels'>;
  private readonly distortion: Distortion;
  private readonly distortionMix: CrossFade;
  private readonly distortionTone: Filter;
  private readonly reverb: Reverb;
  private reverbWet?: number;

  constructor(context: Context, decay: number, refresh: () => void) {
    this.eq = new Equalizer(context, refresh);
    this.clipper = new HardClipper(context, refresh);
    const tape = new Gain({ context });
    this.tapeMix = new CrossFade({ context, fade: 0 });
    this.filter = new Filter({ context, type: 'lowpass', frequency: 20000, Q: 0 });
    this.wobble = new Vibrato({ context, frequency: 0.5, depth: 0, maxDelay: 0.02 });
    const distortionInput = new Gain({ context });
    this.distortionPreamp = new Gain({ context, gain: 0, units: 'decibels' });
    this.distortion = new Distortion({ context, wet: 1, oversample: '2x' });
    this.distortionTone = new Filter({ context, type: 'lowpass', Q: 0 });
    this.distortionMix = new CrossFade({ context, fade: 0 });
    this.reverb = new Reverb({ context, decay, wet: 0 });
    tape.connect(this.tapeMix.a);
    connectSeries(tape, this.filter, this.wobble, this.tapeMix.b);
    distortionInput.connect(this.distortionMix.a);
    connectSeries(distortionInput, this.distortionPreamp, this.distortion, this.distortionTone, this.distortionMix.b);
    this.input = {
      tape,
      distortion: distortionInput,
      eq: this.eq.input,
      reverb: this.reverb,
      clipper: this.clipper.input,
    };
    this.output = {
      tape: this.tapeMix,
      distortion: this.distortionMix,
      eq: this.eq.output,
      reverb: this.reverb,
      clipper: this.clipper.output,
    };
  }

  tuneEq(settings: Settings) {
    return this.eq.tune(settings.eq);
  }

  tune(settings: Settings) {
    glide(this.tapeMix.fade, Number(isEffectOn('tape', settings)));
    glide(this.filter.frequency, settings.tapeTone * 1000);
    glide(this.wobble.depth, (0.3 * settings.tapeWow) / 100);
    glide(this.distortionPreamp.gain, settings.distortionPreamp);
    const drive = settings.distortionDrive / 100;
    if (this.distortion.distortion !== drive) this.distortion.distortion = drive;
    glide(this.distortionTone.frequency, settings.distortionTone * 1000);
    glide(this.distortionMix.fade, settings.distortionMix / 100);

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
