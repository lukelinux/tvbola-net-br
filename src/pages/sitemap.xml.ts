import type { APIRoute } from 'astro';
import { routes, isIndexable, absoluteUrl } from '../utils/routes';
import { SITE, SITE_MODE } from '../data/site';
import { fixtures, matchPath } from '../utils/fixtures';

/** Sitemap: rotas indexáveis (produção + aprovação em approvals.json) e páginas de partida. Busca fica fora. */
export const GET: APIRoute = () => {
  const urls = routes.filter(isIndexable);
  // Páginas de partida (aprovadas por "/jogos/*"); lastmod = última verificação da agenda
  const matches = SITE_MODE !== 'production' ? '' : fixtures
    .filter((f) => f.status !== 'cancelled')
    .map((f) => `\n  <url><loc>${absoluteUrl(matchPath(f))}</loc><lastmod>${f.verifiedAt.slice(0, 10)}</lastmod></url>`)
    .join('');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((r) => `  <url><loc>${absoluteUrl(r.path)}</loc><lastmod>${SITE.contentPreparedAt}</lastmod></url>`)
    .join('\n')}${matches}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
