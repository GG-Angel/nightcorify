import { scopePoints } from '@/domain/clip-scope';
import { useClipScope } from '@/features/player/use-clip-scope';
import { dbToAmplitude } from '@/lib/units';

const size = 80;
const midpoint = size / 2;
const scale = (midpoint - 4) / 1.25;
const y = (sample: number) => midpoint - sample * scale;
const pointX = Array.from({ length: scopePoints }, (_, i) => ((size * i) / (scopePoints - 1)).toFixed(2));
const plot = (trace: number[]) =>
  trace.map((sample, i) => `${i ? 'L' : 'M'}${pointX[i]} ${y(sample).toFixed(2)}`).join(' ');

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
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Live clip scope. Dashed trace: driven input. Solid trace: clipped output. Dotted lines: clipping ceiling."
    >
      <path
        d="M10 0V80 M20 0V80 M30 0V80 M40 0V80 M50 0V80 M60 0V80 M70 0V80 M0 10H80 M0 20H80 M0 30H80 M0 40H80 M0 50H80 M0 60H80 M0 70H80"
        fill="none"
        stroke="var(--color-shade)"
        strokeWidth=".4"
        opacity=".6"
      />
      <path
        id="clipper-guides"
        d={limit === undefined ? '' : `M0 ${y(limit)}H${size} M0 ${y(-limit)}H${size}`}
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
