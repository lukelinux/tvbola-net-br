#!/usr/bin/env node
/** Testa todas as URLs externas presentes no build (dist/). Saída: reports/external-links.json. */
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') ? [p] : []; });
const usage = new Map();
for (const f of walk(dist)) {
  const page = '/' + f.slice(dist.length + 1).replace(/\\/g, '/').replace(/index\.html$/, '');
  for (const m of readFileSync(f, 'utf8').matchAll(/href="(https?:\/\/[^"]+)"/g)) {
    const u = m[1].replace(/&amp;/g, '&');
    if (u.startsWith('https://tvbola.net.br')) continue;
    usage.set(u, [...(usage.get(u) ?? []), page]);
  }
}
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
async function check(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(url, { method, redirect: 'follow', headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, signal: AbortSignal.timeout(20000) });
      if (method === 'HEAD' && (res.status >= 400)) continue;
      return { status: res.status, final: res.url };
    } catch (e) {
      if (method === 'GET') return { status: 0, error: String(e.cause?.code ?? e.name) };
    }
  }
}
const urls = [...usage.keys()];
const results = [];
for (let i = 0; i < urls.length; i += 8) {
  results.push(...(await Promise.all(urls.slice(i, i + 8).map(async (u) => ({ url: u, pages: usage.get(u).length, ...(await check(u)) })))));
}
mkdirSync(join(root, 'reports'), { recursive: true });
writeFileSync(join(root, 'reports', 'external-links.json'), JSON.stringify(results, null, 1));
const bad = results.filter((r) => !(r.status >= 200 && r.status < 400));
console.log(`URLs externas: ${results.length} | OK: ${results.length - bad.length} | problemas: ${bad.length}`);
for (const b of bad) console.log(`  ${b.status || b.error}  ${b.url}  (${b.pages} pág.)`);
const moved = results.filter((r) => r.final && new URL(r.final).hostname !== new URL(r.url).hostname);
for (const m of moved) console.log(`  redireciona para outro host: ${m.url} → ${m.final}`);
