import logos from '../data/logos.json';

export interface EntityLogo { src: string; alt: string; width: number; height: number }
const data = logos as { campeonatos: Record<string, EntityLogo>; canais: Record<string, EntityLogo> };

/** Logotipo de campeonato ou canal, ou null quando não houver arquivo. */
export const competitionLogo = (slug: string): EntityLogo | null => data.campeonatos[slug] ?? null;
export const channelLogo = (slug: string): EntityLogo | null => data.canais[slug] ?? null;
