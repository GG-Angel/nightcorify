import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'wxt';
import { processorPath } from './src/effects/processor-path';

const require = createRequire(import.meta.url);

export default defineConfig({
  srcDir: 'src',
  publicDir: 'src/public',
  manifestVersion: 3,
  modules: ['@wxt-dev/auto-icons'],
  autoIcons: {
    baseIconPath: fileURLToPath(new URL('./src/public/neko.svg', import.meta.url)),
  },
  manifest: ({ browser }) => ({
    name: 'Nightcorify',
    permissions: ['activeTab', 'scripting'],
    minimum_chrome_version: browser === 'chrome' ? '120' : undefined,
    browser_specific_settings: browser === 'firefox'
      ? {
          gecko: {
            id: '@nightcorify',
            strict_min_version: '128.0',
            data_collection_permissions: { required: ['none'] },
          },
        }
      : browser === 'safari' ? { safari: { strict_min_version: '17.0' } } : undefined,
    web_accessible_resources: [{ resources: [processorPath], matches: ['*://*/*'] }],
  }),
  vite: () => ({ build: { target: ['chrome120', 'firefox128', 'safari17'] } }),
  hooks: {
    'prepare:publicPaths': (_, paths) => { paths.push(processorPath); },
    'build:publicAssets': (_, files) => {
      files.push({
        absoluteSrc: require.resolve('@soundtouchjs/audio-worklet/processor'),
        relativeDest: processorPath,
      }, {
        absoluteSrc: join(dirname(require.resolve('@soundtouchjs/audio-worklet/package.json')), 'LICENSE'),
        relativeDest: 'licenses/SoundTouchJS.txt',
      });
    },
  },
});
