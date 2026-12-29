#!/usr/bin/env node
/**
 * Sincroniza a agenda de partidas a partir do Papo de Bola (www.papodebola.com.br, site do mesmo dono).
 * Lê somente páginas públicas permitidas pelo robots.txt (nunca /api/):
 *   1. /jogos-de-hoje/futebol
 *   2. /futebol/times/<time>/proximos-jogos (times listados no sitemap)
 *   3. a página de cada partida (dados estruturados SportsEvent + bloco "Quando é e onde assistir")
 * Grava src/data/fixtures.json. Os canais do Papo de Bola são "emissoras com direitos da competição",
 * por isso entram com confirmed: false (a transmissão de cada jogo é definida na semana da rodada).
 *
 * Uso: node scripts/sync-papodebola.mjs [--dias 45]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://www.papodebola.com.br';
const UA = 'Mozilla/5.0 (compatible; TVBolaSync/1.0)';
const dias = Number(process.argv[process.argv.indexOf('--dias') + 1]) || 45;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

async function get(path) {
  for (let k = 0; k < 4; k++) {
    await sleep(700 * (k + 1));
    try {
      const r = await fetch(BASE + path, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(25000) });
      if (r.status === 404) return null;
      if (r.ok) return await r.text();
    } catch { /* tenta de novo */ }
  }
  return null;
}

// ---------- dicionários TVBola ----------
const routes = JSON.parse(readFileSync(join(root, 'src/data/generated/routes.json'), 'utf8'));
const slugOf = (p) => p.split('/').filter(Boolean).pop();
const teamIndex = new Map();
const addTeam = (name, slug) => name && !teamIndex.has(norm(name)) && teamIndex.set(norm(name), slug);
for (const r of routes.filter((x) => x.template === 'team')) {
  const slug = slugOf(r.path);
  addTeam(r.breadcrumbs.at(-1), slug);
  addTeam(slug.replace(/-/g, ' '), slug);
  try {
    const c = JSON.parse(readFileSync(join(root, 'src/content/pages', r.path.replace(/\/$/, '') + '.json'), 'utf8'));
    for (const f of c.facts) if (/nome/i.test(f.label)) addTeam(f.value, slug);
  } catch { /* sem ficha */ }
}
// Nomes usados pelo Papo de Bola que diferem dos nomes do TVBola.
const TEAM_ALIASES = {
  'atletico mineiro': 'atletico-mg', 'athletico': 'athletico-pr', 'athletico paranaense': 'athletico-pr', 'red bull bragantino': 'bragantino',
  'america mineiro': 'america-mg', 'atletico goianiense': 'atletico-go', 'botafogo sp': 'bota-sp', 'sport recife': 'sport', 'sport': 'sport',
  'vasco da gama': 'vasco', 'tottenham hotspur': 'tottenham', 'newcastle united': 'newcastle', 'inter de milao': 'inter-milao', 'inter milan': 'inter-milao',
  'internazionale': 'inter-milao', 'bayern de munique': 'bayern', 'bayern munique': 'bayern', 'paris saint germain': 'psg', 'psg': 'psg', 'atletico de madrid': 'atletico-madrid',
  'olympique de marseille': 'marseille', 'olympique lyonnais': 'lyon', 'sporting': 'sporting', 'sporting cp': 'sporting', 'psv': 'psv', 'nacional': 'nacional-uru',
  'borussia dortmund': 'borussia-dortmund', 'dortmund': 'borussia-dortmund', 'bayer leverkusen': 'bayer-leverkusen', 'al nassr': 'al-nassr', 'al hilal': 'al-hilal',
};
for (const [k, v] of Object.entries(TEAM_ALIASES)) teamIndex.set(k, v);
const strip = (n) => norm(n).split(' ').filter((w) => !['fc', 'cf', 'afc', 'sc', 'ac', 'club', 'clube'].includes(w)).join(' ');
const teamRef = (name) => teamIndex.get(norm(name)) ?? teamIndex.get(strip(name)) ?? name;

const compSlugs = new Set(routes.filter((x) => x.template === 'competition').map((r) => slugOf(r.path)));
const COMP_ALIASES = { sudamericana: 'sul-americana', 'serie-a-italiana': 'serie-a-italiana', 'serie-a': 'serie-a-italiana', 'serie-a-italia': 'serie-a-italiana', bundesliga: 'bundesliga', 'ligue-1': 'ligue-1', 'liga-portugal': 'liga-portugal', 'europa-league': 'europa-league', eliminatorias: 'eliminatorias', 'mundial-de-clubes': 'mundial-de-clubes' };
const compRef = (seg) => (compSlugs.has(seg) ? seg : compSlugs.has(COMP_ALIASES[seg]) ? COMP_ALIASES[seg] : null);

const channelIndex = new Map(routes.filter((x) => x.template === 'channel').map((r) => [norm(r.breadcrumbs.at(-1)), slugOf(r.path)]));
for (const [k, v] of Object.entries({ globo: 'globo', 'tv globo': 'globo', max: 'hbo-max', 'amazon prime video': 'prime-video', 'prime video': 'prime-video', 'disney': 'disney-plus', 'disney plus': 'disney-plus', 'paramount': 'paramount-plus', 'paramount plus': 'paramount-plus', tnt: 'tnt-sports', 'caze tv': 'cazetv', cazetv: 'cazetv', 'sportv': 'sportv', 'youtube': 'youtube-oficial', 'redetv': 'redetv' })) channelIndex.set(k, v);

// ---------- coleta de URLs ----------
const MATCH_RE = /\/futebol\/((?:[a-z0-9-]+\/)*?)jogo\/(\d{2})-(\d{2})-(\d{4})\/[a-z0-9-]+/g;
const urls = new Set();
const collect = (html) => { for (const m of html?.matchAll(MATCH_RE) ?? []) urls.add(m[0]); };
collect(await get('/jogos-de-hoje/futebol'));
const sitemap = (await get('/sitemap.xml')) ?? '';
const teamPaths = [...new Set([...sitemap.matchAll(/<loc>https:\/\/www\.papodebola\.com\.br(\/futebol\/times\/[a-z0-9-]+)<\/loc>/g)].map((m) => m[1]))];
for (const p of teamPaths) collect(await get(p + '/proximos-jogos'));

const now = new Date();
const today = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now) + 'T00:00:00-03:00');
const limit = new Date(today.getTime() + dias * 864e5);
const candidates = [...urls].filter((u) => {
  const [, , d, m, y] = u.match(/\/futebol\/((?:[a-z0-9-]+\/)*?)jogo\/(\d{2})-(\d{2})-(\d{4})\//);
  const dt = new Date(`${y}-${m}-${d}T12:00:00-03:00`);
  return dt >= new Date(today.getTime() - 864e5) && dt <= limit;
});

// ---------- leitura de cada partida ----------
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '|')
  .replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s*\|[\s|]*/g, ' | ');
const STATUS = { EventScheduled: 'confirmed', EventPostponed: 'postponed', EventCancelled: 'cancelled', EventRescheduled: 'confirmed' };
const fixtures = [];
const crests = JSON.parse(readFileSync(join(root, 'src/data/crests.json'), 'utf8'));
const logoDir = join(root, 'public/images/escudos/pdb');
mkdirSync(logoDir, { recursive: true });
/** Escudo do Papo de Bola (/api/team-img/<id>, liberado no robots.txt) para times sem escudo no TVBola. */
async function teamLogo(ref, url) {
  if (crests[ref] || !url) return undefined;
  const id = url.match(/\/api\/team-img\/(\d+)/)?.[1];
  if (!id) return undefined;
  const file = join(logoDir, `${id}.webp`);
  if (!existsSync(file)) {
    await sleep(700);
    try {
      const r = await fetch(`${BASE}/api/team-img/${id}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) return undefined;
      await sharp(Buffer.from(await r.arrayBuffer())).resize(128, 128, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88 }).toFile(file);
    } catch { return undefined; }
  }
  return `/images/escudos/pdb/${id}.webp`;
}
const skipped = { competicao: 0, leitura: 0 };
const verifiedAt = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

for (const u of candidates) {
  const segs = u.split('/jogo/')[0].split('/').filter(Boolean).slice(1);
  const competition = segs.map(compRef).find(Boolean);
  if (!competition) { skipped.competicao++; skipped.segs = [...new Set([...(skipped.segs ?? []), segs.join('/')])]; continue; }
  const html = await get(u);
  const ld = [...(html ?? '').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } }).find((j) => j?.['@type'] === 'SportsEvent');
  if (!ld?.startDate || !ld.homeTeam?.name || !ld.awayTeam?.name) { skipped.leitura++; continue; }
  const t = text(html);
  const round = t.match(/(\d+)ª rodada/)?.[0];
  const block = t.split('Emissoras com direitos')[1]?.split(/Como chegam|Escalaç|Prováveis|Classificação/)[0] ?? '';
  const tvs = [...block.matchAll(/\| ([^|]{2,40}) \| (TV aberta|TV fechada|streaming|pay-per-view|TV por assinatura)/gi)].map((m) => ({ name: m[1].trim(), type: m[2].toLowerCase() === 'tv fechada' ? 'TV por assinatura' : m[2] }));
  // Como chegam: posição, pontos, jogos e campanha de cada time
  const form = [...t.matchAll(/\| ([^|]{2,60}) \| : \| (\d+) \| º lugar, \| (\d+) \| pontos em \| (\d+) \| jogos \( \| (\d+) \| V \| (\d+) \| E \| (\d+) \| D\)/g)]
    .map((m) => ({ team: m[1].trim(), position: +m[2], points: +m[3], played: +m[4], won: +m[5], drawn: +m[6], lost: +m[7] }));
  // Escalações (prováveis ou confirmadas): time | esquema | número | nome | posição ...
  const lineupStatus = /Escalações? confirmad/i.test(t) ? 'confirmada' : /Escalação provável|Escalações prováveis/i.test(t) ? 'provável' : null;
  const lineups = [];
  if (lineupStatus) {
    const seg = t.split(/Escalaç(?:ão|ões) (?:provável|prováveis|confirmadas?)/i)[1]?.split(/Lance a lance|Estatísticas/)[0] ?? '';
    const tok = seg.split(' | ').map((x) => x.trim()).filter(Boolean);
    for (let i = 0; i < tok.length; i++) {
      if (/^\d(-\d){1,4}$/.test(tok[i]) && i > 0) { lineups.push({ team: tok[i - 1], formation: tok[i], players: [] }); continue; }
      const cur = lineups.at(-1);
      if (cur && /^\d{1,3}$/.test(tok[i]) && /^(GOL|DEF|MEI|ATA)$/.test(tok[i + 2] ?? '')) { cur.players.push({ number: +tok[i], name: tok[i + 1], position: tok[i + 2] }); i += 2; }
    }
  }
  const names = tvs.map((x) => x.name);
  const source = { label: `Papo de Bola: ${ld.homeTeam.name} x ${ld.awayTeam.name}`, url: BASE + u };
  const kickoff = new Date(ld.startDate);
  const brt = new Date(kickoff.getTime() - 3 * 3600e3).toISOString().replace(/\.\d{3}Z$/, '-03:00');
  fixtures.push({
    id: `pdb-${u.split('/jogo/')[1].replace(/\//g, '-')}`,
    slug: [teamRef(ld.homeTeam.name), 'x', teamRef(ld.awayTeam.name), u.split('/jogo/')[1].split('/')[0]].map((p) => norm(p).replace(/ /g, '-')).join('-'),
    competition,
    season: String(kickoff.getUTCFullYear()),
    ...(round && { round }),
    home: teamRef(ld.homeTeam.name),
    away: teamRef(ld.awayTeam.name),
    homeLogo: await teamLogo(teamRef(ld.homeTeam.name), ld.homeTeam.logo),
    awayLogo: await teamLogo(teamRef(ld.awayTeam.name), ld.awayTeam.logo),
    kickoff: brt,
    timezone: 'America/Sao_Paulo',
    ...(ld.location?.name && { venue: [ld.location.name, ld.location.address?.addressLocality].filter(Boolean).join(', ') }),
    status: STATUS[String(ld.eventStatus ?? '').split('/').pop()] ?? 'pending',
    broadcasts: names.map((n) => ({
      channel: channelIndex.get(norm(n)) ?? null,
      name: n,
      type: tvs.find((x) => x.name === n)?.type,
      confirmed: false,
      scope: 'emissora com direitos da competição',
      source,
      verifiedAt,
    })),
    ...(form.length === 2 && { form }),
    ...(lineups.length === 2 && lineups.every((l) => l.players.length >= 11) && { lineups, lineupStatus }),
    source,
    verifiedAt,
  });
}

fixtures.sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
writeFileSync(join(root, 'src/data/fixtures.json'), JSON.stringify(fixtures, null, 2) + '\n');
const linked = fixtures.filter((f) => teamIndex.has(norm(f.home)) || /^[a-z0-9-]+$/.test(f.home)).length;
console.log(`URLs coletadas: ${urls.size} | no período (${dias} dias): ${candidates.length} | gravadas: ${fixtures.length} | sem página de competição no TVBola: ${skipped.competicao} | sem dados estruturados: ${skipped.leitura}`);
console.log(`Competições ignoradas: ${(skipped.segs ?? []).join(', ') || 'nenhuma'}`);
console.log(`Competições: ${[...new Set(fixtures.map((f) => f.competition))].join(', ')}`);
console.log(`Times sem página no TVBola (exibidos só com o nome): ${[...new Set(fixtures.flatMap((f) => [f.home, f.away]).filter((x) => /[A-Z ]/.test(x)))].join(', ')}`);
console.log(`Canais sem página no TVBola: ${[...new Set(fixtures.flatMap((f) => f.broadcasts.filter((b) => !b.channel).map((b) => b.name)))].join(', ') || 'nenhum'}`);
void linked;
