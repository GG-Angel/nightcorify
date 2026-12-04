import '../config/quiet-tone';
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
import { effectBypass, effectId, initSettings, isEffectOn, type Effect, type Settings } from '@/model/settings';
import { warn } from '@/lib/log';
import { hertzPerKilohertz, percentPerUnit } from '@/lib/units';
import { Equalizer } from '../effects/equalizer';
import { HardClipper } from '../effects/hard-clipper';
import { effectRampSeconds } from '../effects/timing';

type RackEffect = Exclude<Effect, typeof effectId.pitch>;

const targets = new WeakMap<object, number>();
const tapeWowFrequencyHz = 0.5;
const tapeWowMaxDelaySeconds = 0.02;
const tapeWowMaxDepth = 0.3;
const lowPass = { type: 'lowpass', Q: 0 } as const;
const distortionOversampling = '2x';

function glide(param: { rampTo(value: number, time: number): unknown }, value: number) {
  if (targets.get(param) === value) return;
  param.rampTo(value, effectRampSeconds);
  targets.set(param, value);
}

export class EffectChain {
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
    this.filter = new Filter({ context, ...lowPass, frequency: effectBypass.tape.tapeTone * hertzPerKilohertz });
    this.wobble = new Vibrato({ context, frequency: tapeWowFrequencyHz, depth: 0, maxDelay: tapeWowMaxDelaySeconds });

    const distortionInput = new Gain({ context });
    this.distortionPreamp = new Gain({ context, gain: initSettings.distortionPreamp, units: 'decibels' });
    this.distortion = new Distortion({ context, wet: 1, oversample: distortionOversampling });
    this.distortionTone = new Filter({ context, ...lowPass });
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
    glide(this.tapeMix.fade, Number(isEffectOn(effectId.tape, settings)));
    glide(this.filter.frequency, settings.tapeTone * hertzPerKilohertz);
    glide(this.wobble.depth, (tapeWowMaxDepth * settings.tapeWow) / percentPerUnit);

    glide(this.distortionPreamp.gain, settings.distortionPreamp);
    const drive = settings.distortionDrive / percentPerUnit;
    if (this.distortion.distortion !== drive) this.distortion.distortion = drive;
    glide(this.distortionTone.frequency, settings.distortionTone * hertzPerKilohertz);
    glide(this.distortionMix.fade, settings.distortionMix / percentPerUnit);

    const wet = settings.reverb / percentPerUnit;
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
