// Small static file server for local use. In production, GitHub Pages serves docs/ directly.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../docs', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

export const createServer = () => http.createServer(async (req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'GET only');
  let file;
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.includes('\0')) throw new Error('null byte');
    file = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
  } catch {
    return send(400, 'text/plain', 'Invalid URL');
  }
  if (!file.startsWith(ROOT + path.sep)) return send(403, 'text/plain', 'Forbidden');
  try {
    return send(200, MIME[path.extname(file)] || 'application/octet-stream', await readFile(file));
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'EISDIR') return send(404, 'text/plain', 'Not found');
    console.error(err);
    return send(500, 'text/plain', 'Internal error');
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1'; // local only by default; HOST=0.0.0.0 opens it to the network
  createServer().listen(port, host, () => {
    console.log(`Hardwood → http://localhost:${port}`);
    if (host === '0.0.0.0') {
      for (const i of Object.values(networkInterfaces()).flat()) {
        if (i.family === 'IPv4' && !i.internal) console.log(`Local network → http://${i.address}:${port}`);
      }
    }
  });
}
