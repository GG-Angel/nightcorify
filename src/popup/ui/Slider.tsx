import { limits, type SettingKey } from '@/domain/settings';
import { formatSetting } from '../format';

const toneStepOctaves = 0.01;
const outputClass = 'rounded-xs bg-button px-1 py-px text-center whitespace-nowrap text-ink';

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
      className={stacked ? 'slider col-span-2' : 'slider'}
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
    <output id={`${setting}-value`} className={outputClass} htmlFor={setting} aria-live="off">
      {displayed}
    </output>
  );
  return (
    <>
      <label htmlFor={setting}>{label}</label>
      {stacked ? output : input}
      {stacked ? input : output}
    </>
  );
}

export { outputClass };
