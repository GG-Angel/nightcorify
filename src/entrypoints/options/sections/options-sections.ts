import type { JSX } from 'react';
import { PresetManager } from '@/features/presets/components/manager/PresetManager';

export interface OptionsSection {
  id: string;
  label: string;
  Content: () => JSX.Element;
}

export const optionsSections: readonly [OptionsSection, ...OptionsSection[]] = [
  { id: 'preset-manager', label: 'Presets', Content: PresetManager },
];
