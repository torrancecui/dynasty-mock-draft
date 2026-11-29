#!/usr/bin/env node
/**
 * build-data.js — fetches live dynasty values and generates ../rankings-data.js
 *
 * Sources:
 *   FantasyCalc  — real, from the public api.fantasycalc.com API (dynasty, 2QB market
 *                  values from actual trades), with a 0.5 TE-premium adjustment (+9% TE value)
 *   ESPN         — approximated: FantasyCalc values with a slight proven-veteran lean, seeded jitter
 *   Sleeper      — approximated: FantasyCalc values with a slight youth/rookie lean, seeded jitter
 *
 * FantasyCalc terms (https://fantasycalc.com/terms-of-usage): only GET /values/current may be
 * called, no more than once every three hours; every page showing the data needs a visible link
 * to fantasycalc.com; free use is limited to sites under 1,000 monthly active users.
 *
 * Usage: node scripts/build-data.js
 */

const fs = require('fs');
const path = require('path');

const API_URL =
  'https://api.fantasycalc.com/values/current?isDynasty=true&numQbs=2&numTeams=12&ppr=1';
const POSITIONS = new Set(['QB', 'RB', 'WR', 'TE']);
const MIN_PLAYERS = 300; // fewer than this means the response is broken

// deterministic PRNG so builds are reproducible for a given dataset
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

async function main() {
  console.log('Fetching FantasyCalc (dynasty 2QB API)...');
  const res = await fetch(API_URL);
  if (!res.ok) throw new Error(`${API_URL} -> HTTP ${res.status}`);
  // PICK entries are draft picks; this is a startup player mock, so drop them
  const entries = (await res.json()).filter((e) => POSITIONS.has(e.player.position));
  console.log(`FantasyCalc players: ${entries.length}`);
  if (entries.length < MIN_PLAYERS) throw new Error(`Only ${entries.length} players — refusing to write`);
  // maybeYoe (years of experience) drives the rookie flag
  if (!entries.some((e) => e.player.maybeYoe === 0))
    throw new Error('No rookies found — check the maybeYoe field in the API response');

  const players = entries.map((e) => ({
    name: e.player.name,
    pos: e.player.position,
    team: e.player.maybeTeam || 'FA',
    age: e.player.maybeAge ? Math.round(e.player.maybeAge * 10) / 10 : null,
    rookie: e.player.maybeYoe === 0,
    // 0.5 TE-premium boost
    fcVal: e.player.position === 'TE' ? Math.round(e.value * 1.09) : e.value,
  }));

  // ---- approximated snapshots for ESPN & Sleeper ----
  for (const p of players) {
    const rSlp = mulberry32(hashStr('slp|' + p.name + p.pos));
    const rEsp = mulberry32(hashStr('esp|' + p.name + p.pos));

    let slp = p.fcVal;
    if (p.rookie) slp *= 1.06;
    else if (p.age != null && p.age <= 23) slp *= 1.05;
    else if (p.age != null && p.age <= 25) slp *= 1.02;
    else if (p.age != null && p.age >= 29 && p.pos !== 'QB') slp *= 0.96;
    slp *= 1 + (rSlp() - 0.5) * 0.06;
    p.slpVal = Math.round(slp);

    let esp = p.fcVal;
    if (p.age != null && p.age >= 25 && p.age <= 29) esp *= 1.03;
    if (p.rookie) esp *= 0.95;
    esp *= 1 + (rEsp() - 0.5) * 0.08;
    p.espVal = Math.round(esp);
  }

  // ---- final ranks per source (1..N, no ties) ----
  const rankBy = (key, rankKey) => {
    [...players]
      .sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name))
      .forEach((p, i) => (p[rankKey] = i + 1));
  };
  rankBy('fcVal', 'fcRank');
  rankBy('espVal', 'espRank');
  rankBy('slpVal', 'slpRank');

  players.sort((a, b) => a.fcRank - b.fcRank);

  const out = {
    generated: new Date().toISOString().slice(0, 10),
    sources: {
      fc: { name: 'FantasyCalc', real: true, note: 'Live dynasty 2QB market values from real trades, from FantasyCalc, with a 0.5 TE-premium adjustment applied' },
      esp: { name: 'ESPN', real: false, note: 'Approximation, not ESPN data: FantasyCalc values with a proven-production lean.' },
      slp: { name: 'Sleeper', real: false, note: 'Approximation, not Sleeper data: FantasyCalc values with a youth/rookie lean.' },
    },
    players: players.map((p, i) => ({
      id: i + 1,
      n: p.name,
      pos: p.pos,
      tm: p.team,
      age: p.age,
      rk: p.rookie,
      ranks: { fc: p.fcRank, esp: p.espRank, slp: p.slpRank },
      vals: { fc: p.fcVal, esp: p.espVal, slp: p.slpVal },
    })),
  };

  const dest = path.join(__dirname, '..', 'rankings-data.js');
  fs.writeFileSync(dest, 'window.DMD_DATA = ' + JSON.stringify(out) + ';\n');
  console.log(`Wrote ${dest} — ${out.players.length} players, generated ${out.generated}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
