import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig, type UserManifest } from 'wxt';
import { processorPath } from './src/effects/processor-path';

const minVersions = { chrome: 120, firefox: 128, safari: 17 };
const licenses = {
  'SoundTouchJS.txt': '@soundtouchjs/phase-vocoder-worklet/LICENSE',
  'Tone.js.txt': 'tone/LICENSE.md',
  'standardized-audio-context.txt': 'standardized-audio-context/LICENSE',
  'automation-events.txt': 'automation-events/LICENSE',
  'babel-runtime.txt': '@babel/runtime/LICENSE',
  'valibot.txt': 'valibot/LICENSE.md',
  'auto-animate.txt': '@formkit/auto-animate/LICENSE',
};

export default defineConfig({
  srcDir: 'src',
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
      web_accessible_resources: [{ resources: [processorPath], matches: ['*://*/*'] }],
    };
    if (browser === 'firefox') {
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
    plugins: [tailwindcss()],
    build: { target: Object.entries(minVersions).map(([name, version]) => `${name}${version}`) },
  }),
  hooks: {
    'build:publicAssets': (_, files) => {
      files.push(
        {
          absoluteSrc: fileURLToPath(import.meta.resolve('@soundtouchjs/phase-vocoder-worklet/processor')),
          relativeDest: processorPath,
        },
        ...Object.entries(licenses).map(([name, file]) => ({
          absoluteSrc: fileURLToPath(new URL(`./node_modules/${file}`, import.meta.url)),
          relativeDest: `licenses/${name}`,
        })),
      );
    },
  },
});
