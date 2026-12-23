import type { NumberLimits } from '@nightcorify/formats/lib/number-in-range';
import { percentPerUnit } from '@nightcorify/formats/lib/units';
import { cn } from '@nightcorify/ui/lib/class-names';
import type { JSX } from 'react';
import { SettingValueOutput } from './SettingValueOutput';

const toneStepOctaves = 0.01;

const percentAlong = (setting: number, { min, max }: NumberLimits): number =>
  ((setting - min) / (max - min)) * percentPerUnit;

type AudioSettingSliderProps = Readonly<{
  id: string;
  label: string;
  hint: string;
  accessibleLabel?: string;
  value: number;
  limits: NumberLimits;
  format: (value: number) => string;
  octaves?: boolean;
  neutral?: number;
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
  neutral,
  change,
  stacked,
  disabled,
}: AudioSettingSliderProps): JSX.Element {
  const displayed = format(value);

  const input = (
    <input
      id={id}
      className={cn(
        'relative block h-5 w-full cursor-grab appearance-none bg-transparent active:cursor-grabbing disabled:cursor-default',
        'slider-track:box-border slider-track:h-1.5 slider-track:border slider-track:border-line slider-track:border-r-shade slider-track:border-b-shade slider-track:bg-groove',
        'slider-thumb:box-border slider-thumb:h-4.5 slider-thumb:w-2.75 slider-thumb:appearance-none slider-thumb:rounded-none slider-thumb:border slider-thumb:border-line slider-thumb:bg-button slider-thumb:shadow-thumb webkit-slider-thumb:-mt-1.75',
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

  const neutralMark = neutral !== undefined && (
    <svg
      className="pointer-events-none absolute top-0.5 left-[calc(--spacing(2.75)/2)] h-4 w-[calc(100%-(--spacing(2.75)))]"
      aria-hidden="true"
    >
      <rect className="fill-shade" x={`${percentAlong(neutral, limit)}%`} width="1" height="100%" />
    </svg>
  );

  const slider = (
    <div className={cn('relative', stacked && 'col-span-2')}>
      {neutralMark}
      {input}
    </div>
  );

  const [beside, below] = stacked ? [output, slider] : [slider, output];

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
