#!/usr/bin/env node
/**
 * Valida os arquivos de conteúdo (src/content/pages/**.json) contra a arquitetura aprovada.
 * Uso: node scripts/validate-content.mjs [arquivo.json ...]   (sem argumentos valida todos)
 *
 * Verifica: rota existente, H2/H3 idênticos ao brief e na mesma ordem, FAQs idênticas,
 * links internos somente para destinos planejados da página, links externos somente
 * para URLs listadas em "sources", contagem de palavras e termos proibidos.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gen = join(root, 'src', 'data', 'generated');
const routes = JSON.parse(readFileSync(join(gen, 'routes.json'), 'utf8'));
const links = JSON.parse(readFileSync(join(gen, 'internal-links.json'), 'utf8'));
const byPath = new Map(routes.map((r) => [r.path, r]));
const allPaths = new Set(routes.map((r) => r.path));
const contentDir = join(root, 'src', 'content', 'pages');

export function pathToFile(path) {
  if (path === '/') return 'index.json';
  const parts = path.replace(/^\/|\/$/g, '').split('/');
  return routes.some((r) => r.path !== path && r.path.startsWith(path)) ? `${parts.join('/')}/index.json` : `${parts.join('/')}.json`;
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.json') ? [p] : [];
  });
}

const banned = [
  /\bao vivo agora\b/i, /assista (aqui|já|agora)/i, /\bassistir grátis\b/i, /\biptv\b(?![^.]*(ilegal|pirat|não autoriz))/i,
  /\bcadastre-se\b/i, /\bdeposite\b/i, /\bbônus de boas[- ]vindas\b/i, /\bcupom\b/i, /\baposte\b/i,
  /\bclique aqui\b/i, /lorem ipsum/i, /\[(?:TODO|PREENCHER)\]/i,
];

const words = (s) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
const mdLinks = (s) => [...s.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map((m) => ({ text: m[1], href: m[2] }));

function validate(file) {
  const errors = [];
  const warn = [];
  let doc;
  try { doc = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { return { errors: [`JSON inválido: ${e.message}`], warn }; }
  const route = byPath.get(doc.path);
  if (!route) return { errors: [`path desconhecido: ${doc.path}`], warn };
  const expectedFile = join(contentDir, pathToFile(doc.path));
  if (relative(expectedFile, file) !== '') errors.push(`arquivo deveria ser ${relative(root, expectedFile)}`);

  const outline = route.outline.filter((s) => !/perguntas frequentes/i.test(s.heading));
  const secs = doc.sections ?? [];
  if (secs.length !== outline.length) errors.push(`esperadas ${outline.length} seções H2, encontradas ${secs.length}`);
  outline.forEach((o, i) => {
    const s = secs[i];
    if (!s) return;
    if (s.heading !== o.heading) errors.push(`H2[${i}] "${s.heading}" ≠ "${o.heading}"`);
    const subs = s.subsections ?? [];
    if (subs.length !== o.subsections.length) errors.push(`H2[${i}] esperadas ${o.subsections.length} H3, encontradas ${subs.length}`);
    o.subsections.forEach((h3, j) => { if (subs[j] && subs[j].heading !== h3) errors.push(`H3[${i}.${j}] "${subs[j].heading}" ≠ "${h3}"`); });
    if (!s.body?.trim() && !subs.some((x) => x.body?.trim())) errors.push(`H2[${i}] sem texto`);
  });
  const faqs = doc.faqs ?? [];
  if (faqs.length !== route.faqs.length) errors.push(`esperadas ${route.faqs.length} FAQs, encontradas ${faqs.length}`);
  route.faqs.forEach((q, i) => {
    if (faqs[i] && faqs[i].q !== q) errors.push(`FAQ[${i}] "${faqs[i].q}" ≠ "${q}"`);
    if (faqs[i] && !faqs[i].a?.trim()) errors.push(`FAQ[${i}] sem resposta`);
  });
  if (!doc.lead?.trim()) errors.push('lead (resposta direta) ausente');

  const allowed = new Set(links.filter((l) => l.from === doc.path).map((l) => l.to));
  const sourceUrls = new Set((doc.sources ?? []).map((s) => s.url));
  const texts = [doc.lead ?? '', ...secs.flatMap((s) => [s.body ?? '', ...(s.subsections ?? []).map((x) => x.body ?? '')]), ...faqs.map((f) => f.a ?? '')];
  for (const t of texts) {
    for (const l of mdLinks(t)) {
      if (l.href.startsWith('/')) {
        if (!allPaths.has(l.href)) errors.push(`link interno inexistente: ${l.href}`);
        else if (!allowed.has(l.href)) errors.push(`link interno não planejado para esta página: ${l.href}`);
      } else if (/^https?:/.test(l.href)) {
        if (!sourceUrls.has(l.href)) errors.push(`link externo fora de "sources": ${l.href}`);
      } else errors.push(`href inválido: ${l.href}`);
    }
    for (const b of banned) if (b.test(t)) errors.push(`termo proibido (${b}) em: "${t.match(b)[0]}"`);
    if (/<\/?[a-z][^>]*>/i.test(t)) errors.push('HTML bruto não permitido; use Markdown');
  }
  for (const s of doc.sources ?? []) {
    if (!/^https:\/\/[^\s]+$/.test(s.url ?? '')) errors.push(`source com URL inválida: ${s.url}`);
    if (!s.label || !s.supports) errors.push(`source incompleta: ${s.url}`);
  }
  const total = texts.reduce((n, t) => n + words(t), 0);
  return { errors, warn, total };
}

const files = process.argv.slice(2).length ? process.argv.slice(2).map((f) => join(process.cwd(), f)) : walk(contentDir);
let failed = 0;
for (const f of files) {
  const { errors, total } = validate(f);
  const rel = relative(root, f);
  if (errors.length) { failed++; console.log(`✗ ${rel}\n  - ${errors.join('\n  - ')}`); }
  else console.log(`✓ ${rel} (${total} palavras)`);
}
if (!process.argv.slice(2).length) {
  const present = new Set(files.map((f) => relative(contentDir, f).replace(/\\/g, '/')));
  const missing = routes.filter((r) => !present.has(pathToFile(r.path))).map((r) => r.path);
  console.log(`\nArquivos: ${files.length}/${routes.length}. Faltando: ${missing.length}${missing.length ? ' → ' + missing.slice(0, 20).join(', ') : ''}`);
}
process.exit(failed ? 1 : 0);
