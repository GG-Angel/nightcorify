import { Button } from '@/components/Button';
import { PixelIcon } from '@/components/PixelIcon';

type PlayerPowerButtonProps = Readonly<{
  limited: boolean;
  enabled: boolean;
  disabled: boolean;
  toggle: () => void;
}>;

export function PlayerPowerButton({ limited, enabled, disabled, toggle }: PlayerPowerButtonProps) {
  const label = limited ? 'Playback controls' : 'Effects';

  return (
    <Button
      id="power"
      size="icon"
      aria-label={label}
      title={label}
      aria-pressed={enabled}
      disabled={disabled}
      onClick={toggle}
    >
      <PixelIcon name="power" />
    </Button>
  );
}
