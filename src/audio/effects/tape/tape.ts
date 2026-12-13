import { CrossFade, Filter, Gain, Vibrato, connectSeries, type Context } from 'tone/build/esm/classes.js';
import { unitLimits, type TapeUnit } from '@/domain/mix-settings';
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
      frequency: unitLimits.tape.tone.max * hertzPerKilohertz,
    });
    this.wobble = new Vibrato({ context, frequency: tapeWowFrequencyHz, depth: 0, maxDelay: tapeWowMaxDelaySeconds });

    this.input.connect(this.output.a);
    connectSeries(this.input, this.filter, this.wobble, this.output.b);
  }

  tune({ on, tone, wow }: TapeUnit): void {
    glide(this.output.fade, Number(on));
    glide(this.filter.frequency, tone * hertzPerKilohertz);
    glide(this.wobble.depth, (tapeWowMaxDepth * wow) / percentPerUnit);
  }

  dispose(): void {
    for (const node of [this.input, this.filter, this.wobble, this.output]) node.dispose();
  }
}
