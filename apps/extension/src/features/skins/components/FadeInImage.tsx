import { positionImage } from '@nightcorify/formats/skins/image-position';
import { cn } from '@nightcorify/ui/lib/class-names';
import { type JSX, useState } from 'react';

type FadeInImageProps = Readonly<{ className: string; src: string; position?: number | undefined }>;

export function FadeInImage({ className, src, position }: FadeInImageProps): JSX.Element {
  const [loadedSrc, setLoadedSrc] = useState<string | undefined>();
  const loaded = loadedSrc === src;

  return (
    <img
      ref={positionImage(position)}
      className={cn(
        className,
        'transition-opacity duration-200 motion-reduce:transition-none',
        loaded ? 'opacity-100' : 'opacity-0',
      )}
      src={src}
      alt=""
      onLoad={() => setLoadedSrc(src)}
    />
  );
}
