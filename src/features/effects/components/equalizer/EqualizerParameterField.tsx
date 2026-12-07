import { useEffect, useEffectEvent, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { EqBand, eqLimits } from '@/domain/equalizer-settings';

type EqualizerParameterFieldProps = Readonly<{
  id: string;
  label: ReactNode;
  value: number;
  limits: (typeof eqLimits)[keyof typeof eqLimits];
  band: EqBand;
  reset: number;
  change: (value: number) => void;
}>;

export function EqualizerParameterField({
  id,
  label,
  value,
  limits,
  band,
  reset,
  change,
}: EqualizerParameterFieldProps) {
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
        className="mt-0.5 block w-full border border-line bg-button px-1 text-ink"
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
