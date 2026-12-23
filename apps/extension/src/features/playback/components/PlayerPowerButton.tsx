import { Button } from '@nightcorify/ui/components/Button';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import type { JSX } from 'react';

type PlayerPowerButtonProps = Readonly<{
  limited: boolean;
  enabled: boolean;
  disabled: boolean;
  toggle: () => void;
}>;

export function PlayerPowerButton({ limited, enabled, disabled, toggle }: PlayerPowerButtonProps): JSX.Element {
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
