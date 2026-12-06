import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { eqParameters } from '@/domain/eq-response';
import { eqBandId, eqBands, eqLimits, flatEqGainDb, initEq, type EqBand, type EqSettings } from '@/domain/eq-settings';
import { hertzPerKilohertz } from '@/lib/units';
import { formatDecibels } from '../../format';
import { Button } from '../../ui/Button';
import { EffectPanel } from '../EffectPanel';
import { fromPlot, plot, toX, toY, traceResponse } from './eq-plot';
import { ExactField } from './ExactField';
import { cn } from '@/lib/cn';

const bandLabel = { low: 'Low shelf', mid: 'Mid bell', high: 'High shelf' } satisfies Record<EqBand, string>;
const graphFallbackSampleRateHz = 48_000;
const plotClipId = 'eq-plot';
const plotRight = plot.x + plot.width;
const plotBottom = plot.y + plot.height;
const plotMargins = { top: 14, right: 14, bottom: 23, left: 45 };
const graphViewBox = [
  plot.x - plotMargins.left,
  plot.y - plotMargins.top,
  plot.width + plotMargins.left + plotMargins.right,
  plot.height + plotMargins.top + plotMargins.bottom,
].join(' ');
const axisLabelGap = { gain: 8, frequency: 18 };
const gainLabelBaselineOffset = 3;
const overflowLabelInset = { x: 5, y: 13 };
const gainTicks = [eqLimits.gain.max, flatEqGainDb, eqLimits.gain.min];
const frequencyTicks = [100, 1_000, 10_000].map((hz) => ({
  x: Math.round(toX(hz)),
  label: hz < hertzPerKilohertz ? `${hz} Hz` : `${hz / hertzPerKilohertz} kHz`,
}));
const gridPath = [
  `M${plot.x} ${plot.y}V${plotBottom}H${plotRight}`,
  `M${plot.x} ${toY(flatEqGainDb)}H${plotRight}`,
  ...frequencyTicks.map(({ x }) => `M${x} ${plot.y}V${plotBottom}`),
].join('');

const axisLabels = (
  <>
    {gainTicks.map((gain) => (
      <text key={gain} x={plot.x - axisLabelGap.gain} y={toY(gain) + gainLabelBaselineOffset} textAnchor="end">
        {formatDecibels(gain)}
      </text>
    ))}
    {frequencyTicks.map(({ x, label }) => (
      <text key={label} x={x} y={plotBottom + axisLabelGap.frequency} textAnchor="middle">
        {label}
      </text>
    ))}
  </>
);

type EqualizerProps = Readonly<{
  eq: EqSettings;
  sampleRate?: number;
  disabled: boolean;
  update: (edit: (eq: EqSettings) => EqSettings) => void;
}>;

export function Equalizer({ eq, sampleRate = graphFallbackSampleRateHz, disabled, update }: EqualizerProps) {
  const [selected, setSelected] = useState<EqBand>(eqBandId.low);
  const [front, setFront] = useState<EqBand>(eqBandId.low);
  const [reset, setReset] = useState(0);
  const graph = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; band: EqBand; x: number; y: number } | null>(null);
  const refocus = useRef<SVGGElement | null>(null);

  const { frequency: lowFrequency, gain: lowGain, slope: lowSlope } = eq.low;
  const { frequency: midFrequency, gain: midGain, q: midQ } = eq.mid;
  const { frequency: highFrequency, gain: highGain, slope: highSlope } = eq.high;
  const response = useMemo(
    () =>
      traceResponse(
        {
          enabled: false,
          low: { frequency: lowFrequency, gain: lowGain, slope: lowSlope },
          mid: { frequency: midFrequency, gain: midGain, q: midQ },
          high: { frequency: highFrequency, gain: highGain, slope: highSlope },
        },
        sampleRate,
      ),
    [lowFrequency, lowGain, lowSlope, midFrequency, midGain, midQ, highFrequency, highGain, highSlope, sampleRate],
  );

  const [frequency, gain, shape] = eqParameters(eq, selected);
  const bands = [...eqBands.filter((band) => band !== front), front];
  const isMid = selected === eqBandId.mid;

  useLayoutEffect(() => {
    if (document.activeElement === document.body) refocus.current?.focus();
    refocus.current = null;
  }, [front]);

  function point(event: PointerEvent<SVGGElement>) {
    const matrix = graph.current?.getScreenCTM();
    return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }

  function finishDrag(event: PointerEvent<SVGGElement>) {
    const active = drag.current;
    if (active?.id !== event.pointerId) return;

    drag.current = null;
    if (front !== active.band && document.activeElement === event.currentTarget) refocus.current = event.currentTarget;
    setFront(active.band);
  }

  return (
    <EffectPanel className="grid gap-2 py-2">
      <svg
        ref={graph}
        id="eq-graph"
        className="block w-full border border-line bg-button font-ds text-ink select-none"
        viewBox={graphViewBox}
        role="img"
        aria-label="EQ frequency response"
      >
        <path d={gridPath} fill="none" stroke="currentColor" opacity=".3" />
        <g fill="currentColor">
          {axisLabels}
          <text
            id="eq-overflow"
            x={plotRight - overflowLabelInset.x}
            y={plot.y + overflowLabelInset.y}
            textAnchor="end"
            aria-label={response.overflow ? 'Combined response extends beyond the graph scale' : undefined}
          >
            {response.overflow}
          </text>
        </g>
        <defs>
          <clipPath id={plotClipId}>
            <rect id="eq-plot-bounds" {...plot} />
          </clipPath>
        </defs>
        <path
          id="eq-response"
          d={response.path}
          clipPath={`url(#${plotClipId})`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <g id="eq-handles">
          {bands.map((band) => {
            const values = eq[band];
            return (
              <g
                key={band}
                data-band={band}
                data-selected={band === selected}
                className="cursor-grab touch-none active:cursor-grabbing"
                tabIndex={-1}
                transform={`translate(${toX(values.frequency)} ${toY(values.gain)})`}
                onPointerDown={(event) => {
                  if (disabled || !event.isPrimary || event.button !== 0 || drag.current) return;
                  const start = point(event);
                  if (!start) return;

                  drag.current = {
                    id: event.pointerId,
                    band,
                    x: start.x - toX(values.frequency),
                    y: start.y - toY(values.gain),
                  };

                  event.currentTarget.setPointerCapture(event.pointerId);
                  event.currentTarget.focus();
                  setSelected(band);
                }}
                onPointerMove={(event) => {
                  const active = drag.current;
                  if (disabled || active?.id !== event.pointerId || active.band !== band) return;
                  const position = point(event);
                  if (!position) return;
                  const next = fromPlot(position.x - active.x, position.y - active.y);
                  update((current) => ({ ...current, [band]: { ...current[band], ...next } }));
                }}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                onLostPointerCapture={finishDrag}
              >
                <circle r="13" fill="transparent" />
                <circle
                  r="9"
                  className={cn('stroke-ink', band === selected ? 'fill-on' : 'fill-button')}
                  strokeWidth="1.5"
                />
                <text
                  x="0.0375em"
                  y="0.28125em"
                  className="pointer-events-none fill-ink"
                  letterSpacing="normal"
                  textAnchor="middle"
                >
                  {eqBands.indexOf(band) + 1}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      <fieldset id="eq-band-selectors" className="grid grid-cols-3 gap-1.5">
        <legend className="sr-only">EQ bands</legend>
        {eqBands.map((band) => (
          <Button
            key={band}
            data-band={band}
            aria-pressed={band === selected}
            onClick={() => {
              if (!drag.current) {
                setSelected(band);
                setFront(band);
              }
            }}
          >
            {bandLabel[band]}
          </Button>
        ))}
      </fieldset>
      <div className="grid grid-cols-3 gap-1.5 [&_input]:mt-0.5">
        <ExactField
          id="eq-frequency"
          label="Freq (Hz)"
          value={frequency}
          limits={eqLimits.frequency}
          band={selected}
          reset={reset}
          change={(value) =>
            update((current) => ({ ...current, [selected]: { ...current[selected], frequency: value } }))
          }
        />
        <ExactField
          id="eq-gain"
          label="Gain (dB)"
          value={gain}
          limits={eqLimits.gain}
          band={selected}
          reset={reset}
          change={(value) => update((current) => ({ ...current, [selected]: { ...current[selected], gain: value } }))}
        />
        <ExactField
          id="eq-shape"
          label={<span id="eq-shape-label">{isMid ? 'Q' : 'Slope'}</span>}
          value={shape}
          limits={isMid ? eqLimits.q : eqLimits.slope}
          band={selected}
          reset={reset}
          change={(value) =>
            update((current) =>
              isMid
                ? { ...current, mid: { ...current.mid, q: value } }
                : { ...current, [selected]: { ...current[selected], slope: value } },
            )
          }
        />
      </div>
      <Button
        id="eq-reset"
        className="justify-self-start px-2"
        onClick={() => {
          update((current) => ({ ...initEq, enabled: current.enabled }));
          setReset((version) => version + 1);
        }}
      >
        Reset to flat
      </Button>
    </EffectPanel>
  );
}
