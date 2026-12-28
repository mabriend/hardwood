import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { handleApi } from './api.js';
import { createAuth, loginPage, readForm } from './auth.js';

const gzip = promisify(zlib.gzip);
const ROOT = fileURLToPath(new URL('../public', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https://*.espncdn.com https://espnmedia-cdn.akamaized.net; style-src 'self' 'unsafe-inline'; " +
    "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

async function send(req, res, status, type, body, extra = {}) {
  const headers = { ...SECURITY, 'Content-Type': type, 'Cache-Control': 'no-cache', ...extra };
  let buf = Buffer.from(body);
  if (buf.length > 1024 && !/png|woff2/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    buf = await gzip(buf);
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  }
  headers['Content-Length'] = buf.length;
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? undefined : buf);
}
const json = (req, res, status, data) =>
  send(req, res, status, 'application/json; charset=utf-8', JSON.stringify(data), { 'Cache-Control': 'no-store' });

async function serveStatic(req, res, pathname) {
  let file = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
  if (!file.startsWith(ROOT + path.sep)) return send(req, res, 403, 'text/plain', 'Interdit');
  try {
    const ext = path.extname(file);
    const extra = ext === '.woff2' ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {};
    return await send(req, res, 200, MIME[ext] || 'application/octet-stream', await readFile(file), extra);
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'EISDIR') throw err;
    return send(req, res, 404, 'text/plain; charset=utf-8', 'Introuvable');
  }
}

const HTML = 'text/html; charset=utf-8';
const redirect = (res, headers = {}) => { res.writeHead(303, { ...SECURITY, Location: '/', 'Cache-Control': 'no-store', ...headers }); res.end(); };

async function handleLogin(req, res, auth) {
  if (req.method !== 'POST') return redirect(res);
  const form = await readForm(req);
  const result = auth.login(form?.get('password') || '');
  if (result === 'ok') return redirect(res, { 'Set-Cookie': auth.cookie(req) });
  const [status, message] = result === 'locked' ? [429, 'Trop de tentatives. Réessayez dans 15 minutes.'] : [401, 'Mot de passe incorrect.'];
  return send(req, res, status, HTML, loginPage(message), { 'Cache-Control': 'no-store' });
}

export const createServer = (auth = null) => http.createServer(async (req, res) => {
  try {
    let url, pathname;
    try {
      url = new URL(req.url, 'http://localhost');
      pathname = decodeURIComponent(url.pathname);
      if (pathname.includes('\0')) throw new Error();
    } catch {
      return await send(req, res, 400, 'text/plain', 'URL invalide');
    }
    if (auth && pathname === '/login') return await handleLogin(req, res, auth);
    if (req.method !== 'GET' && req.method !== 'HEAD') return await send(req, res, 405, 'text/plain', 'GET uniquement');
    if (auth && !auth.isPublic(pathname) && !auth.allowed(req)) {
      if (pathname.startsWith('/api/')) return await json(req, res, 401, { error: 'Session expirée' });
      return await send(req, res, 401, HTML, loginPage(), { 'Cache-Control': 'no-store' });
    }
    if (!pathname.startsWith('/api/')) return await serveStatic(req, res, pathname);
    try {
      return await json(req, res, 200, await handleApi(pathname.slice(5), url.searchParams));
    } catch (err) {
      if (!err.status) throw err;
      return await json(req, res, err.status, { error: err.message });
    }
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(req, res, 500, { error: 'Erreur interne' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1'; // local par défaut ; HOST=0.0.0.0 pour ouvrir au réseau
  const password = process.env.APP_PASSWORD;
  if (process.env.RENDER && !password) { // hébergé sur internet : jamais sans mot de passe
    console.error('Variable APP_PASSWORD manquante : ajoutez-la dans les réglages Render (Environment).');
    process.exit(1);
  }
  createServer(createAuth(password)).listen(port, host, () => {
    console.log(`Parquet → http://localhost:${port}`);
    if (host === '0.0.0.0') {
      for (const i of Object.values(networkInterfaces()).flat()) {
        if (i.family === 'IPv4' && !i.internal) console.log(`Réseau local → http://${i.address}:${port}`);
      }
    }
  });
}
