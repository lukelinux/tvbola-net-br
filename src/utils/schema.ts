import { SITE } from '../data/site';
import { crestFor } from './crests';
import type { Fixture, PageContent, RouteDef } from '../types';
import { absoluteUrl, breadcrumbTrail, entityName, slugOf } from './routes';
import { plain } from './markdown';
import { competitionLabel, teamLabel, channelLabel, matchPath } from './fixtures';

/**
 * JSON-LD construído somente a partir do conteúdo visível da página.
 * Sem avaliações, autores, eventos ou relações de transmissão fictícias.
 */
type Json = Record<string, unknown>;

const ORG_ID = `${SITE.url}/#organization`;
const SITE_ID = `${SITE.url}/#website`;

export function organization(): Json {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: SITE.name,
    url: `${SITE.url}/`,
    logo: { '@type': 'ImageObject', url: `${SITE.url}/images/tvbola-logo.png`, width: 600, height: 101 },
    ...(SITE.sameAs.length ? { sameAs: SITE.sameAs } : {}),
    ...(SITE.contactEmail ? { contactPoint: { '@type': 'ContactPoint', contactType: 'editorial', email: SITE.contactEmail } } : {}),
  };
}

export function website(): Json {
  return {
    '@type': 'WebSite',
    '@id': SITE_ID,
    name: SITE.name,
    url: `${SITE.url}/`,
    inLanguage: SITE.locale,
    publisher: { '@id': ORG_ID },
  };
}

export function breadcrumbList(r: RouteDef): Json | null {
  if (r.path === '/') return null;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbTrail(r).map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: b.name,
      item: absoluteUrl(b.path),
    })),
  };
}

/** Tipo da página conforme o brief (CollectionPage, AboutPage, ContactPage ou WebPage). */
function pageType(r: RouteDef): string {
  if (r.path === '/sobre/') return 'AboutPage';
  if (r.path === '/contato/') return 'ContactPage';
  if (/CollectionPage/.test(r.schema)) return 'CollectionPage';
  return 'WebPage';
}

export function webPage(r: RouteDef, opts: { dateModified: string; itemList?: { name: string; path?: string }[] }): Json {
  const node: Json = {
    '@type': pageType(r),
    '@id': `${absoluteUrl(r.path)}#webpage`,
    url: absoluteUrl(r.path),
    name: r.title,
    description: r.description,
    inLanguage: SITE.locale,
    isPartOf: { '@id': SITE_ID },
    publisher: { '@id': ORG_ID },
    dateModified: opts.dateModified,
  };
  const bc = breadcrumbList(r);
  if (bc) node.breadcrumb = bc;
  if (opts.itemList?.length) {
    node.mainEntity = {
      '@type': 'ItemList',
      numberOfItems: opts.itemList.length,
      itemListElement: opts.itemList.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, ...(it.path ? { url: absoluteUrl(it.path) } : {}) })),
    };
  }
  return node;
}

/**
 * SportsTeam somente com dados visíveis na ficha (nome e localização declarada).
 * O brief condiciona a "entidade e dados confirmados": usamos apenas nome + local do silo aprovado.
 */
export function sportsTeam(r: RouteDef, content?: PageContent): Json {
  const loc = r.silo.split('/').pop()?.trim();
  const node: Json = {
    '@type': 'SportsTeam',
    '@id': `${absoluteUrl(r.path)}#team`,
    name: entityName(r),
    sport: 'Futebol',
    url: absoluteUrl(r.path),
  };
  if (loc) node.location = { '@type': 'Place', name: loc };
  const official = content?.sources.find((s) => /site oficial/i.test(s.label));
  if (official) node.sameAs = [official.url];
  const crest = crestFor(slugOf(r.path));
  if (crest) node.logo = absoluteUrl(crest.src);
  return node;
}

/** SportsEvent somente para partida real, completa e verificada. */
export function sportsEvent(f: Fixture): Json | null {
  if (f.status === 'pending') return null;
  const home = teamLabel(f.home);
  const away = teamLabel(f.away);
  const comp = competitionLabel(f.competition);
  const statusMap = { confirmed: 'EventScheduled', postponed: 'EventPostponed', cancelled: 'EventCancelled' } as const;
  const node: Json = {
    '@type': 'SportsEvent',
    name: `${home.name} x ${away.name}, ${comp.name}`,
    startDate: f.kickoff,
    eventStatus: `https://schema.org/${statusMap[f.status as keyof typeof statusMap]}`,
    sport: 'Futebol',
    homeTeam: { '@type': 'SportsTeam', name: home.name },
    awayTeam: { '@type': 'SportsTeam', name: away.name },
    superEvent: { '@type': 'SportsEvent', name: comp.name },
    url: absoluteUrl(matchPath(f)),
  };
  if (f.homeLogo) (node.homeTeam as Json).logo = absoluteUrl(f.homeLogo);
  if (f.awayLogo) (node.awayTeam as Json).logo = absoluteUrl(f.awayLogo);
  if (f.venue) node.location = { '@type': 'Place', name: f.venue };
  return node;
}

export function faqPage(r: RouteDef, content: PageContent): Json | null {
  if (!content.faqs.length) return null;
  return {
    '@type': 'FAQPage',
    '@id': `${absoluteUrl(r.path)}#faq`,
    mainEntity: content.faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: plain(f.a) },
    })),
  };
}

export const graph = (nodes: (Json | null | undefined)[]) => ({
  '@context': 'https://schema.org',
  '@graph': nodes.filter(Boolean),
});

export { channelLabel };
