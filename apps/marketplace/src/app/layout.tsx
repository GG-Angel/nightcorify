import type { Metadata } from 'next';
import type { JSX } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nightcorify',
  description: 'Share presets and skins for Nightcorify.',
};

export default function RootLayout({ children }: LayoutProps<'/'>): JSX.Element {
  return (
    <html lang="en">
      <body className="bg-desk">{children}</body>
    </html>
  );
}
