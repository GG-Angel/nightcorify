// Media selection gives priority to audible elements and checks if Web Audio can process them.

const encryptedMedia = new WeakSet<HTMLMediaElement>();

const isLoaded = (media: HTMLMediaElement) =>
  (media.currentSrc || media.srcObject) && media.readyState >= HTMLMediaElement.HAVE_METADATA && !media.error;
const isAudible = (media: HTMLMediaElement) => !media.paused && !media.ended && !media.muted && media.volume > 0;

export function markEncrypted(media: HTMLMediaElement): void {
  encryptedMedia.add(media);
}

export function canRouteAudio(media: HTMLMediaElement): boolean {
  if (encryptedMedia.has(media) || media.mediaKeys || media.srcObject || !media.currentSrc) {
    return false;
  }

  const url = new URL(media.currentSrc);
  return (
    !/\.m3u8?$/i.test(url.pathname) &&
    (url.origin === location.origin || url.protocol === 'data:' || media.crossOrigin !== null)
  );
}

function findMedia(current?: HTMLMediaElement) {
  const loaded = Array.from(document.querySelectorAll<HTMLMediaElement>('video, audio')).filter(isLoaded);
  const audible = loaded.filter(isAudible);
  const [firstAudible] = audible;
  if (current && (audible.includes(current) || (!firstAudible && loaded.includes(current)))) {
    return current;
  }

  return firstAudible ?? loaded[0];
}

export interface MediaRefresh {
  media: HTMLMediaElement | undefined;
  changed: boolean;
}

export class MediaSelection {
  private selected: HTMLMediaElement | undefined;
  private active: { media: HTMLMediaElement; originalSpeed: number; originalPreservesPitch: boolean } | undefined;
  private readonly bypassAudio: () => void;

  constructor(bypassAudio: () => void) {
    this.bypassAudio = bypassAudio;
  }

  refresh(enabled: boolean): MediaRefresh {
    const media = findMedia(this.selected);
    this.selected = media;
    const changed = media !== this.active?.media;
    if (!enabled || changed) {
      this.release();
      if (enabled && media) {
        this.active = { media, originalSpeed: media.playbackRate, originalPreservesPitch: media.preservesPitch };
      }
    }
    return { media, changed };
  }

  private release() {
    this.bypassAudio();
    if (!this.active) {
      return;
    }

    const { media, originalSpeed, originalPreservesPitch } = this.active;
    this.active = undefined;
    media.playbackRate = originalSpeed;
    media.preservesPitch = originalPreservesPitch;
  }
}
