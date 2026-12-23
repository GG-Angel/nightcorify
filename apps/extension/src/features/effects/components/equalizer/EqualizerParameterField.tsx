import type { eqLimits } from '@nightcorify/formats/domain/equalizer-settings';
import { type JSX, type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';

type EqualizerParameterFieldProps = Readonly<{
  id: string;
  label: ReactNode;
  hint: string;
  value: number;
  limits: (typeof eqLimits)[keyof typeof eqLimits];
  change: (value: number) => void;
}>;

export function EqualizerParameterField({
  id,
  label,
  hint,
  value,
  limits,
  change,
}: EqualizerParameterFieldProps): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (inputRef.current) {
      inputRef.current.value = String(value);
    }
  }, [value]);

  const commit = (input: HTMLInputElement) => {
    if (input.reportValidity()) {
      change(input.valueAsNumber);
    }
  };

  const commitNativeChange = useEffectEvent(commit);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) {
      return;
    }

    const onChange = () => commitNativeChange(input);
    input.addEventListener('change', onChange);
    return () => input.removeEventListener('change', onChange);
  }, []);

  return (
    <label htmlFor={id} title={hint}>
      {label}
      <input
        ref={inputRef}
        className="border-line bg-button text-ink mt-0.5 block h-6 w-full border px-2"
        id={id}
        type="number"
        required
        {...limits}
        defaultValue={value}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit(event.currentTarget);
          }
        }}
      />
    </label>
  );
}
