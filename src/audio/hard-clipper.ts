import { Gain, connectSeries, type Context } from 'tone/build/esm/classes.js';
import { scopePoints, type ClipScope } from '@/mix/clip-scope';
import type { Settings } from '@/mix/settings';

const fadeSeconds = 0.025;
const amplitude = (db: number) => 10 ** (db / 20);
const scopeWindow = 512;

export class HardClipper {
  readonly input: Gain;
  readonly output: Gain;
  private readonly dry: Gain;
  private wet?: ReturnType<HardClipper['createWet']>;
  private taps?: readonly [AnalyserNode, AnalyserNode];
  private samples?: Float32Array<ArrayBuffer>;
  private enabled = false;
  private drive?: number;
  private ceiling?: number;
  private fadeOut?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly context: Context,
    private readonly refresh: () => void,
  ) {
    this.input = new Gain({ context });
    this.output = new Gain({ context });
    this.dry = new Gain({ context });
    connectSeries(this.input, this.dry, this.output);
  }

  tune({ clipperEnabled, clipperDrive, clipperCeiling }: Settings) {
    if (!clipperEnabled && !this.enabled) return this.fadeOut !== undefined;
    const wet = (this.wet ??= this.createWet(clipperDrive, clipperCeiling));
    const start = this.context.immediate();
    const end = start + fadeSeconds;
    if (clipperEnabled) {
      if (this.drive !== clipperDrive) {
        wet.drive.gain.setRampPoint(start).exponentialRampToValueAtTime(amplitude(clipperDrive), end);
        this.drive = clipperDrive;
      }
      if (this.ceiling !== clipperCeiling) {
        wet.normalize.gain.setRampPoint(start).exponentialRampToValueAtTime(amplitude(-clipperCeiling), end);
        wet.restore.gain.setRampPoint(start).exponentialRampToValueAtTime(amplitude(clipperCeiling), end);
        this.ceiling = clipperCeiling;
      }
    }
    if (clipperEnabled !== this.enabled) {
      this.enabled = clipperEnabled;
      if (clipperEnabled && this.fadeOut === undefined) this.input.connect(wet.drive);
      this.dry.gain.setRampPoint(start).linearRampToValueAtTime(Number(!clipperEnabled), end);
      wet.level.gain.setRampPoint(start).linearRampToValueAtTime(Number(clipperEnabled), end);
      clearTimeout(this.fadeOut);
      this.fadeOut = undefined;
      if (!clipperEnabled) {
        const finish = () => {
          const remaining = end - this.context.immediate();
          if (remaining > 0 && this.context.state === 'running') {
            this.fadeOut = setTimeout(finish, remaining * 1000);
            return;
          }
          this.fadeOut = undefined;
          this.input.disconnect(wet.drive);
          this.refresh();
        };
        this.fadeOut = setTimeout(finish, fadeSeconds * 1000);
      }
    }
    return this.fadeOut !== undefined;
  }

  readScope(): ClipScope | null {
    if (!this.enabled || !this.wet || this.context.state !== 'running') return null;
    this.taps ??= [this.createTap(this.wet.drive), this.createTap(this.wet.restore)];
    const samples = (this.samples ??= new Float32Array(scopeWindow));
    const read = (tap: AnalyserNode) => {
      tap.getFloatTimeDomainData(samples);
      return Array.from({ length: scopePoints }, (_, i) => samples[(i * scopeWindow) / scopePoints]!);
    };
    return { input: read(this.taps[0]), output: read(this.taps[1]) };
  }

  private createTap(source: Gain) {
    const tap = this.context.rawContext.createAnalyser();
    tap.fftSize = scopeWindow;
    source.connect(tap);
    return tap;
  }

  private createWet(driveDb: number, ceilingDb: number) {
    const context = this.context;
    const drive = new Gain({ context, gain: amplitude(driveDb) });
    const normalize = new Gain({ context, gain: amplitude(-ceilingDb) });
    const restore = new Gain({ context, gain: amplitude(ceilingDb) });
    const level = new Gain({ context, gain: 0 });
    const shaper = context.rawContext.createWaveShaper();
    shaper.curve = new Float32Array([-1, 0, 1]);
    connectSeries(drive, normalize, shaper, restore, level, this.output);
    return { drive, normalize, restore, level };
  }
}
