/** Iniciais para o selo neutro dos cards (sem escudos/logos de terceiros). */
export function initials(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N}\s+-]/gu, '').trim();
  const parts = clean.split(/[\s-]+/).filter((p) => p && !/^(de|da|do|dos|das|e|fc|cf)$/i.test(p));
  if (parts.length === 1) return parts[0].slice(0, 3).toUpperCase();
  return parts.slice(0, 3).map((p) => p[0]).join('').toUpperCase();
}

export function hashTone(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 8;
}

/** Normaliza para busca: minúsculas, sem acentos. */
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** id estável e legível para âncoras de headings. */
export const headingId = (s: string) =>
  normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
