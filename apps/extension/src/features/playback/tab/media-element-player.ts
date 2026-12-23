// The tab player applies the mix to the selected media element and falls back to limited mode when necessary.

import { initLimitedSettings, type Settings } from '@nightcorify/formats/domain/mix-settings';
import { type Mix, type Mode, mixMode, type PlayerState, playerPhase } from '@nightcorify/formats/domain/player-state';
import { warn } from '@nightcorify/ui/lib/log';
import { canRouteAudio, MediaSelection, markEncrypted } from '@/audio/playback/media-element-selection';
import { AudioRack } from '@/audio/rack/audio-rack';
import type { ClipScope } from '@/domain/clipper-scope-trace';
import { defaultMix } from '../default-player-mix';

const speedReapplyEvents = new Set(['play', 'loadedmetadata']);
const encryptedEvent = 'encrypted';
const mediaEvents = [...speedReapplyEvents, 'pause', 'ended', 'emptied', 'ratechange', encryptedEvent];

export class MediaPlayer {
  private enabled: boolean = defaultMix.enabled;
  private fullSettings: Settings = defaultMix.settings;
  private limitedSettings = initLimitedSettings;
  private fullPresetId: string | undefined;
  private limitedPresetId: string | undefined;
  private observedMode: Mode | undefined;
  private readonly selection = new MediaSelection(() => this.rack?.bypass());
  private rack: AudioRack | undefined;
  private readonly unroutableMedia = new WeakSet<HTMLMediaElement>();
  private mode: Mode;
  private readonly rememberMode: (mode: Mode) => void;

  constructor(mode: Mode, rememberMode: (mode: Mode) => void) {
    this.mode = mode;
    this.rememberMode = rememberMode;
    for (const type of mediaEvents) {
      document.addEventListener(type, (event) => this.onMediaEvent(event), true);
    }

    for (const type of ['click', 'keydown']) {
      document.addEventListener(
        type,
        (event) => {
          if (event.isTrusted) {
            this.rack?.resume();
          }
        },
        { capture: true, passive: true },
      );
    }
  }

  setMix(mix: Mix): PlayerState {
    this.enabled = mix.enabled;
    if (mix.mode === mixMode.limited) {
      this.limitedSettings = mix.settings;
      this.limitedPresetId = mix.userPresetId;
    } else {
      this.fullSettings = mix.settings;
      this.fullPresetId = mix.userPresetId;
    }
    return this.update(true);
  }

  readClipScope(unitId: string): ClipScope | null {
    if (!this.enabled || this.mode !== mixMode.full) {
      return null;
    }

    return this.rack?.readClipScope(unitId) ?? null;
  }

  update(speedRequested = false): PlayerState {
    const { media, changed } = this.selection.refresh(this.enabled);
    let mode = this.mode;
    if (media) {
      mode = canRouteAudio(media) ? mixMode.full : mixMode.limited;
    }

    const shouldApplySpeed = speedRequested || changed || mode !== this.mode;
    this.mode = mode;

    if (media && mode !== this.observedMode) {
      this.observedMode = mode;
      this.rememberMode(mode);
    }

    const mix: Mix =
      mode === mixMode.limited
        ? { enabled: this.enabled, mode, settings: this.limitedSettings, userPresetId: this.limitedPresetId }
        : { enabled: this.enabled, mode, settings: this.fullSettings, userPresetId: this.fullPresetId };
    if (!this.enabled) {
      return { ...mix, phase: playerPhase.off };
    }

    if (!media) {
      return { ...mix, phase: playerPhase.waiting };
    }

    media.preservesPitch = mix.settings.preservePitch;
    if (shouldApplySpeed && media.playbackRate !== mix.settings.speed) {
      media.playbackRate = mix.settings.speed;
    }

    const actual = { speed: media.playbackRate };
    if (mix.mode === mixMode.full) {
      const phase = this.applyEffects(media, mix.settings, shouldApplySpeed);
      return { ...mix, actual: { ...actual, sampleRate: this.rack?.sampleRate }, phase };
    }

    this.rack?.bypass();
    return { ...mix, actual, phase: playerPhase.live };
  }

  private onMediaEvent({ target, type }: Event) {
    if (!(target instanceof HTMLMediaElement)) {
      return;
    }

    if (type === encryptedEvent) {
      markEncrypted(target);
    }

    this.update(speedReapplyEvents.has(type));
  }

  private applyEffects(media: HTMLMediaElement, settings: Settings, shouldResumeAudio: boolean): PlayerState['phase'] {
    if (!this.unroutableMedia.has(media)) {
      try {
        this.rack ??= new AudioRack(() => {
          this.update();
        });
        if (shouldResumeAudio) {
          this.rack.resume();
        }

        return this.rack.apply(media, settings);
      } catch (error) {
        this.unroutableMedia.add(media);
        this.rack?.bypass();
        warn('Could not route this player through Web Audio.', error);
      }
    }
    return playerPhase.audioError;
  }
}
