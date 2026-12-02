import { defaultMix, effects, isEffectOn, type Mix, type Phase, type PlayerState } from '@/utils/settings';
import { AudioRack } from './rack';
import { warn } from '@/utils/log';
import { canRouteAudio, markEncrypted, Playback } from './playback';

const mediaEvents = ['play', 'pause', 'ended', 'loadedmetadata', 'emptied', 'ratechange', 'encrypted'];

function planPitch(speed: number, pitch: number) {
  const linkedPitch = speed > 0 ? 12 * Math.log2(speed) : 0;
  const nativePitch = Math.abs(pitch - linkedPitch) < Math.abs(pitch) ? linkedPitch : 0;
  const shifterSemitones = Math.abs(pitch - nativePitch) > 0.02 ? pitch : null;
  return { nativePitch, shifterSemitones };
}

export class Player {
  private mix: Mix = defaultMix;
  private readonly playback = new Playback(() => this.rack?.bypass());
  private rack?: AudioRack;
  private readonly unroutableMedia = new WeakSet<HTMLMediaElement>();

  constructor(private readonly processorUrl: string) {
    for (const type of mediaEvents) document.addEventListener(type, (event) => this.onMediaEvent(event), true);
    for (const type of ['click', 'keydown']) {
      document.addEventListener(
        type,
        (event) => {
          if (event.isTrusted) this.rack?.resume();
        },
        { capture: true, passive: true },
      );
    }
  }

  setMix(mix: Mix): PlayerState {
    this.mix = { enabled: mix.enabled, settings: mix.settings };
    return this.update(true);
  }

  update(shouldApplySpeed = false): PlayerState {
    const { enabled, settings } = this.mix;
    if (!enabled) {
      this.playback.release();
      return { ...this.mix, phase: 'off' };
    }

    const { media, changed } = this.playback.refresh();
    if (!media) return { ...this.mix, phase: 'waiting' };

    shouldApplySpeed ||= changed;
    if (shouldApplySpeed && media.playbackRate !== settings.speed) media.playbackRate = settings.speed;
    return this.applyEffects(media, shouldApplySpeed);
  }

  private onMediaEvent({ target, type }: Event) {
    if (!(target instanceof HTMLMediaElement)) return;
    if (type === 'encrypted') markEncrypted(target);
    if (this.mix.enabled) this.update(type === 'play' || type === 'loadedmetadata');
  }

  private applyEffects(media: HTMLMediaElement, shouldResumeAudio: boolean): PlayerState {
    const { settings } = this.mix;
    const speed = media.playbackRate;
    const { nativePitch, shifterSemitones } = planPitch(speed, settings.pitch);
    const routed = this.rack?.hasSource(media) || effects.some((effect) => isEffectOn(effect, settings));
    const pitch = routed ? settings.pitch : shifterSemitones;
    const phase = this.routeAudio(media, pitch, shouldResumeAudio);
    const shifted = phase === 'live' && pitch !== null;
    media.preservesPitch = shifted || phase === 'loading' || nativePitch === 0;
    return {
      ...this.mix,
      phase,
      actual: { speed, pitch: shifted ? settings.pitch : media.preservesPitch ? 0 : nativePitch },
    };
  }

  private routeAudio(media: HTMLMediaElement, shifterSemitones: number | null, shouldResumeAudio: boolean): Phase {
    const { settings } = this.mix;
    if (shifterSemitones === null) {
      this.rack?.bypass();
      return 'live';
    }
    if (!canRouteAudio(media)) {
      this.rack?.bypass();
      return 'limited';
    }
    if (this.unroutableMedia.has(media)) return 'audio-error';
    try {
      this.rack ??= new AudioRack(this.processorUrl, () => {
        this.update();
      });
      if (shouldResumeAudio) this.rack.resume();
      return this.rack.apply(media, shifterSemitones, settings);
    } catch (error) {
      this.unroutableMedia.add(media);
      this.rack?.bypass();
      warn('Could not route this player through Web Audio.', error);
      return 'audio-error';
    }
  }
}
