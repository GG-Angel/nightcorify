import type { JSX } from 'react';

export function SkinBanner({ url }: Readonly<{ url: string | undefined }>): JSX.Element {
  return (
    <div className="border-line bg-panel mt-1 h-20 border">
      {url ? <img className="size-full object-cover" src={url} alt="" /> : null}
    </div>
  );
}
