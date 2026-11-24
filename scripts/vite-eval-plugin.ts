/**
 * DEV-ONLY Vite plugin for the eval page (eval.html). It serves the public Commons eval photos and
 * persists results to results/eval-raw.json, so the eval can run in ANY Nano-enabled Chrome
 * (including the user's own) with one click, without CDP. It is never part of the production build
 * (`apply: 'serve'`).
 */
import type { Plugin } from 'vite';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const RAW = 'results/eval-raw.json';

export function evalPlugin(): Plugin {
  return {
    name: 'tell-eval',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith('/__eval/')) return next();
        // Only the local dev server's own pages may call this.
        const origin = req.headers.origin;
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
          res.statusCode = 403;
          return res.end();
        }
        try {
          if (req.method === 'GET' && url === '/__eval/dataset') {
            res.setHeader('content-type', 'application/json');
            return res.end(await readFile('eval/dataset.json'));
          }
          const photo = url.match(/^\/__eval\/photo\/(e\d{2})$/);
          if (req.method === 'GET' && photo) {
            res.setHeader('content-type', 'image/jpeg');
            return res.end(await readFile(`eval/photos/${photo[1]}.jpg`));
          }
          if (req.method === 'GET' && url === '/__eval/results') {
            res.setHeader('content-type', 'application/json');
            return res.end(existsSync(RAW) ? await readFile(RAW) : '{}');
          }
          if (req.method === 'POST' && url === '/__eval/result') {
            const chunks: Buffer[] = [];
            for await (const c of req) chunks.push(c as Buffer);
            const { id, result } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if (!/^e\d{2}$/.test(id)) throw new Error('bad id');
            await mkdir('results', { recursive: true });
            const all = existsSync(RAW) ? JSON.parse(await readFile(RAW, 'utf8')) : {};
            all[id] = result;
            await writeFile(RAW, JSON.stringify(all, null, 2));
            return res.end('ok');
          }
          res.statusCode = 404;
          res.end();
        } catch (e) {
          res.statusCode = 500;
          res.end(String((e as Error).message));
        }
      });
    },
  };
}
