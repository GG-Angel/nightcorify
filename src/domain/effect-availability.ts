// The Firefox build excludes pitch shift from the list of available effects.

import { effectId, effects, type Effect } from './mix-settings';

export const isEffectAvailable = (effect: Effect): boolean => !import.meta.env.FIREFOX || effect !== effectId.pitch;
export const availableEffects: Effect[] = effects.filter(isEffectAvailable);
