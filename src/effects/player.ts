import { presets, type Mix, type Phase, type PlayerState } from '../settings';
import { AudioRack } from './rack';

interface Playback {
  media: HTMLMediaElement;
  speed: number;
  preservesPitch: boolean;
}

function selectMedia(current?: HTMLMediaElement) {
  const media = Array.from(document.querySelectorAll<HTMLMediaElement>('video, audio'))
    .filter((element) => (element.currentSrc || element.srcObject) && element.readyState >= 1 && !element.error);
  const audible = media.filter((element) => !element.paused && !element.ended && !element.muted && element.volume > 0);
  if (current && audible.includes(current)) return current;
  return audible[0] ?? (current && media.includes(current) ? current : media[0]);
}

function canRouteAudio(media: HTMLMediaElement) {
  if (media.mediaKeys || media.srcObject || !media.currentSrc) return false;
  const url = new URL(media.currentSrc);
  // Native HLS and opaque cross-origin media can play normally but yield silence to Web Audio.
  return !/\.m3u8?$/i.test(url.pathname) &&
    (url.origin === location.origin || url.protocol === 'data:' || media.crossOrigin !== null);
}

export class Player {
  private mix: Mix = { enabled: false, settings: { ...presets.nightcore } };
  private playback?: Playback;
  private rack?: AudioRack;
  private readonly encrypted = new WeakSet<HTMLMediaElement>();
  private readonly failed = new WeakSet<HTMLMediaElement>();

  constructor(private readonly processorUrl: string) {
    for (const type of ['play', 'pause', 'ended', 'loadedmetadata', 'emptied', 'ratechange', 'encrypted']) {
      document.addEventListener(type, (event) => {
        if (!(event.target instanceof HTMLMediaElement)) return;
        if (type === 'encrypted') this.encrypted.add(event.target);
        if (this.mix.enabled) this.update(type === 'play' || type === 'loadedmetadata');
      }, true);
    }
    for (const type of ['click', 'keydown']) {
      document.addEventListener(type, (event) => {
        if (event.isTrusted) this.rack?.resume();
      }, { capture: true, passive: true });
    }
  }

  setMix(mix: Mix): PlayerState {
    this.mix = { enabled: mix.enabled, settings: mix.settings };
    return this.update(true, mix.enabled);
  }

  update(setRate = false, resume = false): PlayerState {
    const { enabled, settings } = this.mix;
    if (!enabled) {
      this.release();
      return { ...this.mix, phase: 'off' };
    }

    const media = selectMedia(this.playback?.media);
    if (media !== this.playback?.media) {
      this.release();
      if (media) {
        this.playback = { media, speed: media.playbackRate, preservesPitch: media.preservesPitch };
        setRate = true;
      }
    }
    if (!media) return { ...this.mix, phase: 'waiting' };

    if (setRate && media.playbackRate !== settings.speed) media.playbackRate = settings.speed;
    return this.applyEffects(media, resume || setRate);
  }

  private applyEffects(media: HTMLMediaElement, resume: boolean): PlayerState {
    const { settings } = this.mix;
    const speed = media.playbackRate;
    const linkedPitch = speed > 0 ? 12 * Math.log2(speed) : 0;
    const nativePitch = Math.abs(settings.pitch - linkedPitch) < Math.abs(settings.pitch) ? linkedPitch : 0;
    const shift = Math.abs(settings.pitch - nativePitch) > 0.02 ? settings.pitch : null;
    const report = (phase: Phase, shifted = false): PlayerState => {
      media.preservesPitch = !shifted && nativePitch === 0;
      return { ...this.mix, phase, actual: { speed, pitch: shifted ? settings.pitch : nativePitch } };
    };
    if (shift === null && settings.reverb === 0) {
      this.rack?.bypass();
      return report('live');
    }
    if (!canRouteAudio(media) || this.encrypted.has(media)) {
      this.rack?.bypass();
      return report('limited');
    }

    if (!this.failed.has(media)) {
      try {
        this.rack ??= new AudioRack(this.processorUrl, () => { this.update(); });
        if (resume) this.rack.resume();
        const { shifted, phase } = this.rack.apply(media, speed, shift, settings.reverb);
        return report(phase, shifted);
      } catch (error) {
        this.failed.add(media);
        this.rack?.bypass();
        console.warn('[Nightcorify] Could not route this player through Web Audio.', error);
      }
    }
    return report('audio-error');
  }

  private release() {
    this.rack?.bypass();
    if (!this.playback) return;
    const { media, speed, preservesPitch } = this.playback;
    this.playback = undefined;
    media.playbackRate = speed;
    media.preservesPitch = preservesPitch;
  }
}
