import {
  type EqBand,
  type EqSettings,
  eqBandId,
  eqBands,
  eqLimits,
  flatEqGainDb,
  initEq,
} from '@nightcorify/formats/domain/equalizer-settings';
import { hertzPerKilohertz } from '@nightcorify/formats/lib/units';
import { Button } from '@nightcorify/ui/components/Button';
import { cn } from '@nightcorify/ui/lib/class-names';
import { type JSX, type PointerEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { eqParameters } from '@/audio/effects/equalizer/equalizer-response';
import { formatDecibels } from '@/lib/format-audio-settings';
import { EffectPanel } from '../EffectPanel';
import { EqualizerParameterField } from './EqualizerParameterField';
import { fromPlot, plot, toX, toY, traceResponse } from './equalizer-response-plot';

const bandLabel = { low: 'Low shelf', mid: 'Mid bell', high: 'High shelf' } satisfies Record<EqBand, string>;
const graphFallbackSampleRateHz = 48_000;
const plotRight = plot.x + plot.width;
const plotBottom = plot.y + plot.height;
const plotMargins = { top: 14, right: 14, bottom: 23, left: 51 };
const graphViewBox = [
  plot.x - plotMargins.left,
  plot.y - plotMargins.top,
  plot.width + plotMargins.left + plotMargins.right,
  plot.height + plotMargins.top + plotMargins.bottom,
].join(' ');
const axisLabelGap = { gain: 6, frequency: 18 };
const gainLabelBaselineOffset = 3;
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

type EqualizerEditorProps = Readonly<{
  idPrefix: string;
  title: string;
  eq: EqSettings;
  sampleRate?: number | undefined;
  disabled: boolean;
  update: (edit: (eq: EqSettings) => EqSettings) => void;
}>;

export function EqualizerEditor({
  idPrefix,
  title,
  eq,
  sampleRate = graphFallbackSampleRateHz,
  disabled,
  update,
}: EqualizerEditorProps): JSX.Element {
  const [selected, setSelected] = useState<EqBand>(eqBandId.low);
  const [front, setFront] = useState<EqBand>(eqBandId.low);
  const [reset, setReset] = useState(0);
  const graph = useRef<SVGSVGElement>(null);
  const plotClipId = `${idPrefix}-plot`;
  const drag = useRef<{ id: number; band: EqBand; x: number; y: number } | null>(null);
  const refocus = useRef<SVGGElement | null>(null);

  const { frequency: lowFrequency, gain: lowGain, slope: lowSlope } = eq.low;
  const { frequency: midFrequency, gain: midGain, q: midQ } = eq.mid;
  const { frequency: highFrequency, gain: highGain, slope: highSlope } = eq.high;
  const responsePath = useMemo(
    () =>
      traceResponse(
        {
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
    const handle = refocus.current;
    refocus.current = null;
    if (handle?.dataset.band === front && document.activeElement === document.body) {
      handle.focus();
    }
  }, [front]);

  function point(event: PointerEvent<SVGGElement>) {
    const matrix = graph.current?.getScreenCTM();
    return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }

  function finishDrag(event: PointerEvent<SVGGElement>) {
    const active = drag.current;
    if (active?.id !== event.pointerId) {
      return;
    }

    drag.current = null;
    if (front !== active.band && document.activeElement === event.currentTarget) {
      refocus.current = event.currentTarget;
    }

    setFront(active.band);
  }

  return (
    <EffectPanel className="grid gap-2">
      <svg
        ref={graph}
        id={`${idPrefix}-graph`}
        className="border-line bg-button text-ink block w-full border select-none"
        viewBox={graphViewBox}
        role="img"
        aria-label={`${title} frequency response`}
      >
        <path d={gridPath} fill="none" stroke="currentColor" opacity=".3" />
        <g fill="currentColor">{axisLabels}</g>
        <defs>
          <clipPath id={plotClipId}>
            <rect id={`${idPrefix}-plot-bounds`} {...plot} />
          </clipPath>
        </defs>
        <path
          id={`${idPrefix}-response`}
          d={responsePath}
          clipPath={`url(#${plotClipId})`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <g id={`${idPrefix}-handles`}>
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
                  if (disabled || !event.isPrimary || event.button !== 0 || drag.current) {
                    return;
                  }

                  const start = point(event);
                  if (!start) {
                    return;
                  }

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
                  if (disabled || active?.id !== event.pointerId || active.band !== band) {
                    return;
                  }

                  const position = point(event);
                  if (!position) {
                    return;
                  }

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
                  className="fill-ink pointer-events-none"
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
      <fieldset id={`${idPrefix}-band-selectors`} className="grid grid-cols-3 gap-2">
        <legend className="sr-only">{title} bands</legend>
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
      <div key={`${selected}:${reset}`} className="grid grid-cols-3 gap-2">
        <EqualizerParameterField
          id={`${idPrefix}-frequency`}
          label="Freq (Hz)"
          hint="Which sound to change: low is bass, high is treble."
          value={frequency}
          limits={eqLimits.frequency}
          change={(value) =>
            update((current) => ({ ...current, [selected]: { ...current[selected], frequency: value } }))
          }
        />
        <EqualizerParameterField
          id={`${idPrefix}-gain`}
          label="Gain (dB)"
          hint="Turn it up (above 0) or down (below 0)."
          value={gain}
          limits={eqLimits.gain}
          change={(value) => update((current) => ({ ...current, [selected]: { ...current[selected], gain: value } }))}
        />
        <EqualizerParameterField
          id={`${idPrefix}-shape`}
          label={<span id={`${idPrefix}-shape-label`}>{isMid ? 'Q' : 'Slope'}</span>}
          hint={isMid ? 'Higher affects a narrower range.' : 'Higher makes a sharper change.'}
          value={shape}
          limits={isMid ? eqLimits.q : eqLimits.slope}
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
        id={`${idPrefix}-reset`}
        icon="reset"
        className="justify-self-start"
        onClick={() => {
          update(() => initEq);
          setReset((version) => version + 1);
        }}
      >
        Reset to flat
      </Button>
    </EffectPanel>
  );
}
