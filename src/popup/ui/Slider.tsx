import { limits, type SettingKey } from '@/domain/settings';
import { formatSetting } from '../format';
import { ValueOutput } from './ValueOutput';
import { cn } from '@/lib/cn';

const toneStepOctaves = 0.01;

type SliderProps = Readonly<{
  setting: SettingKey;
  label: string;
  accessibleLabel?: string;
  value: number;
  change: (key: SettingKey, value: number) => void;
  stacked?: boolean;
  disabled?: boolean;
}>;

export function Slider({ setting, label, accessibleLabel, value, change, stacked, disabled }: SliderProps) {
  const limit = limits[setting];
  const isTone = setting === 'tapeTone' || setting === 'distortionTone';
  const displayed = formatSetting[setting](value);
  const input = (
    <input
      id={setting}
      className={cn(
        'h-6.5 w-full cursor-pointer appearance-none bg-transparent disabled:cursor-default',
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
    <ValueOutput id={`${setting}-value`} htmlFor={setting}>
      {displayed}
    </ValueOutput>
  );
  return (
    <>
      <label htmlFor={setting}>{label}</label>
      {stacked ? output : input}
      {stacked ? input : output}
    </>
  );
}
