import { CrossFade, Gain, connectSeries, type Context } from 'tone/build/esm/classes.js';
import { browser } from 'wxt/browser';
import { warn } from '@/utils/log';
import { pitchWorkletPath } from './pitch-worklet-path';

export class PitchShift {
  readonly input: Gain;
  readonly output: CrossFade;
  private node?: Awaited<ReturnType<typeof import('signalsmith-stretch').default>>;
  private state: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  private target = 0;
  private wet = false;

  constructor(
    private readonly context: Context,
    private readonly nativeContext: AudioContext | undefined,
    private readonly refresh: () => void,
  ) {
    this.input = new Gain({ context });
    this.output = new CrossFade({ context, fade: 0 });
    this.input.connect(this.output.a);
  }

  tune(semitones: number) {
    if (this.target !== semitones) {
      this.target = semitones;
      if (semitones !== 0 && this.state === 'ready') void this.node?.schedule({ semitones });
    }
    if (semitones !== 0 && this.state === 'idle') void this.load();
    this.updateFade();
    return this.state;
  }

  private updateFade() {
    const wet = this.state === 'ready' && this.target !== 0;
    if (this.wet === wet) return;
    this.wet = wet;
    this.output.fade.rampTo(Number(wet), 0.05);
  }

  private fail(error: unknown) {
    this.state = 'error';
    this.updateFade();
    warn('Signalsmith Pitch Shift could not run.', error);
    this.refresh();
  }

  private async load() {
    this.state = 'loading';
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!this.nativeContext?.audioWorklet) throw new Error('AudioWorklet is not available in this context.');
      const { default: createStretch } = await import('signalsmith-stretch');
      createStretch.moduleUrl = new URL(pitchWorkletPath, browser.runtime.getURL('/')).href;
      const initialization = createStretch(this.nativeContext).then(async (node) => {
        if (this.state !== 'loading') return;
        this.node = node;
        node.addEventListener('processorerror', (event) => this.fail(event), { once: true });
        connectSeries(this.input, node, this.output.b);
        const [latency] = await Promise.all([node.latency(), node.schedule({ active: true, semitones: this.target })]);
        await new Promise<void>((resolve) => setTimeout(resolve, latency * 1000));
        if (this.state !== 'loading') return;
        if (this.target !== 0) void node.schedule({ semitones: this.target });
        this.state = 'ready';
        this.updateFade();
        this.refresh();
      });
      await Promise.race([
        initialization,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('The pitch processor did not start.')), 5000);
        }),
      ]);
    } catch (error) {
      if (this.state === 'loading') this.fail(error);
    } finally {
      clearTimeout(timeout);
    }
  }
}
