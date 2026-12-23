import { type FullMix, mixMode } from '@nightcorify/formats/domain/player-state';
import { presets } from '@nightcorify/formats/presets/built-in-presets';

export const defaultMix: FullMix = { enabled: false, mode: mixMode.full, settings: presets.nightcore };
