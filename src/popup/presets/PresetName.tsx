import type { PresetName } from './types';

export function PresetDuplicateNumber({ number }: { number?: number }) {
  return number === undefined ? null : <span className="preset-duplicate-number">{number}</span>;
}

export function PresetNameLabel({ name, duplicateNumber }: PresetName) {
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
