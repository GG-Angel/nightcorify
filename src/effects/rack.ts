import './quiet-tone';
import { connectSeries, Context, Filter, Reverb, setContext, Vibrato } from 'tone';
import type { Phase } from '../settings';

type PitchModule = 'idle' | 'loading' | 'ready' | 'pitch-error';

function setParam(node: AudioWorkletNode, name: string, value: number) {
  const param = node.parameters.get(name);
  if (param) param.value = value;
}

interface Tape {
  muffle: Filter;
  wobble: Vibrato;
}

interface Route {
  source: MediaElementAudioSourceNode;
  shifter?: AudioWorkletNode;
  tape?: Tape;
  reverb?: Reverb;
}

export class AudioRack {
  private readonly context = new AudioContext();
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private pitchModule: PitchModule = 'idle';
  // Effects are built once and rewired: a disconnected worklet keeps running until the page unloads.
  private shifter?: AudioWorkletNode;
  private tape?: Tape;
  private reverb?: Reverb;
  private route?: Route;

  constructor(private readonly processorUrl: string, private readonly refresh: () => void) {
    // Effects only need parameter automation, so skip Tone's Transport clock and its lookahead.
    setContext(new Context({ context: this.context, clockSource: 'offline', lookAhead: 0 }));
    this.context.addEventListener('statechange', refresh);
  }

  resume() {
    if (this.context.state !== 'running') {
      void this.context.resume().catch((error: unknown) => {
        console.warn('[Nightcorify] Audio output did not resume.', error);
      });
    }
  }

  apply(media: HTMLMediaElement, rate: number, shift: number | null, wetPercent: number, tapePercent: number): Phase {
    const pitch = shift === null ? 'idle' : this.loadPitchModule();
    const phase: Phase = pitch === 'loading' || pitch === 'pitch-error' ? pitch : 'live';
    const shifter = pitch === 'ready' ? this.shifter : undefined;
    const wet = wetPercent / 100;
    const wear = tapePercent / 100;
    if (!shifter && wet === 0 && wear === 0) {
      this.bypass();
      return phase;
    }
    if (this.context.state !== 'running') {
      this.bypass();
      return 'gesture';
    }

    if (wet > 0) this.reverb ??= new Reverb({ decay: 1.8, wet });
    const reverb = wet > 0 ? this.reverb : undefined;
    if (wear > 0) {
      this.tape ??= {
        muffle: new Filter({ type: 'lowpass', frequency: 20000, Q: 0 }),
        // A slow wow, like a worn tape transport; maxDelay sets how far the pitch can drift.
        wobble: new Vibrato({ frequency: 0.5, depth: 0, maxDelay: 0.02 }),
      };
    }
    const tape = wear > 0 ? this.tape : undefined;
    const route = this.route;
    if (route?.source.mediaElement !== media || route.shifter !== shifter || route.tape !== tape || route.reverb !== reverb) {
      this.bypass();
      this.route = this.connect(media, shifter, tape, reverb);
    }
    if (shifter && shift !== null) {
      setParam(shifter, 'playbackRate', rate);
      setParam(shifter, 'pitchSemitones', shift);
    }
    if (reverb && reverb.wet.value !== wet) reverb.wet.rampTo(wet, 0.05);
    if (tape) {
      // Full wear cuts everything above about 2.5 kHz and drifts by roughly 15 cents.
      tape.muffle.frequency.rampTo(20000 * (2500 / 20000) ** wear, 0.05);
      tape.wobble.depth.value = 0.3 * wear;
    }
    return phase;
  }

  bypass() {
    if (!this.route) return;
    const { source, shifter, tape, reverb } = this.route;
    // The element stays owned by its source node until the document unloads.
    source.disconnect();
    source.connect(this.context.destination);
    shifter?.disconnect();
    tape?.muffle.disconnect();
    tape?.wobble.disconnect();
    reverb?.disconnect();
    this.route = undefined;
  }

  private loadPitchModule(): PitchModule {
    if (this.pitchModule !== 'idle') return this.pitchModule;
    if (!this.context.audioWorklet) {
      console.warn('[Nightcorify] AudioWorklet is unavailable in this document.');
      this.pitchModule = 'pitch-error';
      return this.pitchModule;
    }
    this.pitchModule = 'loading';
    void this.context.audioWorklet.addModule(this.processorUrl)
      // Not SoundTouchNode: it always sends processorOptions, and Firefox cannot clone an object
      // made in a content script ("The object could not be cloned"). The processor's defaults match.
      .then(() => new AudioWorkletNode(this.context, 'soundtouch-processor', { outputChannelCount: [2] }))
      .then(
        (shifter) => {
          shifter.addEventListener('processorerror', () => {
            console.warn('[Nightcorify] The pitch processor stopped.');
            this.pitchModule = 'pitch-error';
            this.refresh();
          });
          this.shifter = shifter;
          this.pitchModule = 'ready';
          this.refresh();
        },
        (error: unknown) => {
          this.pitchModule = 'pitch-error';
          console.warn('[Nightcorify] The pitch processor could not be loaded.', error);
          this.refresh();
        },
      );
    return this.pitchModule;
  }

  private connect(media: HTMLMediaElement, shifter?: AudioWorkletNode, tape?: Tape, reverb?: Reverb): Route {
    let source = this.sources.get(media);
    if (source) {
      source.disconnect();
    } else {
      source = this.context.createMediaElementSource(media);
      this.sources.set(media, source);
    }
    const nodes = [source, shifter, tape?.muffle, tape?.wobble, reverb].filter((node) => node !== undefined);
    connectSeries(...nodes, this.context.destination);
    return { source, shifter, tape, reverb };
  }
}
