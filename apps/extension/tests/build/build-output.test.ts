import { access, readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const pixelFontFile = /^DepartureMono-Regular-[\w-]+\.woff2$/;

for (const browser of ['chrome', 'firefox', 'safari']) {
  test(`the ${browser} build packages the extension files`, async () => {
    const root = resolve(`.output/${browser}-mv3`);
    const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'storage', 'unlimitedStorage']);
    await Promise.all(
      [
        'player.js',
        'licenses/departure-mono.txt',
        manifest.action.default_popup,
        manifest.options_ui.page,
        manifest.icons['128'],
      ].map((file) => access(resolve(root, file))),
    );

    const assets = await readdir(resolve(root, 'assets'));
    expect(assets.some((file) => pixelFontFile.test(file))).toBe(true);
  });
}
