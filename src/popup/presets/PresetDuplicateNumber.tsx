type PresetDuplicateNumberProps = Readonly<{
  number?: number;
}>;

export function PresetDuplicateNumber({ number }: PresetDuplicateNumberProps) {
  return number === undefined ? null : <span className="preset-duplicate-number">{number}</span>;
}
