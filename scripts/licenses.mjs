import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export function copyLicenses(output) {
  const root = process.cwd();
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const visited = new Set();
  const queue = [...Object.keys(manifest.dependencies), 'tailwindcss'].map((name) => [name, root]);
  while (queue.length) {
    const [name, from] = queue.shift();
    let parent = from;
    let source = join(parent, 'node_modules', name);
    while (!existsSync(join(source, 'package.json')) && parent !== root) {
      parent = dirname(parent);
      source = join(parent, 'node_modules', name);
    }
    const pkg = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
    const key = `${name}@${pkg.version}`;
    if (visited.has(key)) continue;
    visited.add(key);
    const target = resolve(output, 'licenses', key.replace('/', '__'));
    mkdirSync(target, { recursive: true });
    const notices = readdirSync(source).filter((file) => /^(license|copying|notice|copyright)/i.test(file));
    for (const file of notices.length ? notices : ['README.md']) {
      cpSync(join(source, file), join(target, file), { recursive: true });
    }
    for (const dependency of Object.keys(pkg.dependencies ?? {})) queue.push([dependency, source]);
  }
  cpSync('THIRD_PARTY_LICENSES.md', join(output, 'THIRD_PARTY_LICENSES.md'));
}
