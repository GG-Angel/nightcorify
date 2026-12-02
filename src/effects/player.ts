import {
  defaultMix,
  effects,
  initLimitedSettings,
  isEffectOn,
  speedLinkedPitch,
  type Mix,
  type Mode,
  type Phase,
  type PlayerState,
  type Settings,
} from '@/utils/settings';
import { AudioRack } from './rack';
import { warn } from '@/utils/log';
import { canRouteAudio, markEncrypted, Playback } from './playback';

const mediaEvents = ['play', 'pause', 'ended', 'loadedmetadata', 'emptied', 'ratechange', 'encrypted'];

function planPitch(speed: number, pitch: number) {
  const linkedPitch = speedLinkedPitch(speed);
  const nativePitch = Math.abs(pitch - linkedPitch) < Math.abs(pitch) ? linkedPitch : 0;
  const shifterSemitones = Math.abs(pitch - nativePitch) > 0.02 ? pitch : null;
  return { nativePitch, shifterSemitones };
}

export class Player {
  private enabled: boolean = defaultMix.enabled;
  private fullSettings: Settings = defaultMix.settings;
  private limitedSettings = initLimitedSettings;
  private observedMode?: Mode;
  private readonly playback = new Playback(() => this.rack?.bypass());
  private rack?: AudioRack;
  private readonly unroutableMedia = new WeakSet<HTMLMediaElement>();

  constructor(
    private readonly processorUrl: string,
    private mode: Mode,
    private readonly rememberMode: (mode: Mode) => void,
  ) {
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
    this.enabled = mix.enabled;
    if (mix.mode === 'limited') this.limitedSettings = mix.settings;
    else this.fullSettings = mix.settings;
    return this.update(true);
  }

  update(shouldApplySpeed = false): PlayerState {
    const { media, changed } = this.playback.refresh(this.enabled);
    const mode = media ? (canRouteAudio(media) ? 'full' : 'limited') : this.mode;
    shouldApplySpeed ||= changed || mode !== this.mode;
    this.mode = mode;
    if (media && mode !== this.observedMode) {
      this.observedMode = mode;
      this.rememberMode(mode);
    }

    const mix: Mix =
      mode === 'limited'
        ? { enabled: this.enabled, mode, settings: this.limitedSettings }
        : { enabled: this.enabled, mode, settings: this.fullSettings };
    if (!this.enabled) return { ...mix, phase: 'off' };
    if (!media) return { ...mix, phase: 'waiting' };

    if (shouldApplySpeed && media.playbackRate !== mix.settings.speed) media.playbackRate = mix.settings.speed;
    if (mix.mode === 'full') return { ...mix, ...this.applyEffects(media, mix.settings, shouldApplySpeed) };

    this.rack?.bypass();
    media.preservesPitch = mix.settings.preservePitch;
    const speed = media.playbackRate;
    return { ...mix, phase: 'live', actual: { speed, pitch: media.preservesPitch ? 0 : speedLinkedPitch(speed) } };
  }

  private onMediaEvent({ target, type }: Event) {
    if (!(target instanceof HTMLMediaElement)) return;
    if (type === 'encrypted') markEncrypted(target);
    this.update(type === 'play' || type === 'loadedmetadata');
  }

  private applyEffects(
    media: HTMLMediaElement,
    settings: Settings,
    shouldResumeAudio: boolean,
  ): Pick<PlayerState, 'phase' | 'actual'> {
    const speed = media.playbackRate;
    const { nativePitch, shifterSemitones } = planPitch(speed, settings.pitch);
    const routed = this.rack?.hasSource(media) || effects.some((effect) => isEffectOn(effect, settings));
    const pitch = routed ? settings.pitch : shifterSemitones;
    const phase = this.routeAudio(media, pitch, settings, shouldResumeAudio);
    const shifted = phase === 'live' && pitch !== null;
    media.preservesPitch = shifted || phase === 'loading' || nativePitch === 0;
    return {
      phase,
      actual: { speed, pitch: shifted ? settings.pitch : media.preservesPitch ? 0 : nativePitch },
    };
  }

  private routeAudio(
    media: HTMLMediaElement,
    shifterSemitones: number | null,
    settings: Settings,
    shouldResumeAudio: boolean,
  ): Phase {
    if (shifterSemitones === null) {
      this.rack?.bypass();
      return 'live';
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
