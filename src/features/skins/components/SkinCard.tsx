import type { JSX, Ref } from 'react';
import { Button } from '@/components/Button';
import { PixelIcon } from '@/components/PixelIcon';
import { cn } from '@/lib/class-names';
import { useSkinImageUrl } from '../hooks/use-skin-image';
import type { Skin } from '../skin-types';
import { SkinCover } from './SkinCover';

export const skinCardId = (id: string): string => `skin-card-${id}`;

const cardClass =
  'border-line bg-button shadow-key aria-pressed:bg-on aria-pressed:text-on-ink aria-pressed:shadow-key-pressed enabled:not-aria-pressed:hover:bg-button-hover block w-full rounded-xs border p-1 text-left';
const cardNameClass = 'mt-1 line-clamp-2 h-[2lh] wrap-anywhere';

type SkinCardProps = Readonly<{
  skin: Skin;
  builtIn: boolean;
  active: boolean;
  highlighted: boolean;
  disabled: boolean;
  copyDisabled: boolean;
  choose: () => void;
  edit: () => void;
}>;

export function SkinCard({
  skin,
  builtIn,
  active,
  highlighted,
  disabled,
  copyDisabled,
  choose,
  edit,
}: SkinCardProps): JSX.Element {
  const coverUrl = useSkinImageUrl(skin.cover);
  const cornerLabel = `${builtIn ? 'Copy' : 'Edit'} ${skin.name}`;

  return (
    <li className="group relative">
      <button
        id={skinCardId(skin.id)}
        type="button"
        className={cn(cardClass, highlighted && 'ring-live ring-2')}
        title={skin.name}
        aria-pressed={active}
        disabled={disabled}
        onClick={choose}
      >
        <SkinCover colors={skin.colors} url={coverUrl} />
        <span className={cardNameClass}>{skin.name}</span>
        {active ? (
          <span className="border-line bg-on text-on-ink absolute top-2 left-2 grid size-5 place-items-center border">
            <PixelIcon name="check" />
          </span>
        ) : null}
      </button>
      <Button
        size="icon"
        className="absolute top-2 right-2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
        aria-label={cornerLabel}
        title={cornerLabel}
        disabled={builtIn ? copyDisabled : disabled}
        onClick={edit}
      >
        <PixelIcon name={builtIn ? 'saveAs' : 'pencil'} />
      </Button>
    </li>
  );
}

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
          <span className={cardNameClass} />
        </span>
        <span className="col-start-1 row-start-1 flex flex-col items-center justify-center gap-2">
          <PixelIcon name="add" className="size-6" />
          New skin
        </span>
      </button>
    </li>
  );
}
