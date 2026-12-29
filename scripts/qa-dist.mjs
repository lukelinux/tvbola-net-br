#!/usr/bin/env node
/**
 * Auditoria pré-produção do build (dist/). Sem dependências: análise por regex do HTML gerado.
 * Verifica as 169 rotas, metadados, headings vs brief, canonicals, robots, JSON-LD, links internos
 * planejados (1.600), links quebrados, duplicidades, sitemap, robots.txt, _headers e _redirects.
 * Saída: reports/qa-dist.json + resumo no console. Código de saída 1 se houver problema Crítico/Alto.
 */
import { readFileSync, existsSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
// Rotas da planilha + ajustes aprovados pelo responsável (src/data/route-overrides.json)
const overrides = JSON.parse(readFileSync(join(root, 'src/data/route-overrides.json'), 'utf8'));
const routes = JSON.parse(readFileSync(join(root, 'src/data/generated/routes.json'), 'utf8')).map((r) => {
  const o = overrides.routes[r.path];
  if (!o) return r;
  const { approvedAt, ...fields } = o;
  return { ...r, ...fields };
});
const links = JSON.parse(readFileSync(join(root, 'src/data/generated/internal-links.json'), 'utf8'));
const mode = process.env.PUBLIC_SITE_MODE === 'preview' ? 'preview' : 'production';

if (!existsSync(dist)) { console.error('dist/ não encontrado: rode npm run build'); process.exit(1); }

const issues = [];
const add = (severity, path, msg) => issues.push({ severity, path, msg });
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x27;/g, "'");
const strip = (s) => decode(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const fileFor = (p) => join(dist, p, 'index.html');

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const htmlFiles = walk(dist).filter((f) => f.endsWith('.html'));
const pages = new Map();
const titles = new Map();
const descs = new Map();
let wordsTotal = 0;

for (const r of routes) {
  const f = fileFor(r.path);
  if (!existsSync(f)) { add('Critical', r.path, 'rota aprovada não gerada'); continue; }
  const html = readFileSync(f, 'utf8');
  pages.set(r.path, html);

  if (!/<html lang="pt-BR"/.test(html)) add('High', r.path, 'lang pt-BR ausente');
  const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
  if (title !== r.title) add('High', r.path, `title difere do aprovado: "${title}"`);
  const desc = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
  if (desc !== r.description) add('High', r.path, 'meta description difere da aprovada');
  titles.set(title, [...(titles.get(title) ?? []), r.path]);
  descs.set(desc, [...(descs.get(desc) ?? []), r.path]);

  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  if (canonical !== r.canonical) add('Critical', r.path, `canonical incorreto: ${canonical}`);

  const robots = html.match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? '';
  if (mode === 'preview' && robots !== 'noindex, nofollow') add('Critical', r.path, `prévia deveria ser noindex,nofollow: ${robots}`);
  if (r.indexPolicy === 'never' && !robots.startsWith('noindex')) add('Critical', r.path, 'rota de busca indexável');
  if (r.indexPolicy === 'legal-gate' && mode === 'production' && robots.startsWith('index')) add('Medium', r.path, 'apostas indexável: confirmar parecer jurídico registrado');

  for (const m of ['og:title', 'og:description', 'og:url', 'og:image', 'og:locale']) {
    if (!html.includes(`property="${m}"`)) add('Medium', r.path, `${m} ausente`);
  }
  for (const m of ['twitter:card', 'twitter:title', 'twitter:description']) {
    if (!html.includes(`name="${m}"`)) add('Medium', r.path, `${m} ausente`);
  }

  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => strip(m[1]));
  if (h1s.length !== 1) add('High', r.path, `esperado 1 H1, encontrados ${h1s.length}`);
  else if (h1s[0] !== r.h1) add('High', r.path, `H1 difere do aprovado: "${h1s[0]}"`);

  const h2s = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => strip(m[1]));
  const h3s = [...html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => strip(m[1]));
  for (const o of r.outline) {
    if (!h2s.includes(o.heading)) add('High', r.path, `H2 do brief ausente: "${o.heading}"`);
    for (const s of o.subsections) if (!h3s.includes(s)) add('High', r.path, `H3 do brief ausente: "${s}"`);
  }

  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (!ldBlocks.length) add('Medium', r.path, 'JSON-LD ausente');
  for (const b of ldBlocks) {
    try {
      const j = JSON.parse(b[1]);
      const types = (j['@graph'] ?? [j]).map((n) => n['@type']);
      if (types.includes('FAQPage')) add('Low', r.path, 'FAQPage não previsto no brief');
      if (r.path !== '/' && !JSON.stringify(j).includes('BreadcrumbList')) add('Medium', r.path, 'BreadcrumbList ausente');
    } catch { add('High', r.path, 'JSON-LD inválido'); }
  }

  // Termos proibidos no HTML renderizado
  const text = strip(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, ''));
  wordsTotal += text.split(/\s+/).length;
  if (/\b(assista ao vivo grátis|ao vivo agora|cadastre-se|deposite|aposte agora)\b/i.test(text)) add('Critical', r.path, 'CTA proibido no texto');
  if (/<iframe|<video/i.test(html)) add('Critical', r.path, 'player/iframe incorporado');
}

// Páginas extras não aprovadas
const allowedExtra = new Set(['404.html']);
for (const f of htmlFiles) {
  const rel = f.slice(dist.length + 1).replace(/\\/g, '/');
  if (allowedExtra.has(rel) || /^jogos\/[a-z0-9-]+\/index\.html$/.test(rel)) continue; // páginas de partida (geradas da agenda, noindex)
  const p = '/' + rel.replace(/index\.html$/, '');
  if (!routes.some((r) => r.path === p)) add('High', p, 'página HTML gerada fora da arquitetura aprovada');
}

// Duplicidades
for (const [t, ps] of titles) if (ps.length > 1) add('High', ps.join(', '), `title duplicado: ${t}`);
for (const [d, ps] of descs) if (ps.length > 1) add('High', ps.join(', '), 'meta description duplicada');

// Links internos: planejados presentes e nenhum quebrado
const hrefsOf = (html) => [...html.matchAll(/<a\s[^>]*href="([^"]+)"/g)].map((m) => decode(m[1]));
let present = 0;
const missingEdges = [];
for (const l of links) {
  const html = pages.get(l.from);
  if (!html) continue;
  if (hrefsOf(html).includes(l.to)) present++;
  else missingEdges.push(`${l.from} → ${l.to}`);
}
if (missingEdges.length) add('High', '(links)', `${missingEdges.length} links planejados ausentes: ${missingEdges.slice(0, 10).join('; ')}`);

const broken = new Set();
const assetOk = (u) => existsSync(join(dist, u.split(/[?#]/)[0]));
for (const [p, html] of pages) {
  for (const h of hrefsOf(html)) {
    if (!h.startsWith('/')) continue;
    const clean = h.split(/[?#]/)[0];
    if (clean === '/' || existsSync(fileFor(clean)) || assetOk(clean)) continue;
    broken.add(`${p} → ${h}`);
  }
  if ([...html.matchAll(/href="(\/[^"#?]*[^/"#?])"/g)].some((m) => !/\.[a-z0-9]+$/i.test(m[1]))) add('Medium', p, 'link interno sem barra final (trailing slash)');
}
if (broken.size) add('Critical', '(links)', `${broken.size} links internos quebrados: ${[...broken].slice(0, 10).join('; ')}`);

// Inbound: páginas órfãs no HTML real
const inbound = new Map(routes.map((r) => [r.path, 0]));
for (const [p, html] of pages) for (const h of new Set(hrefsOf(html))) if (inbound.has(h) && h !== p) inbound.set(h, inbound.get(h) + 1);
const orphans = [...inbound].filter(([p, n]) => n === 0 && p !== '/').map(([p]) => p);
if (orphans.length) add('High', '(links)', `páginas órfãs: ${orphans.join(', ')}`);

// Sitemap e robots
const sitemap = existsSync(join(dist, 'sitemap.xml')) ? readFileSync(join(dist, 'sitemap.xml'), 'utf8') : null;
const robotsTxt = existsSync(join(dist, 'robots.txt')) ? readFileSync(join(dist, 'robots.txt'), 'utf8') : null;
const smUrls = sitemap ? [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]) : [];
if (!sitemap) add('High', '/sitemap.xml', 'sitemap ausente');
if (smUrls.some((u) => u.includes('/busca/'))) add('Critical', '/sitemap.xml', 'busca no sitemap');
if (mode === 'preview' && smUrls.length) add('High', '/sitemap.xml', 'prévia não deveria listar URLs');
for (const u of smUrls) {
  const p = new URL(u).pathname;
  const f = join(dist, p, 'index.html');
  const html = pages.get(p) ?? (existsSync(f) ? readFileSync(f, 'utf8') : null);
  if (!html || !/name="robots" content="index/.test(html)) add('Critical', p, 'URL no sitemap sem index');
}
if (!robotsTxt) add('High', '/robots.txt', 'robots.txt ausente');
else if (mode === 'preview' && !/Disallow: \/\s*$/m.test(robotsTxt)) add('High', '/robots.txt', 'prévia deveria bloquear rastreamento');
if (!existsSync(join(dist, '404.html'))) add('High', '/404.html', '404 personalizada ausente');
if (!existsSync(join(dist, '_headers'))) add('High', '/_headers', '_headers ausente');
if (!existsSync(join(dist, '_redirects'))) add('Medium', '/_redirects', '_redirects ausente');
else {
  const rd = readFileSync(join(dist, '_redirects'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  const sources = new Set(rd.map((l) => l.trim().split(/\s+/)[0]));
  for (const l of rd) {
    const [from, to, code] = l.trim().split(/\s+/);
    if (sources.has(to)) add('High', from, `cadeia de redirect: ${from} → ${to}`);
    if (to === '/') add('Medium', from, 'redirect para a home (evitar)');
    if (!existsSync(fileFor(to))) add('Critical', from, `redirect para destino inexistente: ${to}`);
    if (code !== '301') add('Low', from, `código ${code}`);
  }
}

// Peso
const sizes = routes.map((r) => ({ p: r.path, kb: existsSync(fileFor(r.path)) ? statSync(fileFor(r.path)).size / 1024 : 0 }));
const heavy = sizes.filter((s) => s.kb > 150);
if (heavy.length) add('Low', heavy.map((h) => h.p).join(', '), 'HTML > 150 KB');
const jsFiles = walk(dist).filter((f) => f.endsWith('.js'));
const jsKb = jsFiles.reduce((n, f) => n + statSync(f).size, 0) / 1024;

const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
issues.sort((a, b) => order[a.severity] - order[b.severity]);
const summary = {
  mode,
  routesPlanned: routes.length,
  routesGenerated: pages.size,
  htmlFiles: htmlFiles.length,
  internalLinksPlanned: links.length,
  internalLinksPresent: present,
  brokenInternalLinks: broken.size,
  orphans: orphans.length,
  sitemapUrls: smUrls.length,
  avgHtmlKb: +(sizes.reduce((n, s) => n + s.kb, 0) / sizes.length).toFixed(1),
  maxHtmlKb: +Math.max(...sizes.map((s) => s.kb)).toFixed(1),
  totalJsKb: +jsKb.toFixed(1),
  jsFiles: jsFiles.length,
  avgRenderedWords: Math.round(wordsTotal / Math.max(pages.size, 1)),
  issues: Object.fromEntries(Object.keys(order).map((k) => [k, issues.filter((i) => i.severity === k).length])),
};
mkdirSync(join(root, 'reports'), { recursive: true });
writeFileSync(join(root, 'reports', 'qa-dist.json'), JSON.stringify({ summary, issues }, null, 1));
console.log(JSON.stringify(summary, null, 1));
for (const i of issues.slice(0, 60)) console.log(`[${i.severity}] ${i.path}: ${i.msg}`);
if (issues.length > 60) console.log(`… +${issues.length - 60} (ver reports/qa-dist.json)`);
process.exit(issues.some((i) => i.severity === 'Critical' || i.severity === 'High') ? 1 : 0);
