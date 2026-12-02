type PitchModule = 'idle' | 'loading' | 'ready' | 'pitch-error';
type EffectPhase = 'live' | 'loading' | 'gesture' | 'pitch-error';

interface Reverb {
  convolver: ConvolverNode;
  dry: GainNode;
  wet: GainNode;
  mix: number;
}

interface Route {
  source: MediaElementAudioSourceNode;
  shifter?: AudioWorkletNode;
  reverb?: Reverb;
}

export class AudioRack {
  private readonly context = new AudioContext();
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private pitchModule: PitchModule = 'idle';
  private route?: Route;
  private impulse?: AudioBuffer;

  constructor(private readonly processorUrl: string, private readonly refresh: () => void) {
    this.context.addEventListener('statechange', refresh);
  }

  resume() {
    if (this.context.state !== 'running') {
      void this.context.resume().catch((error: unknown) => {
        console.warn('[Nightcorify] Audio output did not resume.', error);
      });
    }
  }

  apply(media: HTMLMediaElement, rate: number, shift: number | null, wetPercent: number): {
    shifted: boolean;
    phase: EffectPhase;
  } {
    const module = shift === null ? 'idle' : this.loadPitchModule();
    const shifted = module === 'ready';
    const phase: EffectPhase = module === 'loading' || module === 'pitch-error' ? module : 'live';

    if ((!shifted && wetPercent === 0) || this.context.state !== 'running') {
      this.bypass();
      return { shifted: false, phase: shifted || wetPercent > 0 ? 'gesture' : phase };
    }

    const wet = wetPercent / 100;
    if (
      this.route?.source.mediaElement !== media ||
      Boolean(this.route.shifter) !== shifted ||
      Boolean(this.route.reverb) !== (wet > 0)
    ) {
      this.bypass();
      this.route = this.connect(media, rate, shifted ? shift : null, wet);
    }

    const { shifter, reverb } = this.route;
    if (shifter && shift !== null) {
      this.param(shifter, 'playbackRate').value = rate;
      this.param(shifter, 'pitchSemitones').value = shift;
    }
    if (reverb && reverb.mix !== wet) {
      const now = this.context.currentTime;
      reverb.mix = wet;
      reverb.dry.gain.cancelScheduledValues(now);
      reverb.wet.gain.cancelScheduledValues(now);
      reverb.dry.gain.setTargetAtTime(1 - wet, now, 0.02);
      reverb.wet.gain.setTargetAtTime(wet, now, 0.02);
    }
    return { shifted, phase };
  }

  bypass() {
    if (!this.route) return;
    const { source, shifter, reverb } = this.route;
    // The element stays owned by its source node until the document unloads.
    source.disconnect();
    source.connect(this.context.destination);
    shifter?.disconnect();
    shifter?.port.close();
    reverb?.convolver.disconnect();
    reverb?.dry.disconnect();
    reverb?.wet.disconnect();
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
    void this.context.audioWorklet.addModule(this.processorUrl).then(
      () => { this.pitchModule = 'ready'; this.refresh(); },
      (error: unknown) => {
        this.pitchModule = 'pitch-error';
        console.warn('[Nightcorify] The pitch processor could not be loaded.', error);
        this.refresh();
      },
    );
    return this.pitchModule;
  }

  private param(node: AudioWorkletNode, name: string) {
    const param = node.parameters.get(name);
    if (!param) throw new Error(`Missing SoundTouch parameter: ${name}`);
    return param;
  }

  private connect(media: HTMLMediaElement, rate: number, shift: number | null, wet: number): Route {
    const context = this.context;
    const shifter = shift === null ? undefined : new AudioWorkletNode(context, 'soundtouch-processor', {
      outputChannelCount: [2],
      parameterData: { pitchSemitones: shift, playbackRate: rate },
    });
    shifter?.addEventListener('processorerror', () => {
      if (this.route?.shifter !== shifter) return;
      console.warn('[Nightcorify] The pitch processor stopped.');
      this.pitchModule = 'pitch-error';
      this.refresh();
    });
    const reverb = wet > 0 ? this.createReverb(wet) : undefined;

    let source = this.sources.get(media);
    if (source) {
      source.disconnect();
    } else {
      source = context.createMediaElementSource(media);
      this.sources.set(media, source);
    }
    if (shifter) source.connect(shifter);
    const output = shifter ?? source;
    if (reverb) {
      output.connect(reverb.dry);
      output.connect(reverb.convolver);
    } else {
      output.connect(context.destination);
    }
    return { source, shifter, reverb };
  }

  private createReverb(wet: number): Reverb {
    const context = this.context;
    const convolver = context.createConvolver();
    if (!this.impulse) {
      const length = Math.round(context.sampleRate * 1.8);
      this.impulse = context.createBuffer(2, length, context.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const samples = this.impulse.getChannelData(channel);
        for (let i = 0; i < length; i++) {
          samples[i] = (2 * Math.random() - 1) * (1 - i / length) ** 3;
        }
      }
    }
    convolver.buffer = this.impulse;
    const dry = context.createGain();
    const wetGain = context.createGain();
    dry.gain.value = 1 - wet;
    wetGain.gain.value = wet;
    convolver.connect(wetGain);
    dry.connect(context.destination);
    wetGain.connect(context.destination);
    return { convolver, dry, wet: wetGain, mix: wet };
  }
}
