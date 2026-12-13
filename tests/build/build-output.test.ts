import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

for (const browser of ['chrome', 'firefox', 'safari']) {
  test(`the ${browser} build packages the extension files`, async () => {
    const root = resolve(`.output/${browser}-mv3`);
    const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'storage']);
    await Promise.all(
      [
        'player.js',
        'neko.png',
        'miku.png',
        'fonts/DepartureMono-Regular.woff2',
        manifest.action.default_popup,
        manifest.options_ui.page,
        manifest.icons['128'],
      ].map((file) => access(resolve(root, file))),
    );
  });
}
