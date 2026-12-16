import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { onRequestPost as validateKey } from './functions/api/validate-gemini-key.js';
import { onRequestPost as generate } from './functions/api/gemini.js';
import { onRequestPost as deepseek } from './functions/api/deepseek.js';
import { thirdPartyNotices, noticeWorkerModules } from './scripts/third-party-notices.mjs';

const noticeWorkers = { moduleIds: new Set<string>() };

const commit = process.env.CF_PAGES_COMMIT_SHA || '';
const buildMarker = /^[a-f0-9]{7,40}$/i.test(commit) ? parseInt(commit.slice(0, 6), 16) % 1000 : 0;
const appRelease = `${new Date().toISOString().slice(0, 10).replace(/-/g, '.')}-feedback.${buildMarker}`;
const requestedRelease = process.env.UHPAB_APP_RELEASE;
if (requestedRelease && !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(requestedRelease)) throw new Error('Invalid application release label.');

const localResearchApi = (): Plugin => ({
  name: 'local-research-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const handler = req.url === '/api/deepseek' ? deepseek : req.url === '/api/validate-gemini-key' ? validateKey : req.url === '/api/gemini' ? generate : null;
      if (!handler) return next();
      if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
      try {
        const chunks: Buffer[] = []; let size = 0;
        for await (const chunk of req) { size += chunk.length; if (size > 220000) { res.writeHead(413); res.end(); return; } chunks.push(Buffer.from(chunk)); }
        const request = new Request(`http://127.0.0.1${req.url}`, {method:'POST',headers:{'Content-Type':'application/json'},body:Buffer.concat(chunks).toString('utf8')});
        const response = await handler({request,env:{}});
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
      } catch { res.writeHead(502, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify({error:'The local research connection failed. Please retry.'})); }
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    __APP_RELEASE__: JSON.stringify(requestedRelease || appRelease),
  },
  server: {
    host: "127.0.0.1",
    port: 8080,
  },
  preview: { host: "127.0.0.1" },
  // Discover the worker dependency before the first PDF export so Vite doesn't reload mid-download.
  optimizeDeps: { include: ['pdfmake/build/pdfmake.js'] },
  // Keep the previous compilation target when upgrading the build tool.
  build: { target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"] },
  // PDF report dependencies contain optional imports; keep worker output self-contained.
  worker: { plugins: () => [noticeWorkerModules(noticeWorkers)], rollupOptions: { output: { inlineDynamicImports: true } } },
  plugins: [
    react(),
    thirdPartyNotices({workspace:__dirname,scope:'application',workers:noticeWorkers}),
    localResearchApi(),
    mode === 'development' &&
    componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
