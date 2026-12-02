import './quiet-tone';
import { connectSeries, Context, Filter, Reverb, setContext, Vibrato } from 'tone';
import { isEffectOn, type Effect, type Phase, type Settings } from '../settings';
import { warn } from '../log';

type WorkletModule = 'idle' | 'loading' | 'ready' | 'error';

interface Worklets {
  shifter: AudioWorkletNode;
  lofi: AudioWorkletNode;
}

function setParam(node: AudioWorkletNode, name: string, value: number) {
  const param = node.parameters.get(name);
  if (param) param.value = value;
}

function tuneShifter(shifter: AudioWorkletNode, rate: number, semitones: number) {
  setParam(shifter, 'playbackRate', rate);
  setParam(shifter, 'pitchSemitones', semitones);
}

function workletPhase(state: WorkletModule, needsShifter: boolean): Phase {
  if (state === 'loading') return 'loading';
  if (state === 'error') return needsShifter ? 'pitch-error' : 'audio-error';
  return 'live';
}

function tuneReverb(reverb: Reverb, wet: number, decay: number) {
  if (reverb.wet.value !== wet) reverb.wet.rampTo(wet, 0.05);
  // Each new decay renders a fresh impulse, so only set it when it changes.
  if (reverb.decay !== decay) reverb.decay = decay;
}

function tuneLofi(lofi: AudioWorkletNode, { lofiBits, lofiRate, lofiNoise }: Settings) {
  setParam(lofi, 'bits', lofiBits);
  setParam(lofi, 'rate', lofiRate);
  setParam(lofi, 'noise', lofiNoise / 100);
}

interface Tape {
  muffle: Filter;
  wobble: Vibrato;
}

function wearTape(tape: Tape, wear: number) {
  // Full wear cuts everything above about 2.5 kHz and drifts by roughly 15 cents.
  tape.muffle.frequency.rampTo(20000 * (2500 / 20000) ** wear, 0.05);
  tape.wobble.depth.value = 0.3 * wear;
}

interface Route {
  source: MediaElementAudioSourceNode;
  shifter?: AudioWorkletNode;
  tape?: Tape;
  reverb?: Reverb;
  lofi?: AudioWorkletNode;
  order: readonly Effect[];
}

type Chain = Omit<Route, 'source'>;

export class AudioRack {
  private readonly context = new AudioContext();
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private workletModule: WorkletModule = 'idle';
  // Effects are built once and rewired: a disconnected worklet keeps running until the page unloads.
  private worklets?: Worklets;
  private tape?: Tape;
  private reverb?: Reverb;
  private route?: Route;

  constructor(
    private readonly processorUrl: string,
    private readonly refresh: () => void,
  ) {
    // Effects only need parameter automation, so skip Tone's Transport clock and its lookahead.
    setContext(new Context({ context: this.context, clockSource: 'offline', lookAhead: 0 }));
    this.context.addEventListener('statechange', refresh);
  }

  resume() {
    if (this.context.state !== 'running') {
      void this.context.resume().catch((error: unknown) => {
        warn('Audio output did not resume.', error);
      });
    }
  }

  apply(media: HTMLMediaElement, rate: number, shifterSemitones: number | null, settings: Settings): Phase {
    const { phase, shifter, lofi } = this.workletsFor(shifterSemitones !== null, isEffectOn('lofi', settings));
    const wet = settings.reverb / 100;
    const wear = settings.tape / 100;
    if (!shifter && !lofi && wet === 0 && wear === 0) {
      this.bypass();
      return phase;
    }
    if (this.context.state !== 'running') {
      this.bypass();
      return 'gesture';
    }

    const reverb = wet > 0 ? this.getOrCreateReverb(wet, settings.reverbDecay) : undefined;
    const tape = wear > 0 ? this.getOrCreateTape() : undefined;
    this.rewireIfChanged(media, { shifter, tape, reverb, lofi, order: settings.chain });
    if (shifter && shifterSemitones !== null) tuneShifter(shifter, rate, shifterSemitones);
    if (reverb) tuneReverb(reverb, wet, settings.reverbDecay);
    if (tape) wearTape(tape, wear);
    if (lofi) tuneLofi(lofi, settings);
    return phase;
  }

  bypass() {
    if (!this.route) return;
    const { source, shifter, tape, reverb, lofi } = this.route;
    // The element stays owned by its source node until the document unloads.
    source.disconnect();
    source.connect(this.context.destination);
    shifter?.disconnect();
    tape?.muffle.disconnect();
    tape?.wobble.disconnect();
    reverb?.disconnect();
    lofi?.disconnect();
    this.route = undefined;
  }

  private workletsFor(
    needsShifter: boolean,
    needsLofi: boolean,
  ): { phase: Phase; shifter?: AudioWorkletNode; lofi?: AudioWorkletNode } {
    if (!needsShifter && !needsLofi) return { phase: 'live' };
    const state = this.loadWorkletModule();
    const worklets = state === 'ready' ? this.worklets : undefined;
    return {
      phase: workletPhase(state, needsShifter),
      shifter: needsShifter ? worklets?.shifter : undefined,
      lofi: needsLofi ? worklets?.lofi : undefined,
    };
  }

  private loadWorkletModule(): WorkletModule {
    if (this.workletModule !== 'idle') return this.workletModule;
    if (!this.context.audioWorklet) {
      warn('AudioWorklet is unavailable in this document.');
      this.workletModule = 'error';
      return this.workletModule;
    }
    this.workletModule = 'loading';
    void this.createWorklets().then(
      (worklets) => {
        this.worklets = worklets;
        this.setWorkletModule('ready');
      },
      (error: unknown) => {
        warn('The effect processors could not be loaded.', error);
        this.setWorkletModule('error');
      },
    );
    return this.workletModule;
  }

  private async createWorklets(): Promise<Worklets> {
    await this.context.audioWorklet.addModule(this.processorUrl);
    // Not SoundTouchNode: it always sends processorOptions, and Firefox cannot clone an object
    // made in a content script ("The object could not be cloned"). The processor's defaults match.
    const shifter = new AudioWorkletNode(this.context, 'soundtouch-processor', { outputChannelCount: [2] });
    const lofi = new AudioWorkletNode(this.context, 'lofi-processor');
    for (const node of [shifter, lofi]) {
      node.addEventListener('processorerror', () => {
        warn('An effect processor stopped.');
        this.setWorkletModule('error');
      });
    }
    return { shifter, lofi };
  }

  private setWorkletModule(state: WorkletModule) {
    this.workletModule = state;
    this.refresh();
  }

  private getOrCreateReverb(initialWet: number, initialDecay: number) {
    this.reverb ??= new Reverb({ decay: initialDecay, wet: initialWet });
    return this.reverb;
  }

  private getOrCreateTape() {
    this.tape ??= {
      muffle: new Filter({ type: 'lowpass', frequency: 20000, Q: 0 }),
      // A slow wow, like a worn tape transport; maxDelay sets how far the pitch can drift.
      wobble: new Vibrato({ frequency: 0.5, depth: 0, maxDelay: 0.02 }),
    };
    return this.tape;
  }

  private rewireIfChanged(media: HTMLMediaElement, chain: Chain) {
    const route = this.route;
    if (
      route?.source.mediaElement === media &&
      route.shifter === chain.shifter &&
      route.tape === chain.tape &&
      route.reverb === chain.reverb &&
      route.lofi === chain.lofi &&
      route.order.join() === chain.order.join()
    )
      return;
    this.bypass();
    this.route = this.connect(media, chain);
  }

  private disconnectedSourceFor(media: HTMLMediaElement) {
    let source = this.sources.get(media);
    if (source) {
      source.disconnect();
    } else {
      source = this.context.createMediaElementSource(media);
      this.sources.set(media, source);
    }
    return source;
  }

  private connect(media: HTMLMediaElement, chain: Chain): Route {
    const source = this.disconnectedSourceFor(media);
    const { shifter, tape, reverb, lofi, order } = chain;
    const nodesOf: Record<Effect, (Filter | Vibrato | Reverb | AudioWorkletNode | undefined)[]> = {
      tape: [tape?.muffle, tape?.wobble],
      reverb: [reverb],
      lofi: [lofi],
    };
    // The shifter stays at the head: speed and pitch are pinned above the chain.
    const nodes = [source, shifter, ...order.flatMap((effect) => nodesOf[effect])].filter((node) => node !== undefined);
    connectSeries(...nodes, this.context.destination);
    return { source, ...chain };
  }
}
