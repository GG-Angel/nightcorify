// The clipper applies input drive and a hard output ceiling, with taps for the scope.

import { Gain, connectSeries, type Context } from "tone/build/esm/classes.js";
import { scopePoints, type ClipScope } from "@/domain/clipper-scope-trace";
import type { Settings } from "@/domain/mix-settings";
import { dbToAmplitude, millisecondsPerSecond } from "@/lib/units";
import { holdRampPoint } from "../audio-param-automation";
import { bypassFadeSeconds } from "../effect-transition-timing";

const scopeWindowSamples = 8192;
const samplesPerScopePoint = scopeWindowSamples / scopePoints;
const normalizedClipCurve = [-1, 0, 1];

export class HardClipper {
  readonly input: Gain;
  readonly output: Gain;
  private readonly dry: Gain;
  private wet: ReturnType<HardClipper["createWet"]> | undefined;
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

  tune({ clipperEnabled, clipperDrive, clipperCeiling }: Settings): boolean {
    if (!clipperEnabled && !this.enabled) return this.fadeOut !== undefined;

    this.wet ??= this.createWet(clipperDrive, clipperCeiling);
    const wet = this.wet;
    const start = this.context.immediate();
    const end = start + bypassFadeSeconds;
    if (clipperEnabled) {
      if (this.drive !== clipperDrive) {
        holdRampPoint(wet.drive.gain, start).exponentialRampToValueAtTime(
          dbToAmplitude(clipperDrive),
          end,
        );
        this.drive = clipperDrive;
      }
      if (this.ceiling !== clipperCeiling) {
        holdRampPoint(wet.normalize.gain, start).exponentialRampToValueAtTime(
          dbToAmplitude(-clipperCeiling),
          end,
        );
        holdRampPoint(wet.restore.gain, start).exponentialRampToValueAtTime(
          dbToAmplitude(clipperCeiling),
          end,
        );
        this.ceiling = clipperCeiling;
      }
    }

    if (clipperEnabled !== this.enabled) {
      this.enabled = clipperEnabled;
      if (clipperEnabled && this.fadeOut === undefined) this.input.connect(wet.drive);
      holdRampPoint(this.dry.gain, start).linearRampToValueAtTime(Number(!clipperEnabled), end);
      holdRampPoint(wet.level.gain, start).linearRampToValueAtTime(Number(clipperEnabled), end);
      clearTimeout(this.fadeOut);
      this.fadeOut = undefined;

      if (!clipperEnabled) {
        const finish = () => {
          const remaining = end - this.context.immediate();
          if (remaining > 0 && this.context.state === "running") {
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

  readScope(): ClipScope | null {
    if (!this.enabled || !this.wet || this.context.state !== "running") return null;
    this.taps ??= [this.createTap(this.wet.drive), this.createTap(this.wet.restore)];

    this.samples ??= new Float32Array(scopeWindowSamples);
    const samples = this.samples;
    const read = (tap: AnalyserNode) => {
      tap.getFloatTimeDomainData(samples);
      return Array.from({ length: scopePoints }, (_, i) =>
        peakSample(samples, i * samplesPerScopePoint),
      );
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
    if (Math.abs(sample) > Math.abs(peak)) peak = sample;
  }
  return peak;
}
