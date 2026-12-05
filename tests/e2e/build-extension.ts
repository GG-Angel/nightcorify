import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export default function buildExtension() {
  execSync('bun run build', { cwd: fileURLToPath(new URL('../..', import.meta.url)), stdio: 'inherit' });
}
