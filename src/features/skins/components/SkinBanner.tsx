import type { JSX } from 'react';
import { positionImage } from '../image-position';

type SkinBannerProps = Readonly<{ url: string | undefined; position?: number | undefined }>;

export function SkinBanner({ url, position }: SkinBannerProps): JSX.Element {
  return (
    <div className="border-line bg-panel mt-1 h-20 border">
      {url ? <img ref={positionImage(position)} className="size-full object-cover" src={url} alt="" /> : null}
    </div>
  );
}
