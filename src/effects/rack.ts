import './quiet-tone';
import { connectSeries, Context, FeedbackDelay, Filter, Reverb, setContext, Vibrato } from 'tone';
import { effects, isEffectOn, type Effect, type Phase, type Settings } from '../settings';
import { warn } from '../log';

type WorkletModule = 'idle' | 'loading' | 'ready' | 'error';

function setParam(node: AudioWorkletNode, name: string, value: number) {
  const param = node.parameters.get(name);
  if (param) param.value = value;
}

function tuneShifter(shifter: AudioWorkletNode, rate: number, semitones: number) {
  setParam(shifter, 'playbackRate', rate);
  setParam(shifter, 'pitchSemitones', semitones);
}

function workletPhase(state: WorkletModule): Phase {
  if (state === 'loading') return 'loading';
  if (state === 'error') return 'pitch-error';
  return 'live';
}

function tuneReverb(reverb: Reverb, wet: number, decay: number) {
  if (reverb.wet.value !== wet) reverb.wet.rampTo(wet, 0.05);
  if (reverb.decay !== decay) reverb.decay = decay;
}

function tuneDelay(delay: FeedbackDelay, wet: number, time: number, feedback: number) {
  delay.wet.rampTo(wet, 0.05);
  delay.delayTime.rampTo(time, 0.05);
  delay.feedback.rampTo(feedback, 0.05);
}

interface Tape {
  muffle: Filter;
  wobble: Vibrato;
}

function tuneTape(tape: Tape, toneKhz: number, wow: number) {
  tape.muffle.frequency.rampTo(toneKhz * 1000, 0.05);
  tape.wobble.depth.value = 0.3 * wow;
}

interface Route {
  source: MediaElementAudioSourceNode;
  shifter?: AudioWorkletNode;
  tape?: Tape;
  delay?: FeedbackDelay;
  reverb?: Reverb;
  order: readonly Effect[];
}

type Chain = Omit<Route, 'source'>;

export class AudioRack {
  private readonly context = new AudioContext();
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private workletModule: WorkletModule = 'idle';
  private shifter?: AudioWorkletNode;
  private tape?: Tape;
  private delay?: FeedbackDelay;
  private reverb?: Reverb;
  private route?: Route;

  constructor(
    private readonly processorUrl: string,
    private readonly refresh: () => void,
  ) {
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
    const { phase, shifter } = this.shifterFor(shifterSemitones !== null);
    const on = (effect: Effect) => isEffectOn(effect, settings);
    const wet = settings.reverb / 100;
    const echo = settings.delay / 100;
    const feedback = settings.delayFeedback / 100;
    if (!shifter && !effects.some(on)) {
      this.bypass();
      return phase;
    }
    if (this.context.state !== 'running') {
      this.bypass();
      return 'gesture';
    }

    if (on('reverb')) this.reverb ??= new Reverb({ decay: settings.reverbDecay, wet });
    if (on('tape'))
      this.tape ??= {
        muffle: new Filter({ type: 'lowpass', frequency: 20000, Q: 0 }),
        wobble: new Vibrato({ frequency: 0.5, depth: 0, maxDelay: 0.02 }),
      };
    if (on('delay')) this.delay ??= new FeedbackDelay({ delayTime: settings.delayTime, feedback, wet: echo });
    const reverb = on('reverb') ? this.reverb : undefined;
    const tape = on('tape') ? this.tape : undefined;
    const delay = on('delay') ? this.delay : undefined;
    this.rewireIfChanged(media, { shifter, tape, delay, reverb, order: settings.chain });
    if (shifter && shifterSemitones !== null) tuneShifter(shifter, rate, shifterSemitones);
    if (reverb) tuneReverb(reverb, wet, settings.reverbDecay);
    if (tape) tuneTape(tape, settings.tapeTone, settings.tapeWow / 100);
    if (delay) tuneDelay(delay, echo, settings.delayTime, feedback);
    return phase;
  }

  bypass() {
    if (!this.route) return;
    const { source, shifter, tape, delay, reverb } = this.route;
    source.disconnect();
    source.connect(this.context.destination);
    shifter?.disconnect();
    tape?.muffle.disconnect();
    tape?.wobble.disconnect();
    delay?.disconnect();
    reverb?.disconnect();
    this.route = undefined;
  }

  private shifterFor(needsShifter: boolean): { phase: Phase; shifter?: AudioWorkletNode } {
    if (!needsShifter) return { phase: 'live' };
    const state = this.loadWorkletModule();
    return { phase: workletPhase(state), shifter: state === 'ready' ? this.shifter : undefined };
  }

  private loadWorkletModule(): WorkletModule {
    if (this.workletModule !== 'idle') return this.workletModule;
    if (!this.context.audioWorklet) {
      warn('AudioWorklet is unavailable in this document.');
      this.workletModule = 'error';
      return this.workletModule;
    }
    this.workletModule = 'loading';
    void this.createShifter().then(
      (shifter) => {
        this.shifter = shifter;
        this.setWorkletModule('ready');
      },
      (error: unknown) => {
        warn('The effect processors could not be loaded.', error);
        this.setWorkletModule('error');
      },
    );
    return this.workletModule;
  }

  private async createShifter(): Promise<AudioWorkletNode> {
    await this.context.audioWorklet.addModule(this.processorUrl);
    const shifter = new AudioWorkletNode(this.context, 'soundtouch-processor', { outputChannelCount: [2] });
    shifter.addEventListener('processorerror', () => {
      warn('An effect processor stopped.');
      this.setWorkletModule('error');
    });
    return shifter;
  }

  private setWorkletModule(state: WorkletModule) {
    this.workletModule = state;
    this.refresh();
  }

  private rewireIfChanged(media: HTMLMediaElement, chain: Chain) {
    const route = this.route;
    if (
      route?.source.mediaElement === media &&
      route.shifter === chain.shifter &&
      route.tape === chain.tape &&
      route.delay === chain.delay &&
      route.reverb === chain.reverb &&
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
    const { shifter, tape, delay, reverb, order } = chain;
    const nodesOf: Record<Effect, (Filter | Vibrato | FeedbackDelay | Reverb | AudioWorkletNode | undefined)[]> = {
      tape: [tape?.muffle, tape?.wobble],
      delay: [delay],
      reverb: [reverb],
    };
    const nodes = [source, shifter, ...order.flatMap((effect) => nodesOf[effect])].filter((node) => node !== undefined);
    connectSeries(...nodes, this.context.destination);
    return { source, ...chain };
  }
}
