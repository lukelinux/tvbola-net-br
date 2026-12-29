#!/usr/bin/env node
/** Similaridade entre páginas do mesmo template (Jaccard de 5-gramas do texto editorial). */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const routes = JSON.parse(readFileSync('src/data/generated/routes.json', 'utf8'));
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const docs = new Map(walk('src/content/pages').map((f) => { const j = JSON.parse(readFileSync(f, 'utf8')); return [j.path, j]; }));
const text = (j) => [j.lead, ...j.sections.flatMap((s) => [s.body, ...(s.subsections ?? []).map((x) => x.body)]), ...j.faqs.map((f) => f.a)].join(' ');
const norm = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
function shingles(j, name) {
  const w = norm(text(j)).split(/[^a-z0-9]+/).filter(Boolean).map((t) => (name.includes(t) ? '§' : t));
  const s = new Set(); for (let i = 0; i + 5 <= w.length; i++) s.add(w.slice(i, i + 5).join(' ')); return s;
}
const out = {};
for (const t of ['team', 'competition', 'channel', 'betting']) {
  const rs = routes.filter((r) => r.template === t);
  const sh = rs.map((r) => shingles(docs.get(r.path), norm(r.breadcrumbs.at(-1)).split(/[^a-z0-9]+/)));
  let max = 0, pair = '', sum = 0, n = 0, over = 0;
  for (let i = 0; i < rs.length; i++) for (let k = i + 1; k < rs.length; k++) {
    const a = sh[i], b = sh[k]; let inter = 0; for (const x of a) if (b.has(x)) inter++;
    const j = inter / (a.size + b.size - inter); sum += j; n++; if (j > 0.3) over++;
    if (j > max) { max = j; pair = `${rs[i].path} ~ ${rs[k].path}`; }
  }
  out[t] = { pages: rs.length, avg: +(sum / n).toFixed(3), max: +max.toFixed(3), pair, pairsOver30pct: over };
}
console.log(JSON.stringify(out, null, 1));
