import { PresetDuplicateNumber } from './PresetDuplicateNumber';
import type { PresetName } from '@/features/presets/preset-types';

type PresetNameLabelProps = Readonly<PresetName>;

export function PresetNameLabel({ name, duplicateNumber }: PresetNameLabelProps) {
  return (
    <>
      {name}
      {duplicateNumber !== undefined && (
        <>
          {' '}
          <PresetDuplicateNumber number={duplicateNumber} />
        </>
      )}
    </>
  );
}
