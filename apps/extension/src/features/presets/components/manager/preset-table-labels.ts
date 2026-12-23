import { type Mode, mixMode } from '@nightcorify/formats/domain/player-state';
import type { PresetName } from '@nightcorify/formats/presets/preset-types';

export const controlsLabel: Record<Mode, string> = { [mixMode.full]: 'Full', [mixMode.limited]: 'Limited' };

export const presetText = ({ name, duplicateNumber }: PresetName): string =>
  duplicateNumber === undefined ? name : `${name} ${duplicateNumber}`;
