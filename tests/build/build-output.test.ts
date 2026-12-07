import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

for (const browser of ['chrome', 'firefox', 'safari']) {
  test(`the ${browser} build packages only the supported effects`, async () => {
    const root = resolve(`.output/${browser}-mv3`);
    const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'storage']);
    const worklet = 'signalsmith-stretch.mjs';
    const resources = manifest.web_accessible_resources?.flatMap(({ resources }: { resources: string[] }) => resources);
    const player = await readFile(resolve(root, 'player.js'), 'utf8');
    if (browser === 'firefox') {
      expect(resources ?? []).not.toContain(worklet);
      await expect(access(resolve(root, worklet))).rejects.toMatchObject({ code: 'ENOENT' });
      expect(player).not.toContain(worklet);
      expect(player).not.toContain('Signalsmith Pitch Shift could not run.');
    } else {
      expect(resources).toContain(worklet);
      await access(resolve(root, worklet));
    }
    await Promise.all(
      [
        'player.js',
        'neko.png',
        'miku.png',
        'fonts/sunnexo-45.otf',
        manifest.action.default_popup,
        manifest.options_ui.page,
        manifest.icons['128'],
      ].map((file) => access(resolve(root, file))),
    );
  });
}
