import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

for (const browser of ['chrome', 'firefox', 'safari']) {
  test(`the ${browser} build contains the player, popup, and icon without the pitch processor`, async () => {
    const root = resolve(`.output/${browser}-mv3`);
    const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'storage']);
    expect(manifest.web_accessible_resources ?? []).toEqual([]);
    await expect(access(resolve(root, 'effect-processors.js'))).rejects.toMatchObject({ code: 'ENOENT' });
    await Promise.all(
      [
        'player.js',
        'neko.png',
        'miku.png',
        'fonts/sunnexo-45.otf',
        manifest.action.default_popup,
        manifest.icons['128'],
      ].map((file) => access(resolve(root, file))),
    );
  });
}
