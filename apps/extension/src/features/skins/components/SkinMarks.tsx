import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import type { JSX } from 'react';

type SkinMarksProps = Readonly<{ active: boolean }>;

export function SkinMarks({ active }: SkinMarksProps): JSX.Element | null {
  if (!active) {
    return null;
  }

  return (
    <div className="flex h-6 items-center">
      <span className="border-line bg-on text-on-ink flex flex-none items-center gap-1 border px-1">
        <PixelIcon name="check" />
        Active
      </span>
    </div>
  );
}
