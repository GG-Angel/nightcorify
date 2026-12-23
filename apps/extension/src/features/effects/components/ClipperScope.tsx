import { scopePoints } from '@/domain/clipper-scope-trace';
import { useClipperScope } from '@/features/effects/hooks/use-clipper-scope';
import { dbToAmplitude } from '@nightcorify/formats/lib/units';
import { formatSvgCoordinate } from '../format-svg-coordinate';
import type { JSX } from 'react';

const scopeSize = 80;
const scopePadding = 4;
const scopeFullScaleAmplitude = 1.25;
const gridDivisions = 8;
const midpoint = scopeSize / 2;
const scale = (midpoint - scopePadding) / scopeFullScaleAmplitude;
const sampleY = (sample: number) => midpoint - sample * scale;
const pointX = Array.from({ length: scopePoints }, (_, i) => formatSvgCoordinate((scopeSize * i) / (scopePoints - 1)));
const gridTicks = Array.from({ length: gridDivisions - 1 }, (_, i) => (scopeSize * (i + 1)) / gridDivisions);
const gridPath = [
  ...gridTicks.map((x) => `M${x} 0V${scopeSize}`),
  ...gridTicks.map((y) => `M0 ${y}H${scopeSize}`),
].join(' ');
const plot = (trace: number[]) =>
  trace.map((sample, i) => `${i ? 'L' : 'M'}${pointX[i]} ${formatSvgCoordinate(sampleY(sample))}`).join(' ');

type ClipperScopeProps = Readonly<{
  unitId: string;
  tabId?: number | undefined;
  ceiling?: number | undefined;
}>;

export function ClipperScope({ unitId, tabId, ceiling }: ClipperScopeProps): JSX.Element {
  const scope = useClipperScope(unitId, tabId);
  const limit = ceiling === undefined ? undefined : dbToAmplitude(ceiling);
  return (
    <svg
      id={`${unitId}-scope`}
      className="border-line bg-groove block aspect-square w-full overflow-hidden border"
      viewBox={`0 0 ${scopeSize} ${scopeSize}`}
      role="img"
      aria-label="Live clip scope. Dashed trace: driven input. Solid trace: clipped output. Dotted lines: clipping ceiling."
    >
      <path d={gridPath} fill="none" stroke="var(--color-shade)" strokeWidth=".4" opacity=".6" />
      <path
        id={`${unitId}-guides`}
        d={limit === undefined ? '' : `M0 ${sampleY(limit)}H${scopeSize} M0 ${sampleY(-limit)}H${scopeSize}`}
        fill="none"
        stroke="var(--color-thumb)"
        strokeWidth=".75"
        strokeDasharray="1 2"
      />
      <path
        id={`${unitId}-input`}
        d={tabId !== undefined && scope ? plot(scope.input) : ''}
        fill="none"
        stroke="var(--color-text)"
        strokeWidth=".75"
        strokeDasharray="2 2"
      />
      <path
        id={`${unitId}-output`}
        d={tabId !== undefined && scope ? plot(scope.output) : ''}
        fill="none"
        stroke="var(--color-focus)"
        strokeWidth="1.3"
      />
    </svg>
  );
}
