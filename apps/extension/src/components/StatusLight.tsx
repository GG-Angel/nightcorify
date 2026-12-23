import type { JSX } from 'react';

type StatusLightProps = Readonly<{
  id?: string | undefined;
  mode?: string | undefined;
}>;

export function StatusLight({ id, mode }: StatusLightProps): JSX.Element {
  return (
    <span
      id={id}
      className="border-line bg-shade data-[mode=live]:bg-live data-[mode=notice]:bg-notice mt-0.75 size-3 flex-none border"
      aria-hidden="true"
      data-mode={mode}
    />
  );
}
