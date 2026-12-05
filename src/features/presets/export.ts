import type { ExportPreset } from './types';

export function downloadPresets(presets: ExportPreset[]) {
  const file = {
    version: 2,
    presets: presets.map(({ mode, name, settings }) => ({ mode, name, settings })),
  };
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nightcorify-presets.json';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
