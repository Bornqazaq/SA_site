import { cpSync, existsSync, statSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The API runs on the Node server in the project root (npm start, port 4317) while developing.
// The dev server forwards /api to it. The API rejects requests whose Origin differs from its own host,
// so the proxy rewrites Origin. 127.0.0.1, not localhost: the server listens on IPv4 only and Node may resolve localhost to IPv6 (::1).
const API = process.env.API_URL || 'http://127.0.0.1:4317'; // override with API_URL=http://127.0.0.1:PORT
const proxy = {
  target: API,
  changeOrigin: true,
  configure: (p: any) => p.on('proxyReq', (req: any) => { if (req.getHeader('origin')) req.setHeader('origin', API); })
};

// Fonts, favicon and licences live in ../public/assets (shared with the first frontend). They are served at /assets/*
// in dev and copied into dist/assets on build, so the Worker (which only serves dist) finds them too.
const SHARED = resolve(import.meta.dirname, '../public/assets');
const TYPES: Record<string, string> = { '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
function sharedAssets(): Plugin {
  return {
    name: 'shared-assets',
    configureServer(server) {
      server.middlewares.use('/assets', (req, res, next) => {
        const file = resolve(join(SHARED, decodeURIComponent((req.url || '').split('?')[0])));
        if (!file.startsWith(SHARED) || !existsSync(file) || !statSync(file).isFile() || !TYPES[extname(file)]) return next();
        res.setHeader('Content-Type', TYPES[extname(file)]);
        res.end(readFileSync(file));
      });
    },
    writeBundle(options) {
      cpSync(SHARED, resolve(options.dir || 'dist', 'assets'), { recursive: true });
    }
  };
}

export default defineConfig({
  build: { chunkSizeWarningLimit: 800 },
  plugins: [react(), tailwindcss(), sharedAssets()],
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: ['..'] }, // shared logic lives in ../public (core.js, rating.js, rewards.js, logos.js, logo.js)
    proxy: { '/api': proxy }
  },
  preview: { port: 5174, proxy: { '/api': proxy } }
});
