import type { Skin } from '@nightcorify/formats/skins/skin-types';
import { Button } from '@nightcorify/ui/components/Button';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { cn } from '@nightcorify/ui/lib/class-names';
import type { JSX } from 'react';
import { useSkinImageUrl } from '../hooks/use-skin-image';
import { SkinCover } from './SkinCover';

export const skinCardId = (id: string): string => `skin-card-${id}`;

const cardClass =
  'border-line bg-button shadow-key aria-pressed:bg-on aria-pressed:text-on-ink aria-pressed:shadow-key-pressed enabled:not-aria-pressed:hover:bg-button-hover block w-full rounded-xs border p-1 text-left';
export const skinCardNameClass = 'mt-1 line-clamp-2 h-[2lh] wrap-anywhere';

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
        <SkinCover colors={skin.colors} url={coverUrl} position={skin.coverPosition} />
        <span className={skinCardNameClass}>{skin.name}</span>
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
