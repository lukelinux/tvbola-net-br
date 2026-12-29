/** Tipos centrais do TVBola. */

export type Template =
  | 'home' | 'agenda' | 'hub' | 'team' | 'competition' | 'channel'
  | 'betting' | 'institutional' | 'search';

export type IndexPolicy = 'after-qa' | 'legal-gate' | 'never';

export interface OutlineSection {
  heading: string;
  subsections: string[];
}

/** Rota aprovada na arquitetura (gerada de URL Architecture + Content Briefs). */
export interface RouteDef {
  order: number;
  path: string;
  canonical: string;
  cluster: string;
  template: Template;
  pageType: string;
  silo: string;
  parent: string | null;
  depth: number;
  priority: string;
  title: string;
  description: string;
  h1: string;
  breadcrumbs: string[];
  navEntry: string;
  indexPolicy: IndexPolicy;
  schema: string;
  outline: OutlineSection[];
  faqs: string[];
  cta: { label: string; href: string } | null;
  entities: string[];
}

export interface InternalLink {
  from: string;
  to: string;
  anchor: string;
  placement: string;
  context: string;
}

export interface ExternalRef {
  page: string;
  entity: string;
  url: string | null;
  note: string | null;
  anchor: string;
  supports: string;
  checked: string;
  verification: string;
}

export interface HubBlock {
  page: string;
  order: number;
  component: string;
  question: string;
  content: string;
  href: string;
  anchor: string;
}

/* ---------- Dados esportivos ---------- */

export type FixtureStatus = 'confirmed' | 'postponed' | 'cancelled' | 'pending';

export interface SourceRef {
  label: string;
  url: string;
}

export interface BroadcastEntry {
  /** slug da página do canal (ex.: "globo") ou null se o meio não tiver página no TVBola */
  channel: string | null;
  /** nome exibido quando o canal não tiver página */
  name?: string;
  /** TV aberta, TV por assinatura, streaming */
  type?: string;
  /** true somente com confirmação oficial (organizador ou detentor de direitos) */
  confirmed: boolean;
  /** cobertura territorial / plano (ex.: "TV aberta — praças selecionadas") */
  scope?: string;
  source: SourceRef;
  verifiedAt: string;
}

export interface TeamForm { team: string; position: number; points: number; played: number; won: number; drawn: number; lost: number }
export interface Lineup { team: string; formation: string; players: { number: number; name: string; position: 'GOL' | 'DEF' | 'MEI' | 'ATA' }[] }

export interface Fixture {
  /** slug da página própria da partida (/jogos/<slug>/) */
  slug: string;
  /** posição, pontos e campanha de cada time antes do jogo */
  form?: TeamForm[];
  lineups?: Lineup[];
  lineupStatus?: 'provável' | 'confirmada';
  /** escudo local para time sem página no TVBola */
  homeLogo?: string;
  awayLogo?: string;
  id: string;
  /** slug da competição (rota /campeonatos/<slug>/) */
  competition: string;
  season: string;
  round?: string;
  /** slug da página do time (rota /times/<slug>/) ou nome livre quando não houver página */
  home: string;
  away: string;
  /** data/hora ISO 8601 com offset, ex.: 2027-01-20T21:30:00-03:00 */
  kickoff: string;
  /** fuso de origem informado pela fonte (IANA) */
  timezone: string;
  venue?: string;
  status: FixtureStatus;
  /** observação do status (ex.: nova data a definir) */
  statusNote?: string;
  broadcasts: BroadcastEntry[];
  source: SourceRef;
  verifiedAt: string;
}

/* ---------- Conteúdo editorial ---------- */

export interface PageContent {
  path: string;
  lead: string;
  facts: { label: string; value: string }[];
  sections: { heading: string; body: string; subsections: { heading: string; body: string }[] }[];
  faqs: { q: string; a: string }[];
  sources: { label: string; url: string; supports: string }[];
  reviewNotes: string[];
}

export interface Person {
  name: string;
  role: string;
  url?: string;
}
