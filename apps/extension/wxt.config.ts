import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type UserConfig, type UserManifest } from 'wxt';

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
  'pixel-icon-library.txt': '@hackernoon/pixel-icon-library/LICENSE',
  'departure-mono.txt': '@nightcorify/ui/src/fonts/DepartureMono-LICENSE.txt',
};

const workspaceNodeModules = new URL('../../node_modules/', import.meta.url);

const extensionConfig: UserConfig = defineConfig({
  srcDir: 'src',
  imports: false,
  manifestVersion: 3,
  modules: ['@wxt-dev/auto-icons'],
  manifest: ({ browser }) => {
    const manifest: UserManifest = {
      name: 'Nightcorify',
      permissions: ['activeTab', 'scripting', 'storage', 'unlimitedStorage'],
      minimum_chrome_version: browser === 'chrome' ? String(minVersions.chrome) : undefined,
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
    'build:publicAssets': (_, files) => {
      files.push(
        ...Object.entries(licenses).map(([name, file]) => ({
          absoluteSrc: fileURLToPath(new URL(file, workspaceNodeModules)),
          relativeDest: `licenses/${name}`,
        })),
      );
    },
  },
});
export default extensionConfig;
