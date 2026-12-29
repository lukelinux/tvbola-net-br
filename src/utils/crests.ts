import crests from '../data/crests.json';
import { teamRoute, slugOf } from './routes';

export interface Crest {
  src: string;
  alt: string;
  width: number;
  height: number;
  credit: { file: string; page: string; license: string; artist: string | null } | null;
}

const data = crests as Record<string, Crest>;

/** Escudo do clube (arquivo livre do Wikimedia Commons) ou null quando não há arquivo com licença livre. */
export const crestFor = (slug: string): Crest | null => data[slug] ?? null;
/**
 * Escudo de um time da agenda: o do TVBola quando o time tem página; senão o escudo local
 * baixado na sincronização (homeLogo/awayLogo).
 */
export function teamCrest(ref: string, name: string, logo?: string): { src: string; alt: string } | null {
  const r = teamRoute(ref);
  const own = r ? crestFor(slugOf(r.path)) : null;
  if (own) return own;
  return logo ? { src: logo, alt: `Escudo do ${name}` } : null;
}
export const allCrests = (): [string, Crest][] => Object.entries(data);
