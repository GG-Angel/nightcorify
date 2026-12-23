import type { DistortionUnit } from '@nightcorify/formats/domain/mix-settings';
import { hertzPerKilohertz, percentPerUnit } from '@nightcorify/formats/lib/units';
import { type Context, CrossFade, connectSeries, Distortion, Filter, Gain } from 'tone/build/esm/classes.js';
import { glide } from '../audio-param-automation';

const distortionOversampling = '2x';

export class DistortionEffect {
  readonly input: Gain;
  readonly output: CrossFade;
  private readonly preamp: Gain<'decibels'>;
  private readonly distortion: Distortion;
  private readonly tone: Filter;

  constructor(context: Context) {
    this.input = new Gain({ context });
    this.preamp = new Gain({ context, gain: 0, units: 'decibels' });
    this.distortion = new Distortion({ context, wet: 1, oversample: distortionOversampling });
    this.tone = new Filter({ context, type: 'lowpass', Q: 0 });
    this.output = new CrossFade({ context, fade: 0 });

    this.input.connect(this.output.a);
    connectSeries(this.input, this.preamp, this.distortion, this.tone, this.output.b);
  }

  tune({ on, preamp, drive, tone, mix }: DistortionUnit): void {
    glide(this.preamp.gain, preamp);
    const amount = drive / percentPerUnit;
    if (this.distortion.distortion !== amount) {
      this.distortion.distortion = amount;
    }

    glide(this.tone.frequency, tone * hertzPerKilohertz);
    glide(this.output.fade, on ? mix / percentPerUnit : 0);
  }

  dispose(): void {
    for (const node of [this.input, this.preamp, this.distortion, this.tone, this.output]) {
      node.dispose();
    }
  }
}
