import './quiet-tone';
import type { SoundTouchNode } from '@soundtouchjs/audio-worklet';
import { connectSeries, Context, Reverb, setContext } from 'tone';
import type { Phase } from '../settings';

type PitchModule = 'idle' | 'loading' | 'ready' | 'pitch-error';

interface Route {
  source: MediaElementAudioSourceNode;
  shifter?: SoundTouchNode;
  reverb?: Reverb;
}

export class AudioRack {
  private readonly context = new AudioContext();
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private pitchModule: PitchModule = 'idle';
  // Effects are built once and rewired: a disconnected worklet keeps running until the page unloads.
  private shifter?: SoundTouchNode;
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

  apply(media: HTMLMediaElement, rate: number, shift: number | null, wetPercent: number): Phase {
    const pitch = shift === null ? 'idle' : this.loadPitchModule();
    const phase: Phase = pitch === 'loading' || pitch === 'pitch-error' ? pitch : 'live';
    const shifter = pitch === 'ready' ? this.shifter : undefined;
    const wet = wetPercent / 100;
    if (!shifter && wet === 0) {
      this.bypass();
      return phase;
    }
    if (this.context.state !== 'running') {
      this.bypass();
      return 'gesture';
    }

    if (wet > 0) this.reverb ??= new Reverb({ decay: 1.8, wet });
    const reverb = wet > 0 ? this.reverb : undefined;
    if (this.route?.source.mediaElement !== media || this.route.shifter !== shifter || this.route.reverb !== reverb) {
      this.bypass();
      this.route = this.connect(media, shifter, reverb);
    }
    if (shifter && shift !== null) {
      shifter.playbackRate.value = rate;
      shifter.pitchSemitones.value = shift;
    }
    if (reverb && reverb.wet.value !== wet) reverb.wet.rampTo(wet, 0.05);
    return phase;
  }

  bypass() {
    if (!this.route) return;
    const { source, shifter, reverb } = this.route;
    // The element stays owned by its source node until the document unloads.
    source.disconnect();
    source.connect(this.context.destination);
    shifter?.disconnect();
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
    // Lazy: SoundTouchNode subclasses AudioWorkletNode, which Firefox hides on insecure pages.
    void import('@soundtouchjs/audio-worklet')
      .then(async ({ SoundTouchNode }) => {
        await SoundTouchNode.register(this.context, this.processorUrl);
        return new SoundTouchNode({ context: this.context });
      })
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

  private connect(media: HTMLMediaElement, shifter?: SoundTouchNode, reverb?: Reverb): Route {
    let source = this.sources.get(media);
    if (source) {
      source.disconnect();
    } else {
      source = this.context.createMediaElementSource(media);
      this.sources.set(media, source);
    }
    connectSeries(...[source, shifter, reverb].filter((node) => node !== undefined), this.context.destination);
    return { source, shifter, reverb };
  }
}
