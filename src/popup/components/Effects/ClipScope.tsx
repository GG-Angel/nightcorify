import { useEffect, useRef, useState } from 'react';
import { readClipScope } from '@/bridge/popup-client';
import { warn } from '@/lib/log';
import { dbToAmplitude, millisecondsPerSecond } from '@/lib/units';
import { scopePoints, type ClipScope as Scope } from '@/model/clip-scope';

const intervalMs = 50;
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
  const [scope, setScope] = useState<Scope | null>(null);
  const inFlight = useRef<Promise<Scope | null> | null>(null);

  useEffect(() => {
    setScope(null);
    if (tabId === undefined) return;
    const tab = tabId;
    let active = true;
    let generation = 0;
    let failed = false;
    let timer: ReturnType<typeof setTimeout>;

    function schedule() {
      if (active && !document.hidden)
        timer = setTimeout(() => void sample(), failed ? millisecondsPerSecond : intervalMs);
    }

    async function sample() {
      const request = generation;
      const previous = inFlight.current;
      if (previous !== null) {
        await previous.then(
          () => undefined,
          () => undefined,
        );
        if (active && request === generation) schedule();
        return;
      }

      const pending = readClipScope(tab);
      inFlight.current = pending;
      try {
        const next = await pending;
        if (active && request === generation) {
          failed = false;
          setScope(next);
        }
      } catch (error) {
        if (active && request === generation) {
          if (!failed) warn('Could not update the clip scope.', error);
          failed = true;
          setScope(null);
        }
      } finally {
        inFlight.current = null;
        if (active && request === generation) schedule();
      }
    }

    function refresh() {
      generation++;
      failed = false;
      clearTimeout(timer);
      setScope(null);
      schedule();
    }
    function stop() {
      active = false;
      clearTimeout(timer);
    }
    schedule();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pagehide', stop);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pagehide', stop);
    };
  }, [tabId]);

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
