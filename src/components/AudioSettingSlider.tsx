import { limits, type SettingKey } from '@/domain/mix-settings';
import { formatSetting } from '@/lib/format-audio-settings';
import { SettingValueOutput } from './SettingValueOutput';
import { cn } from '@/lib/class-names';
import type { JSX } from 'react';

const toneStepOctaves = 0.01;

type AudioSettingSliderProps = Readonly<{
  setting: SettingKey;
  label: string;
  accessibleLabel?: string;
  value: number;
  change: (key: SettingKey, value: number) => void;
  stacked?: boolean;
  disabled?: boolean;
}>;

export function AudioSettingSlider({
  setting,
  label,
  accessibleLabel,
  value,
  change,
  stacked,
  disabled,
}: AudioSettingSliderProps): JSX.Element {
  const limit = limits[setting];
  const isTone = setting === 'tapeTone' || setting === 'distortionTone';
  const displayed = formatSetting[setting](value);
  const input = (
    <input
      id={setting}
      className={cn(
        'h-5 w-full cursor-pointer appearance-none bg-transparent disabled:cursor-default',
        'slider-track:box-border slider-track:h-1.5 slider-track:border slider-track:border-line slider-track:border-r-shade slider-track:border-b-shade slider-track:bg-groove',
        'slider-thumb:box-border slider-thumb:h-4.5 slider-thumb:w-2.75 slider-thumb:appearance-none slider-thumb:rounded-none slider-thumb:border slider-thumb:border-line slider-thumb:bg-button slider-thumb:shadow-thumb webkit-slider-thumb:-mt-1.75',
        stacked && 'col-span-2',
      )}
      type="range"
      aria-label={accessibleLabel}
      aria-valuetext={displayed}
      min={isTone ? 0 : limit.min}
      max={isTone ? Math.log2(limit.max / limit.min) : limit.max}
      step={isTone ? toneStepOctaves : limit.step}
      value={isTone ? Math.log2(value / limit.min) : value}
      onChange={({ currentTarget: { valueAsNumber } }) =>
        change(setting, isTone ? limit.min * 2 ** valueAsNumber : valueAsNumber)
      }
      disabled={disabled}
    />
  );
  const output = (
    <SettingValueOutput id={`${setting}-value`} htmlFor={setting}>
      {displayed}
    </SettingValueOutput>
  );
  const [beside, below] = stacked ? [output, input] : [input, output];
  return (
    <>
      <label htmlFor={setting}>{label}</label>
      {beside}
      {below}
    </>
  );
}
