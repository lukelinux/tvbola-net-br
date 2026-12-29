import { z } from 'astro/zod';
import fixturesJson from '../data/fixtures.json';
import { SITE } from '../data/site';
import { teamRoute, competitionRoute, channelRoute, entityName } from './routes';
import type { Fixture, FixtureStatus } from '../types';

/**
 * Camada de dados de partidas. Fonte única: src/data/fixtures.json, alimentado somente por
 * fonte oficial ou licenciada (ver README → "Dados de partidas"). O build falha se um registro
 * estiver incompleto, para nunca publicar jogo sem fonte e horário de verificação.
 */
const sourceSchema = z.object({ label: z.string().min(2), url: z.string().regex(/^https:\/\/\S+$/) });
const iso = z.string().refine((s) => !Number.isNaN(Date.parse(s)) && /[+-]\d{2}:\d{2}$|Z$/.test(s), 'ISO 8601 com offset');

const fixtureSchema = z.object({
  id: z.string().min(3),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  competition: z.string().refine((s) => Boolean(competitionRoute(s)), 'competição sem página aprovada'),
  season: z.string().min(4),
  round: z.string().optional(),
  home: z.string().min(2),
  away: z.string().min(2),
  homeLogo: z.string().regex(/^\/images\//).optional(),
  awayLogo: z.string().regex(/^\/images\//).optional(),
  kickoff: iso,
  timezone: z.string().min(3),
  venue: z.string().optional(),
  status: z.enum(['confirmed', 'postponed', 'cancelled', 'pending']),
  statusNote: z.string().optional(),
  broadcasts: z.array(
    z.object({
      channel: z.string().nullable().refine((s) => s === null || Boolean(channelRoute(s)), 'canal sem página aprovada'),
      name: z.string().optional(),
      type: z.string().optional(),
      confirmed: z.boolean(),
      scope: z.string().optional(),
      source: sourceSchema,
      verifiedAt: iso,
    }),
  ),
  form: z.array(z.object({ team: z.string(), position: z.number().int(), points: z.number().int(), played: z.number().int(), won: z.number().int(), drawn: z.number().int(), lost: z.number().int() })).length(2).optional(),
  lineups: z.array(z.object({ team: z.string(), formation: z.string(), players: z.array(z.object({ number: z.number().int(), name: z.string().min(1), position: z.enum(['GOL', 'DEF', 'MEI', 'ATA']) })).min(11) })).length(2).optional(),
  lineupStatus: z.enum(['provável', 'confirmada']).optional(),
  source: sourceSchema,
  verifiedAt: iso,
});

export const fixtures: Fixture[] = z
  .array(fixtureSchema)
  .refine((a) => new Set(a.map((f) => f.slug)).size === a.length, 'slug de partida duplicado')
  .parse(fixturesJson) as Fixture[];

/** Página própria da partida no TVBola. */
export const matchPath = (f: Pick<Fixture, 'slug'>) => `/jogos/${f.slug}/`;

export const STATUS_LABEL: Record<FixtureStatus, string> = {
  confirmed: 'Confirmado',
  postponed: 'Adiado',
  cancelled: 'Cancelado',
  pending: 'A confirmar',
};

const dateFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: SITE.timezone, weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
const shortDateFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: SITE.timezone, day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: SITE.timezone, hour: '2-digit', minute: '2-digit' });
const dateTimeFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: SITE.timezone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: SITE.timezone, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Data local de Brasília no formato AAAA-MM-DD. */
export const brtDateKey = (d: Date | string) => keyFmt.format(new Date(d));
export const formatDateLong = (d: Date | string) => dateFmt.format(new Date(d));
export const formatDate = (d: Date | string) => shortDateFmt.format(new Date(d));
export const formatTime = (d: Date | string) => timeFmt.format(new Date(d));
export const formatDateTime = (d: Date | string) => dateTimeFmt.format(new Date(d));

/** Nome exibível de um participante: página do time, se existir, senão o nome livre. */
export function teamLabel(ref: string): { name: string; href: string | null } {
  const r = teamRoute(ref);
  return r ? { name: entityName(r), href: r.path } : { name: ref, href: null };
}

export function competitionLabel(slug: string): { name: string; href: string | null } {
  const r = competitionRoute(slug);
  return r ? { name: entityName(r), href: r.path } : { name: slug, href: null };
}

export function channelLabel(slug: string | null, fallback?: string): { name: string; href: string | null } {
  const r = slug ? channelRoute(slug) : undefined;
  return r ? { name: entityName(r), href: r.path } : { name: fallback ?? 'Canal não informado', href: null };
}

const byKickoff = (a: Fixture, b: Fixture) => Date.parse(a.kickoff) - Date.parse(b.kickoff);

/** Partidas a partir de agora (momento do build), ordenadas. Canceladas ficam visíveis com status. */
export function upcoming(filter: (f: Fixture) => boolean = () => true, now = new Date()): Fixture[] {
  const startOfToday = Date.parse(`${brtDateKey(now)}T00:00:00-03:00`);
  return fixtures.filter((f) => Date.parse(f.kickoff) >= startOfToday && filter(f)).sort(byKickoff);
}

export const forTeam = (slug: string) => (f: Fixture) => f.home === slug || f.away === slug;
export const forCompetition = (slug: string) => (f: Fixture) => f.competition === slug;
/** Partidas com o canal confirmado ou, quando o canal detém os direitos da competição, candidatas a exibição. */
export const forChannel = (slug: string) => (f: Fixture) => f.broadcasts.some((b) => b.channel === slug);

/** Momento do build, usado como "gerado em" (não como verificação de dados). */
export const BUILD_TIME = new Date();
