import './quiet-tone';
import type { Context, CrossFade, Gain, Reverb } from 'tone/build/esm/classes.js';
import type { Effect, Settings, effectId } from '@/domain/mix-settings';
import { HardClipper } from '../effects/clipper/hard-clipper';
import { DistortionEffect } from '../effects/distortion/distortion';
import { Equalizer, type EqTuneResult } from '../effects/equalizer/web-audio-equalizer';
import { ReverbEffect } from '../effects/reverb/reverb';
import { Tape } from '../effects/tape/tape';

type RackEffect = Exclude<Effect, typeof effectId.pitch>;

export class EffectChain {
  readonly input: Record<RackEffect, Gain | Reverb>;
  readonly output: Record<RackEffect, CrossFade | Reverb | Gain>;
  readonly clipper: HardClipper;
  private readonly eq: Equalizer;
  private readonly tape: Tape;
  private readonly distortion: DistortionEffect;
  private readonly reverb: ReverbEffect;

  constructor(context: Context, decay: number, refresh: () => void) {
    this.eq = new Equalizer(context, refresh);
    this.clipper = new HardClipper(context, refresh);

    this.tape = new Tape(context);
    this.distortion = new DistortionEffect(context);
    this.reverb = new ReverbEffect(context, decay);

    this.input = {
      tape: this.tape.input,
      distortion: this.distortion.input,
      eq: this.eq.input,
      reverb: this.reverb.node,
      clipper: this.clipper.input,
    };
    this.output = {
      tape: this.tape.output,
      distortion: this.distortion.output,
      eq: this.eq.output,
      reverb: this.reverb.node,
      clipper: this.clipper.output,
    };
  }

  tuneEq(settings: Settings): EqTuneResult {
    return this.eq.tune(settings.eq);
  }

  tune(settings: Settings): void {
    this.tape.tune(settings);
    this.distortion.tune(settings);
    this.reverb.tune(settings);
  }
}
