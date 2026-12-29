import type { Person } from '../types';

/**
 * Configuração institucional. Nenhum dado aqui pode ser inventado: campos sem informação
 * real ficam null/vazios e o site exibe "a definir" de forma transparente.
 */
export const SITE = {
  name: 'TVBola',
  url: 'https://tvbola.net.br',
  locale: 'pt-BR',
  ogLocale: 'pt_BR',
  timezone: 'America/Sao_Paulo',
  tagline: 'Guia de futebol: jogos, times, campeonatos e onde assistir oficialmente',
  /** E-mail oficial de contato/correções — preencher somente com caixa real e monitorada. */
  contactEmail: null as string | null,
  /** Responsável editorial e revisores — preencher somente com pessoas reais que consentiram. */
  editors: [] as Person[],
  reviewers: [] as Person[],
  /** Perfis sociais oficiais — somente se existirem. */
  sameAs: [] as string[],
  /** Data em que o conteúdo editorial desta versão foi preparado (ISO). */
  contentPreparedAt: '2026-12-29',
} as const;

export type SiteMode = 'preview' | 'production';

/** Produção por padrão. Para uma prévia bloqueada aos buscadores, gere com PUBLIC_SITE_MODE=preview. */
export const SITE_MODE: SiteMode =
  import.meta.env.PUBLIC_SITE_MODE === 'preview' ? 'preview' : 'production';

/** Em produção, considera todas as rotas "after-qa" aprovadas (somente após QA individual). */
export const INDEX_ELIGIBLE = import.meta.env.INDEX_ELIGIBLE === 'true';
