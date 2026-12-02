import { createRequire } from 'node:module';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig, type UserManifest } from 'wxt';
import { processorPath } from './src/effects/processor-path';

const require = createRequire(import.meta.url);
const minVersions = { chrome: 120, firefox: 128, safari: 17 };
// Licenses of the code bundled into the extension (tslib is 0BSD and needs none).
const licenses = {
  'SoundTouchJS.txt': '@soundtouchjs/audio-worklet/LICENSE',
  'Tone.js.txt': 'tone/LICENSE.md',
  'standardized-audio-context.txt': 'standardized-audio-context/LICENSE',
  'automation-events.txt': 'automation-events/LICENSE',
  'babel-runtime.txt': '@babel/runtime/LICENSE',
  'valibot.txt': 'valibot/LICENSE.md',
};

export default defineConfig({
  srcDir: 'src',
  publicDir: 'src/public',
  manifestVersion: 3,
  modules: ['@wxt-dev/auto-icons'],
  autoIcons: {
    baseIconPath: fileURLToPath(new URL('./src/public/neko.png', import.meta.url)),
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
  vite: () => ({ plugins: [tailwindcss()], build: { target: Object.entries(minVersions).map(([name, version]) => `${name}${version}`) } }),
  hooks: {
    'prepare:publicPaths': (_, paths) => { paths.push(processorPath); },
    'build:publicAssets': (_, files) => {
      files.push(
        { absoluteSrc: require.resolve('@soundtouchjs/audio-worklet/processor'), relativeDest: processorPath },
        ...Object.entries(licenses).map(([name, file]) => ({
          absoluteSrc: fileURLToPath(new URL(`./node_modules/${file}`, import.meta.url)),
          relativeDest: `licenses/${name}`,
        })),
      );
    },
  },
});
