import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { copyLicenses } from './scripts/licenses.mjs';

const pdfAssets = fileURLToPath(new URL('./node_modules/pdfjs-dist/', import.meta.url));
const folders = ['cmaps', 'standard_fonts', 'wasm', 'iccs'].filter(
  (folder) => existsSync(join(pdfAssets, folder)),
);

function listFiles(root: string, prefix = ''): string[] {
  return readdirSync(join(root, prefix), { withFileTypes: true }).flatMap((entry) => {
    const name = prefix + entry.name;
    return entry.isDirectory() ? listFiles(root, name + '/') : [name];
  });
}

export default defineConfig({
  base: '/pdf-studio/',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'local-pdf-assets-and-offline-cache',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const match = request.url?.match(/^\/pdf-studio\/pdf-assets\/([a-z_]+)\/([\w.-]+)$/);
          if (!match || !folders.includes(match[1])) return next();
          const path = join(pdfAssets, match[1], match[2]);
          if (!existsSync(path) || match[2] === '.' || match[2] === '..') return next();
          response.setHeader('Content-Type', path.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
          response.end(readFileSync(path));
        });
      },
      closeBundle() {
        for (const folder of folders) {
          cpSync(join(pdfAssets, folder), join('dist', 'pdf-assets', folder), { recursive: true });
        }
        copyLicenses('dist');
        const paths = listFiles('dist').filter((file) =>
          file !== 'sw.js' && file !== 'THIRD_PARTY_LICENSES.md'
          && !file.startsWith('licenses/') && !/(?:^|\/)LICENSE[^/]*$/i.test(file),
        ).sort();
        const hash = createHash('sha256');
        for (const path of paths) hash.update(path).update(readFileSync(join('dist', path)));
        const template = readFileSync('src/service-worker.js', 'utf8');
        hash.update(template);
        writeFileSync('dist/sw.js', template
          .replace('BUILD_CACHE_KEY', hash.digest('hex').slice(0, 16))
          .replace('/* BUILD_FILES */ []', JSON.stringify(paths)));
      },
    },
  ],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['pdfjs-dist'] },
});
