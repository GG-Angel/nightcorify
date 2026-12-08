import { CrossFade, Gain, connectSeries, type Context } from 'tone/build/esm/classes.js';
import { browser } from 'wxt/browser';
import { effectBypass } from '@/domain/mix-settings';
import { warn } from '@/lib/log';
import { millisecondsPerSecond } from '@/lib/units';
import { pitchWorkletPath } from './pitch-worklet-path';
import { rampEffect } from '../audio-param-automation';

export const pitchStatus = { idle: 'idle', loading: 'loading', ready: 'ready', error: 'error' } as const;
type PitchStatus = (typeof pitchStatus)[keyof typeof pitchStatus];
const pitchStartupTimeoutMs = 5000;
const bypassSemitones = effectBypass.pitch.pitchShift;

export class PitchShift {
  readonly input: Gain;
  readonly output: CrossFade;
  private node: Awaited<ReturnType<typeof import('signalsmith-stretch').default>> | undefined;
  private state: PitchStatus = pitchStatus.idle;
  private target = bypassSemitones;
  private wet = false;
  private readonly nativeContext: AudioContext | undefined;
  private readonly refresh: () => void;

  constructor(context: Context, nativeContext: AudioContext | undefined, refresh: () => void) {
    this.nativeContext = nativeContext;
    this.refresh = refresh;
    this.input = new Gain({ context });
    this.output = new CrossFade({ context, fade: 0 });
    this.input.connect(this.output.a);
  }

  tune(semitones: number): PitchStatus {
    if (this.target !== semitones) {
      this.target = semitones;
      if (semitones !== bypassSemitones && this.state === pitchStatus.ready) void this.node?.schedule({ semitones });
    }
    if (semitones !== bypassSemitones && this.state === pitchStatus.idle) void this.load();
    this.updateFade();
    return this.state;
  }

  private updateFade() {
    const wet = this.state === pitchStatus.ready && this.target !== bypassSemitones;
    if (this.wet === wet) return;
    this.wet = wet;
    rampEffect(this.output.fade, Number(wet));
  }

  private fail(error: unknown) {
    this.state = pitchStatus.error;
    this.updateFade();
    warn('Signalsmith Pitch Shift could not run.', error);
    this.refresh();
  }

  private async load() {
    this.state = pitchStatus.loading;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!this.nativeContext?.audioWorklet) throw new Error('AudioWorklet is not available in this context.');
      const { default: createStretch } = await import('signalsmith-stretch');
      createStretch.moduleUrl = new URL(pitchWorkletPath, browser.runtime.getURL('/')).href;

      const initialization = createStretch(this.nativeContext).then(async (node) => {
        if (this.state !== pitchStatus.loading) return;
        this.node = node;
        node.addEventListener('processorerror', (event) => this.fail(event), { once: true });
        connectSeries(this.input, node, this.output.b);

        const [latency] = await Promise.all([node.latency(), node.schedule({ active: true, semitones: this.target })]);
        await new Promise<void>((resolve) => setTimeout(resolve, latency * millisecondsPerSecond));
        if (this.state !== pitchStatus.loading) return;
        if (this.target !== bypassSemitones) void node.schedule({ semitones: this.target });
        this.state = pitchStatus.ready;
        this.updateFade();
        this.refresh();
      });

      await Promise.race([
        initialization,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('The pitch processor did not start.')), pitchStartupTimeoutMs);
        }),
      ]);
    } catch (error) {
      if (this.state === pitchStatus.loading) this.fail(error);
    } finally {
      clearTimeout(timeout);
    }
  }
}
