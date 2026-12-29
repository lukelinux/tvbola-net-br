import routesJson from '../data/generated/routes.json';
import linksJson from '../data/generated/internal-links.json';
import refsJson from '../data/generated/external-refs.json';
import blocksJson from '../data/generated/hub-blocks.json';
import approvalsJson from '../data/approvals.json';
import overridesJson from '../data/route-overrides.json';
import { SITE, SITE_MODE, INDEX_ELIGIBLE } from '../data/site';
import type { RouteDef, InternalLink, ExternalRef, HubBlock } from '../types';

/** Ajustes aprovados pelo responsável (src/data/route-overrides.json) sobre a exportação da planilha. */
const ov = overridesJson as { routes: Record<string, Partial<RouteDef> & { approvedAt: string }>; anchors: Record<string, string> };
export const routes = (routesJson as RouteDef[]).map((r) => {
  const o = ov.routes[r.path];
  if (!o) return r;
  const { approvedAt: _a, ...fields } = o;
  return { ...r, ...fields };
});
export const internalLinks = (linksJson as InternalLink[]).map((l) => (ov.anchors[l.anchor] ? { ...l, anchor: ov.anchors[l.anchor] } : l));
export const externalRefs = refsJson as ExternalRef[];
export const hubBlocks = blocksJson as HubBlock[];

const byPath = new Map(routes.map((r) => [r.path, r]));

export function getRoute(path: string): RouteDef {
  const r = byPath.get(path);
  if (!r) throw new Error(`Rota não registrada na arquitetura: ${path}`);
  return r;
}

export const hasRoute = (path: string) => byPath.has(path);

/** Slug final da rota: /times/flamengo/ → "flamengo". */
export const slugOf = (path: string) => path.replace(/\/$/, '').split('/').pop() ?? '';

/** Nome curto da entidade (último item do breadcrumb aprovado). */
export const entityName = (r: RouteDef) => r.breadcrumbs.at(-1) ?? r.h1;

export const byTemplate = (t: RouteDef['template']) => routes.filter((r) => r.template === t);

export const teamRoute = (slug: string) => byPath.get(`/times/${slug}/`);
export const competitionRoute = (slug: string) => byPath.get(`/campeonatos/${slug}/`);
export const channelRoute = (slug: string) => byPath.get(`/canais/${slug}/`);

/** Trilha de navegação a partir dos pais declarados na arquitetura. */
export function breadcrumbTrail(r: RouteDef): { name: string; path: string }[] {
  const chain: RouteDef[] = [];
  let cur: RouteDef | undefined = r;
  while (cur) {
    chain.unshift(cur);
    cur = cur.parent ? byPath.get(cur.parent) : undefined;
  }
  return chain.map((c, i) => ({
    name: i === 0 && c.path === '/' ? 'Início' : capitalize(entityName(c)),
    path: c.path,
  }));
}

export const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** Links planejados que saem de uma página, agrupados por posição. */
export function outgoingLinks(path: string): InternalLink[] {
  return internalLinks.filter((l) => l.from === path);
}

export function refsFor(path: string): ExternalRef[] {
  return externalRefs.filter((e) => e.page === path);
}

export function blocksFor(path: string): HubBlock[] {
  return hubBlocks.filter((b) => b.page === path).sort((a, b) => a.order - b.order);
}

/* ---------- Indexação ---------- */

type Approval = { path: string; approvedBy: string; approvedAt: string; legalReview?: boolean };
const approvals = (approvalsJson as { approved: Approval[] }).approved;
const approvedMap = new Map(approvals.map((a) => [a.path, a]));

/** Uma rota é indexável somente em produção e após aprovação individual (e jurídica, em /apostas/). */
export function isIndexable(r: RouteDef): boolean {
  if (SITE_MODE !== 'production') return false;
  if (r.indexPolicy === 'never') return false;
  const a = approvedMap.get(r.path) ?? approvals.find((x) => x.path.endsWith('*') && r.path.startsWith(x.path.slice(0, -1)));
  if (r.indexPolicy === 'legal-gate') return Boolean(a?.legalReview);
  return Boolean(a) || INDEX_ELIGIBLE;
}

export function robotsFor(r: RouteDef): string {
  if (SITE_MODE !== 'production') return 'noindex, nofollow';
  return isIndexable(r) ? 'index, follow, max-image-preview:large' : 'noindex, follow';
}

export const absoluteUrl = (path: string) => new URL(path, SITE.url).href;

/** Mapeia rota → arquivo de conteúdo (mesma regra do validador). */
export function contentIdFor(path: string): string {
  if (path === '/') return 'index';
  const parts = path.replace(/^\/|\/$/g, '');
  const isHub = routes.some((r) => r.path !== path && r.path.startsWith(path));
  return isHub ? `${parts}/index` : parts;
}
