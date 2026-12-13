import type { NumberLimits } from '@/lib/number-in-range';
import { SettingValueOutput } from './SettingValueOutput';
import { cn } from '@/lib/class-names';
import type { JSX } from 'react';

const toneStepOctaves = 0.01;

type AudioSettingSliderProps = Readonly<{
  id: string;
  label: string;
  hint: string;
  accessibleLabel?: string;
  value: number;
  limits: NumberLimits;
  format: (value: number) => string;
  octaves?: boolean;
  change: (value: number) => void;
  stacked?: boolean;
  disabled?: boolean;
}>;

export function AudioSettingSlider({
  id,
  label,
  hint,
  accessibleLabel,
  value,
  limits: limit,
  format,
  octaves,
  change,
  stacked,
  disabled,
}: AudioSettingSliderProps): JSX.Element {
  const displayed = format(value);
  const input = (
    <input
      id={id}
      className={cn(
        'h-5 w-full cursor-grab appearance-none bg-transparent active:cursor-grabbing disabled:cursor-default',
        'slider-track:box-border slider-track:h-1.5 slider-track:border slider-track:border-line slider-track:border-r-shade slider-track:border-b-shade slider-track:bg-groove',
        'slider-thumb:box-border slider-thumb:h-4.5 slider-thumb:w-2.75 slider-thumb:appearance-none slider-thumb:rounded-none slider-thumb:border slider-thumb:border-line slider-thumb:bg-button slider-thumb:shadow-thumb webkit-slider-thumb:-mt-1.75',
        stacked && 'col-span-2',
      )}
      type="range"
      aria-label={accessibleLabel}
      title={hint}
      aria-valuetext={displayed}
      min={octaves ? 0 : limit.min}
      max={octaves ? Math.log2(limit.max / limit.min) : limit.max}
      step={octaves ? toneStepOctaves : limit.step}
      value={octaves ? Math.log2(value / limit.min) : value}
      onChange={({ currentTarget: { valueAsNumber } }) =>
        change(octaves ? limit.min * 2 ** valueAsNumber : valueAsNumber)
      }
      disabled={disabled}
    />
  );
  const output = (
    <SettingValueOutput id={`${id}-value`} htmlFor={id}>
      {displayed}
    </SettingValueOutput>
  );
  const [beside, below] = stacked ? [output, input] : [input, output];
  return (
    <>
      <label htmlFor={id} title={hint}>
        {label}
      </label>
      {beside}
      {below}
    </>
  );
}
