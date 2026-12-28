import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Writes the service worker (service-worker.js) into the build as /sw.js, with the files it
 * keeps on the device: the page, the built scripts and styles, the files in public/, and the
 * fonts for Latin scripts (the others are many, and seldom needed). Its version is a hash of
 * them all, so each build with a change makes a new one, and devices take it up on their next
 * visit.
 */
function serviceWorker(): Plugin {
  let publicDir = '';
  return {
    name: 'dayferry-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const files: string[] = [];
      for (const [name, output] of Object.entries(bundle)) {
        if (name.endsWith('.map') || (/\.woff2?$/.test(name) && !/latin.*\.woff2$/.test(name)))
          continue;
        files.push(`/${name}`);
        hash.update(name);
        if (name === 'index.html' && output.type === 'asset') hash.update(output.source);
      }
      for (const name of readdirSync(publicDir)) {
        files.push(`/${name}`);
        hash.update(name).update(readFileSync(path.join(publicDir, name)));
      }
      const template = readFileSync(path.resolve(import.meta.dirname, 'service-worker.js'), 'utf8');
      hash.update(template);
      files.sort();
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace("'__DAYFERRY_VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 16)))
          .replace('__DAYFERRY_FILES__', JSON.stringify(files)),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: {
    port: 5173,
    // The API's development port; see apps/api/src/dev.ts.
    proxy: { '/api': `http://localhost:${process.env.API_PORT ?? '3000'}` },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
