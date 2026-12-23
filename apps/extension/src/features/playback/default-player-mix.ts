import { mixMode, type FullMix } from '@/domain/player-state';
import { presets } from '@/features/presets/built-in-presets';

export const defaultMix: FullMix = { enabled: false, mode: mixMode.full, settings: presets.nightcore };
