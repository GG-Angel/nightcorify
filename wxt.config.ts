import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, type UserConfig, type UserManifest } from 'wxt';
import { pitchWorkletPath } from './src/audio/effects/pitch-shift/pitch-worklet-path';

const firefox = 'firefox';
const minVersions = { chrome: 120, [firefox]: 128, safari: 17 };
const licenses = {
  'Tone.js.txt': 'tone/LICENSE.md',
  'standardized-audio-context.txt': 'standardized-audio-context/LICENSE',
  'automation-events.txt': 'automation-events/LICENSE',
  'babel-runtime.txt': '@babel/runtime/LICENSE',
  'valibot.txt': 'valibot/LICENSE.md',
  'auto-animate.txt': '@formkit/auto-animate/LICENSE',
  'react.txt': 'react/LICENSE',
  'react-dom.txt': 'react-dom/LICENSE',
  'react-hook-form.txt': 'react-hook-form/LICENSE',
  'scheduler.txt': 'scheduler/LICENSE',
  'clsx.txt': 'clsx/license',
  'tailwind-merge.txt': 'tailwind-merge/LICENSE.md',
};

const extensionConfig: UserConfig = defineConfig({
  srcDir: 'src',
  imports: false,
  manifestVersion: 3,
  modules: ['@wxt-dev/auto-icons'],
  autoIcons: {
    baseIconPath: fileURLToPath(new URL('./public/neko.png', import.meta.url)),
  },
  manifest: ({ browser }) => {
    const manifest: UserManifest = {
      name: 'Nightcorify',
      permissions: ['activeTab', 'scripting', 'storage'],
      minimum_chrome_version: browser === 'chrome' ? String(minVersions.chrome) : undefined,
      web_accessible_resources:
        browser === firefox ? undefined : [{ resources: [pitchWorkletPath], matches: ['*://*/*'] }],
    };
    if (browser === firefox) {
      manifest.browser_specific_settings = {
        gecko: {
          id: '@nightcorify',
          strict_min_version: `${minVersions.firefox}.0`,
          data_collection_permissions: { required: ['none'] },
        },
      };
    } else if (browser === 'safari') {
      manifest.browser_specific_settings = { safari: { strict_min_version: `${minVersions.safari}.0` } };
    }
    return manifest;
  },
  vite: () => ({
    plugins: [react(), tailwindcss()],
    build: { target: Object.entries(minVersions).map(([name, version]) => `${name}${version}`) },
  }),
  hooks: {
    'build:publicAssets': ({ config }, files) => {
      if (config.browser !== firefox) {
        files.push({
          absoluteSrc: fileURLToPath(import.meta.resolve('signalsmith-stretch')),
          relativeDest: pitchWorkletPath,
        });
      }
      files.push(
        ...Object.entries(licenses).map(([name, file]) => ({
          absoluteSrc: fileURLToPath(new URL(`./node_modules/${file}`, import.meta.url)),
          relativeDest: `licenses/${name}`,
        })),
      );
    },
  },
});
export default extensionConfig;
