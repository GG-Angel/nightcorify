import { mixMode, type Mix } from '@/domain/player-state';
import { presets } from '@/features/presets/built-in-presets';

export const defaultMix = { enabled: false, mode: mixMode.full, settings: presets.nightcore } satisfies Mix;
