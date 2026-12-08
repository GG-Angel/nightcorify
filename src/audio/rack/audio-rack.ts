import { Context, connectSeries } from 'tone/build/esm/classes.js';
import { setContext } from 'tone/build/esm/core/Global.js';
import { isEffectAvailable } from '@/domain/effect-availability';
import { effectBypass, effectId, isEffectOn, type Effect, type Settings } from '@/domain/mix-settings';
import { playerPhase, type Phase } from '@/domain/player-state';
import { warn } from '@/lib/log';
import { EffectChain } from './effect-chain';
import { PitchShift, pitchStatus } from '../effects/pitch-shift/pitch-shift';
import type { ClipScope } from '@/domain/clipper-scope-trace';

type MediaSource = AudioNode & { readonly mediaElement: HTMLMediaElement };

interface Route {
  source: MediaSource;
  order: readonly Effect[];
}

export class AudioRack {
  private readonly nativeContext: AudioContext | undefined;
  private readonly context: Context;
  private readonly createSource: (media: HTMLMediaElement) => MediaSource;
  private readonly sources = new WeakMap<HTMLMediaElement, MediaSource>();
  private rack: EffectChain | undefined;
  private pitch: PitchShift | undefined;
  private route: Route | undefined;
  private readonly refresh: () => void;

  constructor(
    refresh: () => void,
    audio?: { context: AudioContext | OfflineAudioContext; createSource: (media: HTMLMediaElement) => MediaSource },
  ) {
    this.refresh = refresh;
    const context =
      audio?.context ??
      (!import.meta.env.FIREFOX && typeof AudioContext === 'function' ? new AudioContext() : undefined);
    this.nativeContext = typeof AudioContext === 'function' && context instanceof AudioContext ? context : undefined;
    const timing = { clockSource: 'offline', lookAhead: 0 } as const;
    this.context = new Context(context ? { ...timing, context } : timing);
    this.createSource = audio?.createSource ?? ((media) => this.context.createMediaElementSource(media));
    setContext(this.context);
    this.context.on('statechange', refresh);
  }

  get sampleRate(): number {
    return this.context.sampleRate;
  }

  resume(): void {
    if (this.context.state !== 'running') {
      void this.context.resume().catch((error: unknown) => warn('Audio output did not resume.', error));
    }
  }

  apply(media: HTMLMediaElement, settings: Settings): Phase {
    const order = settings.chain.filter(isEffectAvailable);
    const hasEffects = order.some((effect) => isEffectOn(effect, settings));
    if (!hasEffects) {
      this.pitch?.tune(effectBypass.pitch.pitchShift);
      const eqFading = this.rack?.tuneEq(settings).fadingOut;
      const clipperFading = this.rack?.clipper.tune(settings);
      if ((!eqFading && !clipperFading) || this.route?.source.mediaElement !== media) this.bypass();
      return playerPhase.live;
    }

    if (this.context.state !== 'running') {
      this.bypass();
      return playerPhase.gesture;
    }

    if (!import.meta.env.FIREFOX) this.pitch ??= new PitchShift(this.context, this.nativeContext, this.refresh);
    this.rack ??= new EffectChain(this.context, settings.reverbDecay, this.refresh);
    this.rack.tune(settings);
    this.rack.clipper.tune(settings);
    const eqState = this.rack.tuneEq(settings);
    this.rewire(media, order, this.rack);

    const pitchState = this.pitch?.tune(settings.pitchShift);
    const pitchEnabled = isEffectOn(effectId.pitch, settings);
    if (pitchEnabled && pitchState === pitchStatus.error) return playerPhase.pitchError;
    if (settings.eq.enabled && eqState.failed) return playerPhase.eqError;
    if (pitchEnabled && pitchState === pitchStatus.loading) return playerPhase.pitchLoading;
    return playerPhase.live;
  }

  readClipScope(): ClipScope | null {
    const media = this.route?.source.mediaElement;
    if (!media || media.paused || media.ended || media.muted || media.volume === 0) return null;
    return this.rack?.clipper.readScope() ?? null;
  }

  bypass(): void {
    if (!this.route) return;
    const { source } = this.route;
    source.disconnect();
    source.connect(this.context.rawContext.destination);
    this.pitch?.output.disconnect();
    if (this.rack) for (const output of Object.values(this.rack.output)) output.disconnect();
    this.route = undefined;
  }

  private rewire(media: HTMLMediaElement, order: readonly Effect[], rack: EffectChain) {
    const route = this.route;
    if (route?.source.mediaElement === media && route.order.join() === order.join()) return;

    this.bypass();
    let source = this.sources.get(media);
    if (source) source.disconnect();
    else {
      source = this.createSource(media);
      this.sources.set(media, source);
    }

    let output: AudioNode | EffectChain['output'][keyof EffectChain['output']] = source;
    for (const effect of order) {
      if (effect === effectId.pitch) {
        if (!this.pitch) continue;
        connectSeries(output, this.pitch.input);
        output = this.pitch.output;
      } else {
        connectSeries(output, rack.input[effect]);
        output = rack.output[effect];
      }
    }

    output.connect(this.context.rawContext.destination);
    this.route = { source, order };
  }
}
