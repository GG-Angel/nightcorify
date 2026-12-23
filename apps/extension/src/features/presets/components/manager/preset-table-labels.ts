import { mixMode, type Mode } from '@/domain/player-state';
import type { PresetName } from '../../preset-types';

export const controlsLabel: Record<Mode, string> = { [mixMode.full]: 'Full', [mixMode.limited]: 'Limited' };

export const presetText = ({ name, duplicateNumber }: PresetName): string =>
  duplicateNumber === undefined ? name : `${name} ${duplicateNumber}`;
