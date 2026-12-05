import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

function precacheSwPlugin(): Plugin {
  return {
    name: 'precache-sw',
    closeBundle() {
      const distDir = fileURLToPath(new URL('./dist', import.meta.url));
      const swPath = join(distDir, 'sw.js');
      if (!existsSync(swPath)) return;

      const assets: string[] = [
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/icon.svg',
        '/apple-touch-icon.png',
        '/icon-192.png',
        '/icon-512.png',
      ];

      const assetsDir = join(distDir, 'assets');
      if (existsSync(assetsDir)) {
        for (const file of readdirSync(assetsDir)) {
          if (file.endsWith('.js') || file.endsWith('.css')) {
            assets.push(`/assets/${file}`);
          }
        }
      }

      const hash = createHash('sha256')
        .update(assets.sort().join('|'))
        .digest('hex')
        .slice(0, 10);
      const version = `mekurideck-${hash}`;

      const template = readFileSync(swPath, 'utf-8');
      const output = template
        .replace("const CACHE_NAME = 'mekurideck-dev';", `const CACHE_NAME = '${version}';`)
        .replace(
          "const PRECACHE_ASSETS = ['/', '/index.html'];",
          `const PRECACHE_ASSETS = ${JSON.stringify(assets, null, 2)};`,
        );
      writeFileSync(swPath, output, 'utf-8');
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), precacheSwPlugin()],
  server: {
    host: true,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
