import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { eqParameters } from '@/model/eq-response';
import { eqBandId, eqBands, eqLimits, initEq, type EqBand, type EqSettings } from '@/model/eq-settings';
import { fromPlot, plot, toX, toY, traceResponse } from './eq-plot';

const bandLabel = { low: 'Low shelf', mid: 'Mid bell', high: 'High shelf' } satisfies Record<EqBand, string>;
const graphFallbackSampleRateHz = 48000;

function ExactField({
  id,
  label,
  value,
  limits,
  band,
  reset,
  change,
}: Readonly<{
  id: string;
  label: React.ReactNode;
  value: number;
  limits: (typeof eqLimits)[keyof typeof eqLimits];
  band: EqBand;
  reset: number;
  change: (value: number) => void;
}>) {
  const inputRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (inputRef.current) inputRef.current.value = String(value);
  }, [value, band, reset]);

  const commit = (input: HTMLInputElement) => {
    if (input.reportValidity()) change(input.valueAsNumber);
  };
  const commitNativeChange = useEffectEvent(commit);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const onChange = () => commitNativeChange(input);
    input.addEventListener('change', onChange);
    return () => input.removeEventListener('change', onChange);
  }, []);

  return (
    <label htmlFor={id}>
      {label}
      <input
        ref={inputRef}
        className="block w-full border border-line bg-button px-1 text-ink"
        id={id}
        type="number"
        required
        {...limits}
        defaultValue={value}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit(event.currentTarget);
        }}
      />
    </label>
  );
}

export function Equalizer({
  eq,
  sampleRate = graphFallbackSampleRateHz,
  disabled,
  update,
}: Readonly<{
  eq: EqSettings;
  sampleRate?: number;
  disabled: boolean;
  update: (edit: (eq: EqSettings) => EqSettings) => void;
}>) {
  const [selected, setSelected] = useState<EqBand>(eqBandId.low);
  const [front, setFront] = useState<EqBand>(eqBandId.low);
  const [reset, setReset] = useState(0);
  const graph = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; band: EqBand; x: number; y: number } | null>(null);
  const refocus = useRef<SVGGElement | null>(null);
  const { low, mid, high } = eq;
  const response = useMemo(
    () => traceResponse({ enabled: false, low, mid, high }, sampleRate),
    [
      low.frequency,
      low.gain,
      low.slope,
      mid.frequency,
      mid.gain,
      mid.q,
      high.frequency,
      high.gain,
      high.slope,
      sampleRate,
    ],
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
    <div className="grid gap-2 border-t border-dashed border-shade px-2.5 py-2 text-text">
      <svg
        ref={graph}
        id="eq-graph"
        className="block w-full border border-line bg-button text-ink select-none"
        viewBox="-8 0 308 149"
        role="img"
        aria-label="EQ frequency response"
      >
        <path
          d="M37 14V126H286M37 70H286M95 14V126M178 14V126M261 14V126"
          fill="none"
          stroke="currentColor"
          opacity=".3"
        />
        <g className="font-sans" fontSize="9" fill="currentColor">
          <text x="29" y="17" textAnchor="end">
            +12 dB
          </text>
          <text x="29" y="73" textAnchor="end">
            0 dB
          </text>
          <text x="29" y="129" textAnchor="end">
            -12 dB
          </text>
          <text x="95" y="144" textAnchor="middle">
            100 Hz
          </text>
          <text x="178" y="144" textAnchor="middle">
            1 kHz
          </text>
          <text x="261" y="144" textAnchor="middle">
            10 kHz
          </text>
          <text
            id="eq-overflow"
            x="281"
            y="27"
            textAnchor="end"
            aria-label={response.overflow ? 'Combined response extends beyond the graph scale' : undefined}
          >
            {response.overflow}
          </text>
        </g>
        <defs>
          <clipPath id="eq-plot">
            <rect id="eq-plot-bounds" {...plot} />
          </clipPath>
        </defs>
        <path
          id="eq-response"
          d={response.path}
          clipPath="url(#eq-plot)"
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
                className="eq-handle"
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
                <circle r="9" />
                <text>{eqBands.indexOf(band) + 1}</text>
              </g>
            );
          })}
        </g>
      </svg>
      <fieldset id="eq-band-selectors" className="grid grid-cols-3 gap-1.5">
        <legend className="sr-only">EQ bands</legend>
        {eqBands.map((band) => (
          <button
            key={band}
            className="key"
            type="button"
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
          </button>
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
      <button
        id="eq-reset"
        className="key justify-self-start px-2"
        type="button"
        onClick={() => {
          update((current) => ({ ...initEq, enabled: current.enabled }));
          setReset((version) => version + 1);
        }}
      >
        Reset to flat
      </button>
    </div>
  );
}
