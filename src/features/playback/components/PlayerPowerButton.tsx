import { ToolbarButton } from '@/components/AppWindow';

type PlayerPowerButtonProps = Readonly<{
  limited: boolean;
  enabled: boolean;
  disabled: boolean;
  toggle: () => void;
}>;

export function PlayerPowerButton({ limited, enabled, disabled, toggle }: PlayerPowerButtonProps) {
  const label = limited ? 'Playback controls' : 'Effects';

  return (
    <ToolbarButton
      id="power"
      aria-label={label}
      title={label}
      aria-pressed={enabled}
      disabled={disabled}
      onClick={toggle}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M8 1v7M4.5 3.5a6 6 0 1 0 7 0" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    </ToolbarButton>
  );
}
