import { type TapeUnit, unitLimits } from '@nightcorify/formats/domain/mix-settings';
import { hertzPerKilohertz, percentPerUnit } from '@nightcorify/formats/lib/units';
import { type Context, CrossFade, connectSeries, Filter, Gain, Vibrato, WaveShaper } from 'tone/build/esm/classes.js';
import { glide } from '../audio-param-automation';

const tapeWowFrequencyHz = 0.5;
const tapeWowMaxDelaySeconds = 0.02;
const tapeWowMaxDepth = 0.3;
const tapeLowCutHz = 120;
const tapeMaxDriveDb = 18;
const tapeMakeupRatio = 0.5;
const tapeOversampling = '4x';

export class Tape {
  readonly input: Gain;
  readonly output: CrossFade;
  private readonly lowCut: Filter;
  private readonly drive: Gain<'decibels'>;
  private readonly saturation: WaveShaper;
  private readonly makeup: Gain<'decibels'>;
  private readonly filter: Filter;
  private readonly wobble: Vibrato;

  constructor(context: Context) {
    this.input = new Gain({ context });
    this.output = new CrossFade({ context, fade: 0 });
    this.lowCut = new Filter({ context, type: 'highpass', frequency: tapeLowCutHz });
    this.drive = new Gain({ context, gain: 0, units: 'decibels' });
    this.saturation = new WaveShaper({ context, mapping: Math.tanh, length: 4096 });
    this.saturation.oversample = tapeOversampling;
    this.makeup = new Gain({ context, gain: 0, units: 'decibels' });
    this.filter = new Filter({
      context,
      type: 'lowpass',
      Q: 0,
      frequency: unitLimits.tape.tone.max * hertzPerKilohertz,
    });
    this.wobble = new Vibrato({ context, frequency: tapeWowFrequencyHz, depth: 0, maxDelay: tapeWowMaxDelaySeconds });

    this.input.connect(this.output.a);
    connectSeries(
      this.input,
      this.lowCut,
      this.drive,
      this.saturation,
      this.makeup,
      this.filter,
      this.wobble,
      this.output.b,
    );
  }

  tune({ on, drive, tone, wow }: TapeUnit): void {
    const driveDb = (tapeMaxDriveDb * drive) / percentPerUnit;
    glide(this.output.fade, Number(on));
    glide(this.drive.gain, driveDb);
    glide(this.makeup.gain, -driveDb * tapeMakeupRatio);
    glide(this.filter.frequency, tone * hertzPerKilohertz);
    glide(this.wobble.depth, (tapeWowMaxDepth * wow) / percentPerUnit);
  }

  dispose(): void {
    const nodes = [this.input, this.lowCut, this.drive, this.saturation, this.makeup, this.filter, this.wobble];
    for (const node of [...nodes, this.output]) {
      node.dispose();
    }
  }
}
