import type { APIRoute } from 'astro';
import { SITE, SITE_MODE } from '../data/site';

/** Prévia: bloqueia rastreamento. Produção: permite, com sitemap de rotas aprovadas. */
export const GET: APIRoute = () => {
  const body = SITE_MODE === 'production'
    ? `User-agent: *\nAllow: /\nDisallow: /search-index.json\n\nSitemap: ${SITE.url}/sitemap.xml\n`
    : `# Pré-produção: rastreamento bloqueado até aprovação.\nUser-agent: *\nDisallow: /\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
