import type { JSX } from 'react';
import { FadeInImage } from './FadeInImage';

type SkinBannerProps = Readonly<{ url: string | undefined; position?: number | undefined }>;

export function SkinBanner({ url, position }: SkinBannerProps): JSX.Element {
  return (
    <div className="border-line bg-panel mt-1 h-20 border">
      {url ? <FadeInImage className="size-full object-cover" src={url} position={position} /> : null}
    </div>
  );
}
