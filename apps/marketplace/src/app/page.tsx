import { AppWindow } from '@nightcorify/ui/components/AppWindow';
import { TitleBar } from '@nightcorify/ui/components/TitleBar';
import type { JSX } from 'react';

export default function HomePage(): JSX.Element {
  return (
    <AppWindow className="mx-auto mt-16 w-80">
      <TitleBar>
        <h1>Nightcorify</h1>
      </TitleBar>
      <p className="p-3">Share presets and skins.</p>
    </AppWindow>
  );
}
