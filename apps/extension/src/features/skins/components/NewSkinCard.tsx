import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import type { JSX, Ref } from 'react';
import { skinCardNameClass } from './SkinCard';

type NewSkinCardProps = Readonly<{
  ref: Ref<HTMLButtonElement>;
  title: string;
  disabled: boolean;
  onClick: () => void;
}>;

export function NewSkinCard({ ref, title, disabled, onClick }: NewSkinCardProps): JSX.Element {
  return (
    <li>
      <button
        ref={ref}
        type="button"
        className="border-shade text-shade enabled:hover:bg-button-hover enabled:hover:text-ink grid w-full rounded-xs border border-dashed p-1"
        title={title}
        disabled={disabled}
        onClick={onClick}
      >
        <span className="invisible col-start-1 row-start-1">
          <span className="block aspect-square w-full border" />
          <span className={skinCardNameClass} />
        </span>
        <span className="col-start-1 row-start-1 flex flex-col items-center justify-center gap-2">
          <PixelIcon name="add" className="size-6" />
          New skin
        </span>
      </button>
    </li>
  );
}
