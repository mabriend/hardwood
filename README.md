# Hardwood

Live NBA scores, standings and stats, for phone, tablet and desktop.

It is a static site: the browser asks ESPN for the data directly, so there is no server to run in production.

## Hosting on GitHub Pages

Repository **Settings → Pages**: source *Deploy from a branch*, branch `main`, folder `/docs`.
Every push to `main` then updates the site.

## Run it locally

Requires Node.js 18 or later; there are no dependencies to install.

```sh
npm start        # http://localhost:3000, reachable from this machine only
npm run lan      # also reachable from a phone on the same network (the address is printed)
npm test
```

Change the port with `PORT=8080 npm start`.

## Layout

- `docs/`: the site, in native JavaScript modules with no build step.
  - `views/`: one file per page.
  - `data/`: `espn.js` (sources and cache), `transform.js` (response trimming), `api.js` (routes used by the pages).
- `scripts/` and `.github/workflows/`: a scheduled job that lists the videos of the YouTube channel @TheGametimeHighlights
  in `highlights.json`, on the `highlights` branch, so that games can play their recap in the app.
- `server/`: static file server for local use only.

## Five of the night

`docs/data/five.js` rates every player of a day: production (Game Score) + impact (plus-minus and win) + clutch
(win probability added by late baskets) + opposition (record of the opponent). The weights are at the top of that file
and in `linesOf`; the page explains them to the reader, so change both together.

## Good to know

- Data comes from public ESPN APIs that are **undocumented and come with no guarantee**: their format may change.
  All access is isolated in `docs/data/`.
- Dates are shown day first with a 24-hour clock (`en-GB` in `docs/lib.js`).
- Unofficial app, not affiliated with the NBA or ESPN.
