import { scopePoints } from '@/domain/clip-scope';
import { useClipScope } from '@/features/player/use-clip-scope';
import { dbToAmplitude } from '@/lib/units';
import { formatSvgCoordinate } from '../format';

const scopeSize = 80;
const scopePadding = 4;
const scopeFullScaleAmplitude = 1.25;
const gridDivisions = 8;
const midpoint = scopeSize / 2;
const scale = (midpoint - scopePadding) / scopeFullScaleAmplitude;
const y = (sample: number) => midpoint - sample * scale;
const pointX = Array.from({ length: scopePoints }, (_, i) => formatSvgCoordinate((scopeSize * i) / (scopePoints - 1)));
const gridTicks = Array.from({ length: gridDivisions - 1 }, (_, i) => (scopeSize * (i + 1)) / gridDivisions);
const gridPath = [
  ...gridTicks.map((x) => `M${x} 0V${scopeSize}`),
  ...gridTicks.map((y) => `M0 ${y}H${scopeSize}`),
].join(' ');
const plot = (trace: number[]) =>
  trace.map((sample, i) => `${i ? 'L' : 'M'}${pointX[i]} ${formatSvgCoordinate(y(sample))}`).join(' ');

type ClipScopeProps = Readonly<{
  tabId?: number;
  ceiling?: number;
}>;

export function ClipScope({ tabId, ceiling }: ClipScopeProps) {
  const scope = useClipScope(tabId);
  const limit = ceiling === undefined ? undefined : dbToAmplitude(ceiling);
  return (
    <svg
      id="clipper-scope"
      className="block aspect-square w-full overflow-hidden border border-line bg-groove"
      viewBox={`0 0 ${scopeSize} ${scopeSize}`}
      role="img"
      aria-label="Live clip scope. Dashed trace: driven input. Solid trace: clipped output. Dotted lines: clipping ceiling."
    >
      <path d={gridPath} fill="none" stroke="var(--color-shade)" strokeWidth=".4" opacity=".6" />
      <path
        id="clipper-guides"
        d={limit === undefined ? '' : `M0 ${y(limit)}H${scopeSize} M0 ${y(-limit)}H${scopeSize}`}
        fill="none"
        stroke="var(--color-thumb)"
        strokeWidth=".75"
        strokeDasharray="1 2"
      />
      <path
        id="clipper-input"
        d={tabId !== undefined && scope ? plot(scope.input) : ''}
        fill="none"
        stroke="var(--color-text)"
        strokeWidth=".75"
        strokeDasharray="2 2"
      />
      <path
        id="clipper-output"
        d={tabId !== undefined && scope ? plot(scope.output) : ''}
        fill="none"
        stroke="var(--color-focus)"
        strokeWidth="1.3"
      />
    </svg>
  );
}
