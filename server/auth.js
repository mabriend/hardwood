// Optional password protection (APP_PASSWORD variable).
// The session is a signed cookie: nothing to store, and it survives host restarts.
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

const DAYS = 180;
const WINDOW = 15 * 60 * 1000;
const MAX_FAILURES = 20;
const PUBLIC = /^\/(style\.css|theme\.js|manifest\.webmanifest|fonts\/[\w-]+\.woff2|icons\/[\w-]+\.(svg|png))$/;

export function createAuth(password) {
  if (!password) return null;
  const key = scryptSync(password, 'hardwood-session', 32); // changing the password invalidates sessions
  const mac = (s) => createHmac('sha256', key).update(s).digest();
  const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);
  const expected = mac(password);
  let failures = [];

  return {
    isPublic: (pathname) => PUBLIC.test(pathname),
    allowed(req) {
      const m = /(?:^|;\s*)session=(\d+)\.([\w-]+)/.exec(req.headers.cookie || '');
      return !!m && Number(m[1]) > Date.now() && same(Buffer.from(m[2], 'base64url'), mac(m[1]));
    },
    /** Global limit: the IP address forwarded by a proxy can be spoofed. */
    login(attempt) {
      failures = failures.filter((t) => t > Date.now() - WINDOW);
      if (failures.length >= MAX_FAILURES) return 'locked';
      if (same(mac(attempt), expected)) return 'ok';
      failures.push(Date.now());
      return 'wrong';
    },
    cookie(req) {
      const exp = String(Date.now() + DAYS * 86400000);
      const secure = req.headers['x-forwarded-proto']?.startsWith('https') ? '; Secure' : '';
      return `session=${exp}.${mac(exp).toString('base64url')}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure}`;
    },
  };
}

export async function readForm(req, limit = 4096) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) return null;
    chunks.push(c);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString());
}

export const loginPage = (message = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Log in · Hardwood</title><meta name="theme-color" content="#14171c">
<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/icon-192.png"><script src="/theme.js"></script><link rel="stylesheet" href="/style.css"></head>
<body><main class="login"><form class="panel" method="post" action="/login">
<img src="/icons/icon.svg" alt="" width="56" height="56"><h1>Hardwood</h1>
<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="current-password" required autofocus${message ? ' aria-describedby="err"' : ''}>
${message ? `<p id="err" class="down" role="alert">${message}</p>` : ''}
<button class="btn">Log in</button></form></main></body></html>`;
