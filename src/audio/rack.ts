import { Effects } from './effects';
import { Context, connectSeries } from 'tone/build/esm/classes.js';
import { setContext } from 'tone/build/esm/core/Global.js';
import { effects, isEffectOn, type Effect, type Settings } from '@/mix/settings';
import type { Phase } from '@/mix/state';
import { warn } from '@/utils/log';
import { PitchShift } from './pitch';

interface Route {
  source: MediaElementAudioSourceNode;
  order: readonly Effect[];
}

export class AudioRack {
  private readonly nativeContext =
    typeof AudioContext === 'function' ? new AudioContext() : undefined;
  private readonly context = new Context({ context: this.nativeContext, clockSource: 'offline', lookAhead: 0 });
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private rack?: Effects;
  private pitch?: PitchShift;
  private route?: Route;
  constructor(private readonly refresh: () => void) {
    setContext(this.context);
    this.context.on('statechange', refresh);
  }

  resume() {
    if (this.context.state !== 'running') {
      void this.context.resume().catch((error: unknown) => warn('Audio output did not resume.', error));
    }
  }

  apply(media: HTMLMediaElement, settings: Settings): Phase {
    const hasEffects = effects.some((effect) => isEffectOn(effect, settings));
    if (!hasEffects) {
      this.pitch?.tune(0);
      this.bypass();
      return 'live';
    }
    if (this.context.state !== 'running') {
      this.bypass();
      return 'gesture';
    }
    this.pitch ??= new PitchShift(this.context, this.nativeContext, this.refresh);
    this.rack ??= new Effects(this.context, settings.reverbDecay, this.pitch);
    this.rack.tune(settings);
    this.rewire(media, settings.chain, this.rack);
    const pitchState = this.pitch.tune(settings.pitchShift);
    if (settings.pitchShift !== 0 && pitchState === 'error') return 'pitch-error';
    if (settings.pitchShift !== 0 && pitchState === 'loading') return 'pitch-loading';
    return 'live';
  }

  bypass() {
    if (!this.route) return;
    const { source } = this.route;
    source.disconnect();
    source.connect(this.context.rawContext.destination);
    for (const effect of effects) this.rack?.output[effect].disconnect();
    this.route = undefined;
  }

  private rewire(media: HTMLMediaElement, order: readonly Effect[], rack: Effects) {
    const route = this.route;
    if (route?.source.mediaElement === media && route.order.join() === order.join()) return;

    this.bypass();
    let source = this.sources.get(media);
    if (source) source.disconnect();
    else {
      source = this.context.createMediaElementSource(media);
      this.sources.set(media, source);
    }
    let output: AudioNode | Effects['output'][Effect] = source;
    for (const effect of order) {
      connectSeries(output, rack.input[effect]);
      output = rack.output[effect];
    }
    output.connect(this.context.rawContext.destination);
    this.route = { source, order };
  }
}
