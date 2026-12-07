import { effectId, effects, type Effect } from './mix-settings';

export const isEffectAvailable = (effect: Effect) => !import.meta.env.FIREFOX || effect !== effectId.pitch;
export const availableEffects = effects.filter(isEffectAvailable);
