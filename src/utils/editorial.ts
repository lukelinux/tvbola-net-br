import manifest from '../data/editorial-images.json';

/**
 * Imagens editoriais (ilustrações geradas por IA, não fotografias de eventos reais).
 * Fonte: src/data/editorial-images.json (manifesto do pacote TVBola_Assets_Editoriais_2026-12-29).
 */
export interface EditorialImage {
  id: string;
  route: string;
  kind: 'page' | 'section';
  target: string | null;
  alt: string;
  src: string;
  width: number;
  height: number;
  small: string;
  small_width: number;
  small_height: number;
  social: string | null;
  social_width: number | null;
  social_height: number | null;
}
const all = manifest as EditorialImage[];

/** Heading H2 real de cada imagem complementar (o manifesto usa rótulos resumidos em alguns casos). */
const SECTION_HEADING: Record<string, string> = {
  'sec--home--agenda': 'Quais são os jogos de hoje?',
  'sec--home--transmissoes': 'Onde assistir futebol ao vivo no Brasil?',
  'sec--home--clubes': 'Times de futebol por região',
  'sec--home--competicoes': 'Campeonatos e canais oficiais',
  'sec--times--brasil': 'Times brasileiros por estado',
  'sec--times--internacional': 'Clubes internacionais por país',
  'sec--campeonatos--brasil': 'Competições brasileiras e estaduais',
  'sec--campeonatos--internacional': 'Torneios internacionais e seleções',
  'sec--canais--aberta': 'TV aberta e emissoras regionais',
  'sec--canais--assinatura': 'TV por assinatura e serviços de streaming',
  'sec--canais--streaming': 'TV por assinatura e serviços de streaming',
  'sec--onde--modalidades': 'Qual a diferença entre TV aberta, TV paga e streaming?',
  'sec--onde--confirmacao': 'Como confirmar o canal de um jogo?',
  'sec--agenda--filtros': 'Como filtrar por campeonato e time?',
  'sec--apostas--protecao': 'Quais riscos e golpes merecem atenção?',
};

const normPath = (p: string) => (p === '/404/' ? '/404.html' : p);
const pages = new Map(all.filter((x) => x.kind === 'page').map((x) => [x.route, x]));

/** Imagem principal da página. Partidas novas (fora do manifesto) usam a arte da competição. */
export function pageImage(path: string, fallbackPath?: string): EditorialImage | null {
  return pages.get(normPath(path)) ?? (fallbackPath ? pages.get(fallbackPath) ?? null : null);
}

/** Imagens complementares posicionadas logo após o H2 indicado. */
export function sectionImages(path: string, heading: string): EditorialImage[] {
  return all.filter((x) => x.kind === 'section' && x.route === path && SECTION_HEADING[x.id] === heading);
}

export const sectionHeadings = SECTION_HEADING;
export const editorialImages = all;
