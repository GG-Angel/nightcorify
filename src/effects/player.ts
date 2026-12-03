import {
  defaultMix,
  defaultPitch,
  initLimitedSettings,
  speedLinkedPitch,
  type Mix,
  type Mode,
  type PitchEdit,
  type PlayerState,
  type Settings,
} from '@/utils/settings';
import { AudioRack } from './rack';
import { warn } from '@/utils/log';
import { canRouteAudio, markEncrypted, Playback } from './playback';

const mediaEvents = ['play', 'pause', 'ended', 'loadedmetadata', 'emptied', 'ratechange', 'encrypted'];

export class Player {
  private enabled: boolean = defaultMix.enabled;
  private fullSettings: Settings = defaultMix.settings;
  private limitedSettings = initLimitedSettings;
  private pitch: NonNullable<PlayerState['pitch']> = defaultPitch;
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

  setMix(mix: Mix, pitchEdit?: PitchEdit): PlayerState {
    this.enabled = mix.enabled;
    if (mix.mode === 'limited') this.limitedSettings = mix.settings;
    else {
      this.fullSettings = mix.settings;
      if (pitchEdit?.preserve !== undefined) this.pitch = { ...this.pitch, preserve: pitchEdit.preserve };
      if (pitchEdit?.method && (pitchEdit.method === 'speed-linked' || this.pitch.available)) {
        this.pitch = { ...this.pitch, method: pitchEdit.method };
      }
    }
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
    if (!this.enabled || !media || mode === 'limited') this.pitch = { ...this.pitch, available: false };
    const inactivePitch = { ...this.pitch, method: 'speed-linked' } as const;
    if (!this.enabled) return { ...mix, pitch: inactivePitch, phase: 'off' };
    if (!media) return { ...mix, pitch: inactivePitch, phase: 'waiting' };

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
  ): Pick<PlayerState, 'phase' | 'actual' | 'pitch'> {
    const speed = media.playbackRate;
    let phase: Phase = 'audio-error';
    this.pitch = { ...this.pitch, available: false };
    if (!this.unroutableMedia.has(media)) {
      try {
        this.rack ??= new AudioRack(this.processorUrl, () => {
          this.update();
        });
        if (shouldResumeAudio) this.rack.resume();
        const status = this.rack.preparePitch();
        if (status === 'error') this.pitch = { ...this.pitch, method: 'speed-linked' };
        const independent = status === 'ready' && this.pitch.method === 'independent';
        media.preservesPitch = independent || this.pitch.preserve;
        phase = this.rack.apply(media, independent ? settings.pitch : null, settings);
        this.pitch = { ...this.pitch, available: status === 'ready' && phase === 'live' };
        if (status === 'error' && phase === 'live') phase = 'pitch-error';
      } catch (error) {
        this.unroutableMedia.add(media);
        this.rack?.bypass();
        warn('Could not route this player through Web Audio.', error);
      }
    }
    const shifted = this.pitch.available && this.pitch.method === 'independent';
    media.preservesPitch = shifted || this.pitch.preserve;
    return {
      phase,
      pitch: shifted ? this.pitch : { ...this.pitch, method: 'speed-linked' },
      actual: { speed, pitch: shifted ? settings.pitch : media.preservesPitch ? 0 : speedLinkedPitch(speed) },
    };
  }
}
