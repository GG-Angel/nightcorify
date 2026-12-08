import { CrossFade, Filter, Gain, Vibrato, connectSeries, type Context } from 'tone/build/esm/classes.js';
import { effectBypass, effectId, isEffectOn, type Settings } from '@/domain/mix-settings';
import { hertzPerKilohertz, percentPerUnit } from '@/lib/units';
import { glide } from '../audio-param-automation';

const tapeWowFrequencyHz = 0.5;
const tapeWowMaxDelaySeconds = 0.02;
const tapeWowMaxDepth = 0.3;

export class Tape {
  readonly input: Gain;
  readonly output: CrossFade;
  private readonly filter: Filter;
  private readonly wobble: Vibrato;

  constructor(context: Context) {
    this.input = new Gain({ context });
    this.output = new CrossFade({ context, fade: 0 });
    this.filter = new Filter({
      context,
      type: 'lowpass',
      Q: 0,
      frequency: effectBypass.tape.tapeTone * hertzPerKilohertz,
    });
    this.wobble = new Vibrato({ context, frequency: tapeWowFrequencyHz, depth: 0, maxDelay: tapeWowMaxDelaySeconds });

    this.input.connect(this.output.a);
    connectSeries(this.input, this.filter, this.wobble, this.output.b);
  }

  tune(settings: Settings): void {
    glide(this.output.fade, Number(isEffectOn(effectId.tape, settings)));
    glide(this.filter.frequency, settings.tapeTone * hertzPerKilohertz);
    glide(this.wobble.depth, (tapeWowMaxDepth * settings.tapeWow) / percentPerUnit);
  }
}
