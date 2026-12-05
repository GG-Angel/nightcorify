import { PresetDuplicateNumber } from './PresetDuplicateNumber';
import type { PresetName } from './types';

type PresetNameLabelProps = PresetName;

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
