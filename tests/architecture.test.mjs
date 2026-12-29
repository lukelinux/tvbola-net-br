import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const routes = JSON.parse(readFileSync(new URL('../src/data/generated/routes.json', import.meta.url), 'utf8'));
const links = JSON.parse(readFileSync(new URL('../src/data/generated/internal-links.json', import.meta.url), 'utf8'));
const approvals = JSON.parse(readFileSync(new URL('../src/data/approvals.json', import.meta.url), 'utf8'));
const fixtures = JSON.parse(readFileSync(new URL('../src/data/fixtures.json', import.meta.url), 'utf8'));

test('arquitetura aprovada: 169 rotas na distribuição planejada', () => {
  assert.equal(routes.length, 169);
  const by = (c) => routes.filter((r) => r.cluster === c).length;
  assert.equal(by('Times'), 85);
  assert.equal(by('Campeonatos'), 34);
  assert.equal(by('Canais'), 29);
  assert.equal(by('Apostas (informativo)'), 12);
  assert.equal(by('Institucional'), 5);
  assert.equal(by('Principal') + by('Agenda') + by('Transmissões') + by('Utilitário'), 4);
});

test('política de indexação: 156 elegíveis, 12 com portão jurídico, 1 noindex permanente', () => {
  assert.equal(routes.filter((r) => r.indexPolicy === 'after-qa').length, 156);
  assert.equal(routes.filter((r) => r.indexPolicy === 'legal-gate').length, 12);
  assert.deepEqual(routes.filter((r) => r.indexPolicy === 'never').map((r) => r.path), ['/busca/']);
});

test('slugs únicos, minúsculos, com barra final e canonical no host de produção', () => {
  const paths = new Set(routes.map((r) => r.path));
  assert.equal(paths.size, routes.length);
  for (const r of routes) {
    assert.match(r.path, /^\/([a-z0-9-]+\/)*$/);
    assert.equal(r.canonical, `https://tvbola.net.br${r.path}`);
  }
});

test('titles e descriptions únicos', () => {
  assert.equal(new Set(routes.map((r) => r.title)).size, routes.length);
  assert.equal(new Set(routes.map((r) => r.description)).size, routes.length);
});

test('1.600 links internos, todos entre rotas aprovadas e sem duplicatas', () => {
  assert.equal(links.length, 1600);
  const paths = new Set(routes.map((r) => r.path));
  for (const l of links) { assert.ok(paths.has(l.from)); assert.ok(paths.has(l.to)); }
  assert.equal(new Set(links.map((l) => `${l.from}>${l.to}`)).size, 1600);
});

test('nenhuma aprovação de apostas sem parecer jurídico', () => {
  for (const a of approvals.approved) {
    if (a.path.startsWith('/apostas/')) assert.equal(a.legalReview, true, a.path);
    assert.ok(a.approvedBy && a.approvedAt, `aprovação incompleta: ${a.path}`);
  }
});

test('partidas: toda entrada tem fonte https e timestamp de verificação', () => {
  for (const f of fixtures) {
    assert.match(f.source.url, /^https:\/\//);
    assert.ok(!Number.isNaN(Date.parse(f.verifiedAt)));
    assert.ok(['confirmed', 'postponed', 'cancelled', 'pending'].includes(f.status));
  }
});
