// The clipper applies input drive and a hard output ceiling, with taps for the scope.

import type { ClipperUnit } from '@nightcorify/formats/domain/mix-settings';
import { dbToAmplitude, millisecondsPerSecond } from '@nightcorify/formats/lib/units';
import { type Context, connectSeries, Gain } from 'tone/build/esm/classes.js';
import { type ClipScope, scopePoints } from '@/domain/clipper-scope-trace';
import { holdRampPoint } from '../audio-param-automation';
import { bypassFadeSeconds } from '../effect-transition-timing';

const scopeWindowSamples = 8192;
const samplesPerScopePoint = scopeWindowSamples / scopePoints;
const normalizedClipCurve = [-1, 0, 1];

export class HardClipper {
  readonly input: Gain;
  readonly output: Gain;
  private readonly dry: Gain;
  private wet: ReturnType<HardClipper['createWet']> | undefined;
  private taps: readonly [AnalyserNode, AnalyserNode] | undefined;
  private samples: Float32Array<ArrayBuffer> | undefined;
  private enabled: boolean;
  private drive: number | undefined;
  private ceiling: number | undefined;
  private fadeOut: ReturnType<typeof setTimeout> | undefined;
  private readonly context: Context;
  private readonly refresh: () => void;

  constructor(context: Context, refresh: () => void) {
    this.context = context;
    this.refresh = refresh;
    this.input = new Gain({ context });
    this.output = new Gain({ context });
    this.dry = new Gain({ context });
    this.enabled = false;
    connectSeries(this.input, this.dry, this.output);
  }

  tune({ on, drive, ceiling }: ClipperUnit): boolean {
    if (!on && !this.enabled) {
      return this.fadeOut !== undefined;
    }

    this.wet ??= this.createWet(drive, ceiling);
    const wet = this.wet;
    const start = this.context.immediate();
    const end = start + bypassFadeSeconds;
    if (on) {
      if (this.drive !== drive) {
        holdRampPoint(wet.drive.gain, start).exponentialRampToValueAtTime(dbToAmplitude(drive), end);
        this.drive = drive;
      }
      if (this.ceiling !== ceiling) {
        holdRampPoint(wet.normalize.gain, start).exponentialRampToValueAtTime(dbToAmplitude(-ceiling), end);
        holdRampPoint(wet.restore.gain, start).exponentialRampToValueAtTime(dbToAmplitude(ceiling), end);
        this.ceiling = ceiling;
      }
    }

    if (on !== this.enabled) {
      this.enabled = on;
      if (on && this.fadeOut === undefined) {
        this.input.connect(wet.drive);
      }

      holdRampPoint(this.dry.gain, start).linearRampToValueAtTime(Number(!on), end);
      holdRampPoint(wet.level.gain, start).linearRampToValueAtTime(Number(on), end);
      clearTimeout(this.fadeOut);
      this.fadeOut = undefined;

      if (!on) {
        const finish = () => {
          const remaining = end - this.context.immediate();
          if (remaining > 0 && this.context.state === 'running') {
            this.fadeOut = setTimeout(finish, remaining * millisecondsPerSecond);
            return;
          }

          this.fadeOut = undefined;
          this.input.disconnect(wet.drive);
          this.refresh();
        };
        this.fadeOut = setTimeout(finish, bypassFadeSeconds * millisecondsPerSecond);
      }
    }

    return this.fadeOut !== undefined;
  }

  dispose(): void {
    clearTimeout(this.fadeOut);
    this.fadeOut = undefined;

    const taps = this.taps ?? [];
    for (const tap of taps) {
      tap.disconnect();
    }

    const gains = [this.input, this.dry, this.output, ...(this.wet ? Object.values(this.wet) : [])];
    for (const gain of gains) {
      gain.dispose();
    }
  }

  readScope(): ClipScope | null {
    if (!this.enabled || !this.wet || this.context.state !== 'running') {
      return null;
    }

    this.taps ??= [this.createTap(this.wet.drive), this.createTap(this.wet.restore)];

    this.samples ??= new Float32Array(scopeWindowSamples);
    const samples = this.samples;
    const read = (tap: AnalyserNode) => {
      tap.getFloatTimeDomainData(samples);
      return Array.from({ length: scopePoints }, (_, i) => peakSample(samples, i * samplesPerScopePoint));
    };
    return { input: read(this.taps[0]), output: read(this.taps[1]) };
  }

  private createTap(source: Gain) {
    const tap = this.context.rawContext.createAnalyser();
    tap.fftSize = scopeWindowSamples;
    source.connect(tap);
    return tap;
  }

  private createWet(driveDb: number, ceilingDb: number) {
    const context = this.context;
    const drive = new Gain({ context, gain: dbToAmplitude(driveDb) });
    const normalize = new Gain({ context, gain: dbToAmplitude(-ceilingDb) });
    const restore = new Gain({ context, gain: dbToAmplitude(ceilingDb) });
    const level = new Gain({ context, gain: 0 });

    const shaper = context.rawContext.createWaveShaper();
    shaper.curve = new Float32Array(normalizedClipCurve);
    connectSeries(drive, normalize, shaper, restore, level, this.output);
    return { drive, normalize, restore, level };
  }
}

function peakSample(samples: Float32Array, start: number): number {
  const block = samples.subarray(start, start + samplesPerScopePoint);
  let peak = 0;
  for (const sample of block) {
    if (Math.abs(sample) > Math.abs(peak)) {
      peak = sample;
    }
  }
  return peak;
}
