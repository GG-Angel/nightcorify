import type { ColorScheme } from '@nightcorify/formats/skins/skin-colors';
import type { JSX } from 'react';
import { FadeInImage } from './FadeInImage';

const frameClass = 'border-line block aspect-square w-full border';

type SkinCoverProps = Readonly<{ colors: ColorScheme; url?: string | undefined; position?: number | undefined }>;

export function SkinCover({ colors, url, position }: SkinCoverProps): JSX.Element {
  if (url) {
    return <FadeInImage className={`${frameClass} object-cover`} src={url} position={position} />;
  }

  return (
    <svg className={frameClass} viewBox="0 0 32 32" shapeRendering="crispEdges" aria-hidden="true">
      <rect width="32" height="32" fill={colors.desk} />
      <rect x="5" y="6" width="21" height="20" fill={colors.drop} />
      <rect x="4" y="5" width="21" height="20" fill={colors.line} />
      <rect x="5" y="6" width="19" height="18" fill={colors.chrome} />
      <rect x="6" y="7" width="17" height="3" fill={colors.bar} />
      <rect x="7" y="8" width="7" height="1" fill={colors['bar-text']} />
      <rect x="6" y="11" width="17" height="6" fill={colors.panel} />
      <rect x="7" y="12" width="6" height="1" fill={colors.title} />
      <rect x="7" y="14" width="15" height="1" fill={colors.groove} />
      <rect x="15" y="13" width="2" height="3" fill={colors.thumb} />
      <rect x="6" y="18" width="8" height="4" fill={colors.button} />
      <rect x="15" y="18" width="8" height="4" fill={colors.on} />
      <rect x="6" y="23" width="1" height="1" fill={colors.live} />
    </svg>
  );
}
