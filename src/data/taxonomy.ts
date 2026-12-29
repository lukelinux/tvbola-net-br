/**
 * Agrupamentos de navegação (diretórios). Derivados do silo/entidade da arquitetura aprovada;
 * servem só para organizar cards, sem afirmar participação, direitos ou cobertura.
 */

export const COMPETITION_GROUPS: { id: string; label: string; slugs: string[] }[] = [
  {
    id: 'brasil-nacional',
    label: 'Competições nacionais do Brasil',
    slugs: ['brasileirao-serie-a', 'brasileirao-serie-b', 'brasileirao-serie-c', 'brasileirao-serie-d', 'copa-do-brasil', 'copa-do-nordeste', 'brasileirao-feminino', 'copinha'],
  },
  {
    id: 'estaduais',
    label: 'Campeonatos estaduais',
    slugs: ['paulistao', 'carioca', 'mineiro', 'gaucho', 'baiano', 'cearense', 'pernambucano', 'paranaense'],
  },
  {
    id: 'america-do-sul',
    label: 'América do Sul (CONMEBOL)',
    slugs: ['libertadores', 'sul-americana', 'copa-america'],
  },
  {
    id: 'europa',
    label: 'Europa',
    slugs: ['champions-league', 'europa-league', 'premier-league', 'la-liga', 'bundesliga', 'serie-a-italiana', 'ligue-1', 'liga-portugal', 'eredivisie'],
  },
  {
    id: 'mundo',
    label: 'Seleções, FIFA e outras ligas',
    slugs: ['copa-do-mundo', 'eliminatorias', 'mundial-de-clubes', 'selecao-brasileira', 'mls'],
  },
];

export const CHANNEL_GROUPS: { id: string; label: string; match: RegExp }[] = [
  { id: 'aberta', label: 'TV aberta e TV pública', match: /TV aberta|TV p[úu]blica/i },
  { id: 'assinatura', label: 'TV por assinatura e pacotes esportivos', match: /assinatura|pacote|canais esportivos|marca e canais/i },
  { id: 'streaming', label: 'Streaming', match: /^streaming$/i },
  { id: 'digital', label: 'Canais digitais e plataformas', match: /digital|plataforma|portal|servi[çc]o/i },
];

/** Rótulo curto do tipo de acesso a partir do silo do canal. */
export function channelAccessLabel(silo: string): string {
  const s = silo.toLowerCase();
  if (s.includes('aberta')) return s.includes('pública') ? 'TV pública aberta' : 'TV aberta';
  if (s.includes('pública')) return 'TV pública';
  if (s.includes('assinatura') || s.includes('pacote') || s.includes('canais esportivos')) return 'TV por assinatura';
  if (s === 'streaming') return 'Streaming';
  return silo.charAt(0).toUpperCase() + silo.slice(1);
}

/** Ordem de exibição dos estados brasileiros no diretório de times. */
export const STATE_NAMES: Record<string, string> = {
  RJ: 'Rio de Janeiro', SP: 'São Paulo', MG: 'Minas Gerais', RS: 'Rio Grande do Sul', BA: 'Bahia',
  PE: 'Pernambuco', CE: 'Ceará', PR: 'Paraná', GO: 'Goiás', PA: 'Pará', SC: 'Santa Catarina',
  MT: 'Mato Grosso', RN: 'Rio Grande do Norte', AL: 'Alagoas',
};
