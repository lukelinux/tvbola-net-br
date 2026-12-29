#!/usr/bin/env node
/**
 * Importa o cluster SEO aprovado (exportado do Google Sheets como CSV, uma aba por arquivo)
 * e gera os dados publicáveis do site em src/data/generated/.
 *
 * A planilha e os briefs NÃO ficam no repositório. Informe a pasta com:
 *   TVBOLA_DOCS_DIR="C:/caminho/para/sheet" npm run import:sheet
 *
 * Só são gerados campos que aparecem no site (title, description, H1, estrutura de headings,
 * FAQs, links internos, referências). Pesquisa de palavras-chave, métricas, backlinks e
 * notas estratégicas não são copiadas.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const docsDir = process.env.TVBOLA_DOCS_DIR ?? 'C:/Users/PJ/Desktop/tvbola/sheet';
const outDir = join(root, 'src', 'data', 'generated');

if (!existsSync(docsDir)) {
  console.error(`Pasta de documentação não encontrada: ${docsDir}`);
  process.exit(1);
}

/** Parser CSV RFC 4180 (aspas, vírgulas e quebras de linha dentro de campos). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function readTab(name) {
  const rows = parseCsv(readFileSync(join(docsDir, `${name}.csv`), 'utf8').replace(/^\uFEFF/, ''));
  const [header, ...body] = rows;
  return body
    .filter((r) => r.some((c) => c.trim() !== ''))
    .map((r) => Object.fromEntries(header.map((h, i) => [h || `col${i}`, (r[i] ?? '').trim()])));
}

const split = (s) => s.split(';').map((x) => x.trim()).filter(Boolean);

function parseOutline(text) {
  const sections = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^H([23]):\s*(.+)$/);
    if (!m) continue;
    if (m[1] === '2') sections.push({ heading: m[2], subsections: [] });
    else if (sections.length) sections.at(-1).subsections.push(m[2]);
  }
  return sections;
}

const architecture = readTab('URL_Architecture');
const briefs = new Map(readTab('Content_Briefs').map((b) => [b.Path, b]));
const links = readTab('Internal_Links');
const externals = readTab('External_References');
const hubBlocks = readTab('Home_and_Hub_Blocks');

const templateMap = {
  home: 'home', agenda: 'agenda', hub: 'hub', team: 'team', competition: 'competition',
  channel: 'channel', editorial: 'betting', institutional: 'institutional', search: 'search',
};

const routes = architecture.map((a, order) => {
  const b = briefs.get(a.Path);
  if (!b) throw new Error(`Brief ausente para ${a.Path}`);
  const outline = parseOutline(b['H2 and H3 outline']);
  const faqH2 = outline.find((s) => /perguntas frequentes/i.test(s.heading));
  const indexing = a['Indexing guidance'];
  const indexPolicy = /permanente/i.test(indexing)
    ? 'never'
    : /jur[ií]dica/i.test(indexing) ? 'legal-gate' : 'after-qa';
  const cta = (b['CTA editorial copy'].match(/[“"]([^”"]+)[”"]/) ?? [])[1] ?? null;
  return {
    order,
    path: a.Path,
    canonical: a['Canonical URL'],
    cluster: a.Cluster,
    template: templateMap[a.Template] ?? a.Template,
    pageType: a['Page type'],
    silo: a['Silo / Entity group'],
    parent: a['Parent path'].startsWith('/') ? a['Parent path'] : null,
    depth: Number(a.Depth ?? a.col11 ?? 0) || 0,
    priority: a.Priority,
    title: a['SEO title'],
    description: a['Meta description'],
    h1: a.H1,
    breadcrumbs: a.Breadcrumbs.split('>').map((s) => s.trim()).filter(Boolean),
    navEntry: a['Navigation entry'],
    indexPolicy,
    schema: b['Structured data'],
    outline,
    faqs: faqH2 ? faqH2.subsections : [],
    cta: cta ? { label: cta, href: b['CTA destination or status'] } : null,
    entities: split(b['Entities and terms'].replace(/,/g, ';')),
  };
});

const paths = new Set(routes.map((r) => r.path));
for (const l of links) {
  if (!paths.has(l['Source path']) || !paths.has(l['Destination path'])) {
    throw new Error(`Link interno para rota inexistente: ${l['Source path']} -> ${l['Destination path']}`);
  }
}

const internalLinks = links.map((l) => ({
  from: l['Source path'],
  to: l['Destination path'],
  anchor: l.Anchor,
  placement: l.Placement,
  context: l.Context,
}));

const externalRefs = externals.map((e) => ({
  page: e['Source page'],
  entity: e.Entity,
  url: /^https?:\/\//.test(e['Destination URL']) ? e['Destination URL'].split(' | ')[0] : null,
  note: /^https?:\/\//.test(e['Destination URL']) ? null : e['Destination URL'],
  anchor: e.Anchor,
  supports: e['Supported claim or use'],
  checked: e['Publication date / check date'],
  verification: e.Verification,
}));

const blocks = hubBlocks.map((h) => ({
  page: h.Page,
  order: Number(h.col1) || 0,
  component: h.Component,
  question: h['User question'],
  content: h['Content and evidence'],
  href: h.Destination,
  anchor: h['Contextual anchor'],
}));

mkdirSync(outDir, { recursive: true });
const write = (name, data) => writeFileSync(join(outDir, name), JSON.stringify(data, null, 1) + '\n');
write('routes.json', routes);
write('internal-links.json', internalLinks);
// O repositório é público: notas de planejamento (benchmark de concorrente, snapshot histórico,
// instruções do brief) ficam fora; observações exibidas no site ganham redação pública.
const PUBLIC_NOTE = {
  'Evitar conteúdo de escala sem valor e abuso de domínio expirado': 'Políticas de spam e qualidade do Google',
  'Modelo de fonte por rodada; não usar como grade atual': 'Exemplo de publicação oficial de transmissões por rodada',
};
const publicRefs = externalRefs
  .filter((r) => r.url && !/wayback|gazeta esportiva/i.test(r.entity))
  .map((r) => ({ ...r, supports: PUBLIC_NOTE[r.supports] ?? r.supports }));
write('external-refs.json', publicRefs);
write('hub-blocks.json', blocks);

const byTemplate = routes.reduce((acc, r) => ((acc[r.template] = (acc[r.template] ?? 0) + 1), acc), {});
console.log(`Rotas: ${routes.length}`, byTemplate);
console.log(`Links internos: ${internalLinks.length} | Referências externas: ${publicRefs.length} | Blocos: ${blocks.length}`);
