import { html, api, logo, face, playerLink, n1, ord, empty } from '../lib.js';

const STATS = [['avgPoints', 'PTS'], ['avgRebounds', 'REB'], ['avgAssists', 'AST'], ['fieldGoalPct', 'FG%']];
const chance = (p) => (p < 0.01 ? '<1%' : `${Math.round(p * 100)}%`);

export default async function mvp() {
  const [{ seasonLabel, rows }, st] = await Promise.all([api('mvp'), api('standings').catch(() => ({ rows: [] }))]);
  const record = (id) => {
    const r = st.rows.find((x) => x.team.id === id);
    return r ? `${r.w}–${r.l}${r.seed ? `, ${ord(r.seed)} in the ${r.conf}` : ''}` : '';
  };
  return {
    title: 'MVP ladder',
    body: html`<div class="head"><h1>MVP ladder</h1>${seasonLabel && html`<span class="muted">${seasonLabel} season</span>`}</div>
      ${rows.length ? html`<ol class="ladder">${rows.map((r) => html`<li class="panel ${r.rank === 1 ? 'first' : ''}">
        <span class="ld-rank">${r.rank}</span>${face(r.player, r.rank === 1 ? 88 : 56)}
        <div class="ld-name"><b>${playerLink(r.player)}</b><small>${r.team && html`${logo(r.team.abbr, 20)} ${[r.team.abbr, record(r.team.id)].filter(Boolean).join(' · ')}`}</small></div>
        <dl class="ld-stats">${STATS.map(([k, l]) => html`<div><dt>${l}</dt><dd>${n1(r.stats?.[k])}</dd></div>`)}</dl>
        <div class="ld-odds"><span>Chance to win</span><b>${chance(r.chance)}</b><i><i style="width:${Math.max(1, r.chance * 100).toFixed(1)}%"></i></i></div></li>`)}</ol>
        <p class="hint">Not the official NBA ladder. Players are ranked by their chance of winning the regular season MVP award, estimated from betting odds published by ESPN (DraftKings). Stats are per game.</p>`
        : empty('The MVP race is not available right now. It usually opens with the regular season.')}`,
  };
}
