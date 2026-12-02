import { defaultMix, effects, isEffectOn, type Mix, type Phase, type PlayerState } from '../settings';
import { AudioRack } from './rack';
import { warn } from '../log';

interface Playback {
  media: HTMLMediaElement;
  originalSpeed: number;
  originalPreservesPitch: boolean;
}

const encryptedMedia = new WeakSet<HTMLMediaElement>();

const mediaEvents = ['play', 'pause', 'ended', 'loadedmetadata', 'emptied', 'ratechange', 'encrypted'];

const isLoaded = (media: HTMLMediaElement) =>
  (media.currentSrc || media.srcObject) && media.readyState >= 1 && !media.error;
const isAudible = (media: HTMLMediaElement) => !media.paused && !media.ended && !media.muted && media.volume > 0;

function selectMedia(current?: HTMLMediaElement) {
  const media = Array.from(document.querySelectorAll<HTMLMediaElement>('video, audio')).filter(isLoaded);
  const audible = media.filter(isAudible);
  if (current && audible.includes(current)) return current;
  return audible[0] ?? (current && media.includes(current) ? current : media[0]);
}

function canRouteAudio(media: HTMLMediaElement) {
  if (encryptedMedia.has(media) || media.mediaKeys || media.srcObject || !media.currentSrc) return false;
  const url = new URL(media.currentSrc);
  // Native HLS and opaque cross-origin media can play normally but yield silence to Web Audio.
  return (
    !/\.m3u8?$/i.test(url.pathname) &&
    (url.origin === location.origin || url.protocol === 'data:' || media.crossOrigin !== null)
  );
}

// Splits the pitch target into what the playback rate already gives natively and what needs a shifter.
function planPitch(speed: number, pitch: number) {
  const linkedPitch = speed > 0 ? 12 * Math.log2(speed) : 0;
  const nativePitch = Math.abs(pitch - linkedPitch) < Math.abs(pitch) ? linkedPitch : 0;
  const shifterSemitones = Math.abs(pitch - nativePitch) > 0.02 ? pitch : null;
  return { nativePitch, shifterSemitones };
}

export class Player {
  private mix: Mix = defaultMix;
  private playback?: Playback;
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
      this.release();
      return { ...this.mix, phase: 'off' };
    }

    const media = selectMedia(this.playback?.media);
    if (media !== this.playback?.media) {
      this.switchToMedia(media);
      shouldApplySpeed = true;
    }
    if (!media) return { ...this.mix, phase: 'waiting' };

    if (shouldApplySpeed && media.playbackRate !== settings.speed) media.playbackRate = settings.speed;
    return this.applyEffects(media, shouldApplySpeed);
  }

  private onMediaEvent({ target, type }: Event) {
    if (!(target instanceof HTMLMediaElement)) return;
    if (type === 'encrypted') encryptedMedia.add(target);
    if (this.mix.enabled) this.update(type === 'play' || type === 'loadedmetadata');
  }

  private switchToMedia(media?: HTMLMediaElement) {
    this.release();
    if (media)
      this.playback = { media, originalSpeed: media.playbackRate, originalPreservesPitch: media.preservesPitch };
  }

  private applyEffects(media: HTMLMediaElement, shouldResumeAudio: boolean): PlayerState {
    const { settings } = this.mix;
    const speed = media.playbackRate;
    const { nativePitch, shifterSemitones } = planPitch(speed, settings.pitch);
    const phase = this.routeAudio(media, speed, shifterSemitones, shouldResumeAudio);
    const shifted = phase === 'live' && shifterSemitones !== null;
    media.preservesPitch = !shifted && nativePitch === 0;
    return { ...this.mix, phase, actual: { speed, pitch: shifted ? settings.pitch : nativePitch } };
  }

  private routeAudio(
    media: HTMLMediaElement,
    speed: number,
    shifterSemitones: number | null,
    shouldResumeAudio: boolean,
  ): Phase {
    const { settings } = this.mix;
    const hasEffectOn = effects.some((effect) => isEffectOn(effect, settings));
    if (shifterSemitones === null && !hasEffectOn) {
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
      return this.rack.apply(media, speed, shifterSemitones, settings);
    } catch (error) {
      this.unroutableMedia.add(media);
      this.rack?.bypass();
      warn('Could not route this player through Web Audio.', error);
      return 'audio-error';
    }
  }

  private release() {
    this.rack?.bypass();
    if (!this.playback) return;
    const { media, originalSpeed, originalPreservesPitch } = this.playback;
    this.playback = undefined;
    media.playbackRate = originalSpeed;
    media.preservesPitch = originalPreservesPitch;
  }
}
