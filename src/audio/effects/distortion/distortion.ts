import { CrossFade, Distortion, Filter, Gain, connectSeries, type Context } from 'tone/build/esm/classes.js';
import { initSettings, type Settings } from '@/domain/mix-settings';
import { hertzPerKilohertz, percentPerUnit } from '@/lib/units';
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
    this.preamp = new Gain({ context, gain: initSettings.distortionPreamp, units: 'decibels' });
    this.distortion = new Distortion({ context, wet: 1, oversample: distortionOversampling });
    this.tone = new Filter({ context, type: 'lowpass', Q: 0 });
    this.output = new CrossFade({ context, fade: 0 });

    this.input.connect(this.output.a);
    connectSeries(this.input, this.preamp, this.distortion, this.tone, this.output.b);
  }

  tune(settings: Settings): void {
    glide(this.preamp.gain, settings.distortionPreamp);
    const drive = settings.distortionDrive / percentPerUnit;
    if (this.distortion.distortion !== drive) this.distortion.distortion = drive;
    glide(this.tone.frequency, settings.distortionTone * hertzPerKilohertz);
    glide(this.output.fade, settings.distortionMix / percentPerUnit);
  }
}
