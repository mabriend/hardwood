# Hardwood

Live NBA scores, standings and stats, for phone, tablet and desktop.

## Run it

Requires Node.js 18 or later; there are no dependencies to install.

```sh
npm start        # http://localhost:3000, reachable from this machine only
npm run lan      # also reachable from a phone on the same network (the address is printed)
npm run dev      # restarts whenever the server code changes
npm test
```

Change the port with `PORT=8080 npm start`.

## Password and hosting

When the `APP_PASSWORD` variable is set, the app asks for that password (sessions last 180 days per device). Without it,
access is open. Changing the password logs out every device.

On Render (Web Service, Free instance): build `npm install`, start `npm run lan`, optional variable `APP_PASSWORD`.
Without it, anyone who has the address can open the app. Never put the password in the repository.

## Layout

- `server/`: HTTP server. `espn.js` (sources and cache), `transform.js` (response trimming), `api.js` (routes), `auth.js` (password).
- `public/`: interface in native JavaScript modules, no build step. One page per file in `views/`.

## Good to know

- Data comes from public ESPN APIs that are **undocumented and come with no guarantee**: their format may change, and
  their terms of use should be checked before any public release. All access is isolated in `server/espn.js` and
  `server/transform.js`.
- Dates are shown day first with a 24-hour clock (`en-GB` in `public/lib.js`).
- Installing to the home screen and offline mode require HTTPS (or localhost).
