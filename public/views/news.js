import { html, api, logo, seg, dateTime, empty } from '../lib.js';
import { injuryRow } from './teams.js';

export default async function news(_, params) {
  const inj = params.get('view') === 'injuries';
  const data = await api(inj ? 'injuries' : 'news');
  const safe = (u) => (/^https:\/\//.test(u || '') ? u : null);
  return {
    title: inj ? 'Injuries' : 'News',
    body: html`<div class="head"><h1>${inj ? 'Injury report' : 'News'}</h1><div class="controls">${seg('Section', [['#/news', 'Articles', !inj], ['#/news?view=injuries', 'Injuries', inj]])}</div></div>
      ${!data.length && empty(inj ? 'No injuries reported.' : 'No articles right now.')}
      ${inj ? html`<div class="divs">${data.filter((t) => t.list.length).map((t) => html`<section class="panel"><h2><a class="tm" href="#/team/${t.team.id}">${logo(t.team.abbr, 26)}${t.team.name}</a></h2><ul class="plain inj">${t.list.map(injuryRow)}</ul></section>`)}</div>`
        : html`<div class="news">${data.filter((a) => safe(a.url)).map((a) => html`<a class="article" href="${a.url}" target="_blank" rel="noopener noreferrer">${safe(a.image) && html`<img loading="lazy" src="${a.image}" alt="">`}<span><b>${a.title}</b><span>${a.text}</span></span><small>${dateTime(a.date)}</small></a>`)}</div>`}`,
  };
}
