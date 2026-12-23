import {
  type EqSettings,
  eqBands,
  eqMatches,
  flatEqGainDb,
  initEq,
} from '@nightcorify/formats/domain/equalizer-settings';
import { millisecondsPerSecond } from '@nightcorify/formats/lib/units';
import { warn } from '@nightcorify/ui/lib/log';
import { type Context, connectSeries, Gain } from 'tone/build/esm/classes.js';
import { holdRampPoint } from '../audio-param-automation';
import { bypassFadeSeconds } from '../effect-transition-timing';
import { eqCoefficients, eqParameters } from './equalizer-response';

export interface EqTuneResult {
  failed: boolean;
  fadingOut: boolean;
}

type EqTarget = EqSettings & { on: boolean };
const offEq: EqTarget = { ...initEq, on: false };
const targetsMatch = (a: EqTarget, b: EqTarget) => a.on === b.on && eqMatches(a, b);

export class Equalizer {
  readonly input: Gain;
  readonly output: Gain;
  private readonly dry: Gain;
  private wet: { filters: IIRFilterNode[]; level: Gain } | undefined;
  private target = offEq;
  private applied = offEq;
  private transition: ReturnType<typeof setTimeout> | undefined;
  private failed = false;
  private readonly context: Context;
  private readonly refresh: () => void;

  constructor(context: Context, refresh: () => void) {
    this.context = context;
    this.refresh = refresh;
    this.input = new Gain({ context });
    this.output = new Gain({ context });
    this.dry = new Gain({ context });
    connectSeries(this.input, this.dry, this.output);
  }

  tune(eq: EqTarget): EqTuneResult {
    this.target = eq;
    this.apply();
    return { failed: this.failed, fadingOut: !eq.on && this.transition !== undefined };
  }

  dispose(): void {
    clearTimeout(this.transition);
    this.transition = undefined;

    const filters = this.wet?.filters ?? [];
    for (const filter of filters) {
      filter.disconnect();
    }

    const gains = [this.input, this.dry, this.output, this.wet?.level];
    for (const gain of gains) {
      gain?.dispose();
    }
  }

  private apply() {
    if (this.transition !== undefined || this.failed || targetsMatch(this.target, this.applied)) {
      return;
    }

    const previous = this.wet;
    const target = this.target;
    this.applied = target;
    try {
      this.wet = this.createWet(target);
    } catch (error) {
      this.failed = true;
      this.wet = undefined;
      warn('The equalizer could not run.', error);
    }
    if (!previous && !this.wet) {
      return;
    }

    const start = this.context.immediate();
    const end = start + bypassFadeSeconds;
    holdRampPoint((previous?.level ?? this.dry).gain, start).linearRampToValueAtTime(0, end);
    holdRampPoint((this.wet?.level ?? this.dry).gain, start).linearRampToValueAtTime(1, end);

    const finish = () => {
      const remaining = end - this.context.immediate();
      if (remaining > 0 && this.context.state === 'running') {
        this.transition = setTimeout(finish, remaining * millisecondsPerSecond);
        return;
      }

      this.transition = undefined;
      if (previous) {
        this.input.disconnect(previous.filters[0]);
        for (const filter of previous.filters) {
          filter.disconnect();
        }

        previous.level.dispose();
      }
      this.apply();
      if (!this.target.on || this.failed) {
        this.refresh();
      }
    };
    this.transition = setTimeout(finish, bypassFadeSeconds * millisecondsPerSecond);
  }

  private createWet(eq: EqTarget) {
    const bands = eq.on ? eqBands.filter((band) => eq[band].gain !== flatEqGainDb) : [];
    if (!bands.length) {
      return;
    }

    const filters = bands.map((band) => {
      const { b0, b1, b2, a1, a2 } = eqCoefficients(band, eqParameters(eq, band), this.context.sampleRate);
      return this.context.rawContext.createIIRFilter([b0, b1, b2], [1, a1, a2]);
    });
    const level = new Gain({ context: this.context, gain: 0 });
    connectSeries(this.input, ...filters, level, this.output);
    return { filters, level };
  }
}
