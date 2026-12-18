import type { JSX } from 'react';
import { roomRingOpacities } from '../room-rings';

const viewSize = 80;
const center = viewSize / 2;
const sourceHalfSize = 3;
const firstRingHalfSize = 8;
const ringSpacing = 6;

type RoomRingsProps = Readonly<{
  unitId: string;
  mix: number;
  decay: number;
}>;

export function RoomRings({ unitId, mix, decay }: RoomRingsProps): JSX.Element {
  const rings = roomRingOpacities(mix, decay).map((opacity, ring) => ({
    halfSize: firstRingHalfSize + ring * ringSpacing,
    opacity,
  }));

  return (
    <svg
      id={`${unitId}-rings`}
      className="border-line bg-groove block aspect-square w-full overflow-hidden border"
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      role="img"
      aria-label={`Room rings. ${rings.length} rings: longer decay adds rings. Ring brightness: mix.`}
    >
      <rect
        x={center - sourceHalfSize}
        y={center - sourceHalfSize}
        width={sourceHalfSize * 2}
        height={sourceHalfSize * 2}
        fill="var(--color-text)"
      />
      {rings.map(({ halfSize, opacity }) => (
        <rect
          key={halfSize}
          x={center - halfSize}
          y={center - halfSize}
          width={halfSize * 2}
          height={halfSize * 2}
          fill="none"
          stroke="var(--color-focus)"
          strokeWidth="1.3"
          opacity={opacity}
        />
      ))}
    </svg>
  );
}
