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
      className={cn('slider', stacked && 'col-span-2')}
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
