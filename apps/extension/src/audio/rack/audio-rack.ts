import type { EffectUnit, Settings } from '@nightcorify/formats/domain/mix-settings';
import { type Phase, playerPhase } from '@nightcorify/formats/domain/player-state';
import { warn } from '@nightcorify/ui/lib/log';
import { Context, connectSeries, type ToneAudioNode } from 'tone/build/esm/classes.js';
import { setContext } from 'tone/build/esm/core/Global.js';
import type { ClipScope } from '@/domain/clipper-scope-trace';
import { EffectChain } from './effect-chain';

type MediaSource = AudioNode & { readonly mediaElement: HTMLMediaElement };

interface Route {
  source: MediaSource;
  order: string;
}

export class AudioRack {
  private readonly context: Context;
  private readonly createSource: (media: HTMLMediaElement) => MediaSource;
  private readonly sources = new WeakMap<HTMLMediaElement, MediaSource>();
  private rack: EffectChain | undefined;
  private route: Route | undefined;
  private readonly refresh: () => void;

  constructor(
    refresh: () => void,
    audio?: { context: AudioContext | OfflineAudioContext; createSource: (media: HTMLMediaElement) => MediaSource },
  ) {
    this.refresh = refresh;
    const timing = { clockSource: 'offline', lookAhead: 0 } as const;
    this.context = new Context(audio ? { ...timing, context: audio.context } : timing);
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

  apply(media: HTMLMediaElement, { chain }: Settings): Phase {
    if (!chain.some(({ on }) => on)) {
      const fading = this.rack?.tune(chain, false).fadingOut;
      if (!fading || this.route?.source.mediaElement !== media) {
        this.bypass();
      }

      if (!fading) {
        this.rack?.prune(chain);
      }

      return playerPhase.live;
    }

    if (this.context.state !== 'running') {
      this.bypass();
      return playerPhase.gesture;
    }

    this.rack ??= new EffectChain(this.context, this.refresh);
    const { failed } = this.rack.tune(chain);
    this.rewire(media, chain, this.rack);
    this.rack.prune(chain);
    return failed ? playerPhase.eqError : playerPhase.live;
  }

  readClipScope(unitId: string): ClipScope | null {
    const media = this.route?.source.mediaElement;
    if (!media || media.paused || media.ended || media.muted || media.volume === 0) {
      return null;
    }

    return this.rack?.readScope(unitId) ?? null;
  }

  bypass(): void {
    if (!this.route) {
      return;
    }

    const { source } = this.route;
    source.disconnect();
    source.connect(this.context.rawContext.destination);
    this.rack?.disconnect();
    this.route = undefined;
  }

  private rewire(media: HTMLMediaElement, chain: readonly EffectUnit[], rack: EffectChain) {
    const order = chain.map(({ id }) => id).join();
    const route = this.route;
    if (route?.source.mediaElement === media && route.order === order) {
      return;
    }

    this.bypass();
    let source = this.sources.get(media);
    if (source) {
      source.disconnect();
    } else {
      source = this.createSource(media);
      this.sources.set(media, source);
    }

    let output: AudioNode | ToneAudioNode = source;
    for (const { id } of chain) {
      const nodes = rack.nodes(id);
      if (!nodes) {
        continue;
      }

      connectSeries(output, nodes.input);
      output = nodes.output;
    }

    output.connect(this.context.rawContext.destination);
    this.route = { source, order };
  }
}
