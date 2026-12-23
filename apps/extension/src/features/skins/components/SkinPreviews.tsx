import type { SkinDraft } from '@nightcorify/formats/skins/skin-types';
import type { JSX } from 'react';
import { useObjectUrl } from '../hooks/use-skin-image';
import { PopupPreview } from './PopupPreview';
import { SkinCover } from './SkinCover';

type SkinPreviewsProps = Readonly<{ draft: SkinDraft }>;

export function SkinPreviews({ draft }: SkinPreviewsProps): JSX.Element {
  const coverUrl = useObjectUrl(draft.cover?.blob);
  const bannerUrl = useObjectUrl(draft.banner?.blob);

  return (
    <div className="flex flex-col items-start gap-3">
      <PopupPreview bannerUrl={bannerUrl} bannerPosition={draft.banner?.position} />
      <div className="border-line bg-button shadow-key box-content w-33 rounded-xs border p-1" aria-hidden="true">
        <SkinCover colors={draft.colors} url={coverUrl} position={draft.cover?.position} />
        <p className="mt-1 line-clamp-2 h-[2lh] wrap-anywhere">{draft.name}</p>
      </div>
    </div>
  );
}
