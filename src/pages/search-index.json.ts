import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { routes, entityName } from '../utils/routes';
import { normalize } from '../utils/text';

/** Índice estático da busca interna: somente rotas aprovadas, nome, apelidos e tipo. */
const TYPE: Record<string, string> = {
  team: 'Time', competition: 'Campeonato', channel: 'Canal / plataforma', hub: 'Diretório',
  agenda: 'Agenda', home: 'Início', institutional: 'Institucional', betting: 'Informação regulatória', search: 'Busca',
};

export const GET: APIRoute = async () => {
  // Apelidos e nomes oficiais da ficha editorial (conteúdo visível na página) enriquecem a busca.
  const facts = new Map((await getCollection('pages')).map((e) => [e.id, e.data.facts.filter((f) => /apelido|nome oficial|nome/i.test(f.label)).map((f) => f.value)]));
  const data = routes
    .filter((r) => r.template !== 'search')
    .map((r) => {
      const named = r.entities.filter((e) => /^\p{Lu}/u.test(e));
      return {
        t: r.template === 'team' || r.template === 'competition' || r.template === 'channel' ? entityName(r) : r.h1,
        u: r.path,
        d: `${TYPE[r.template] ?? ''}${r.template === 'team' ? ` · ${r.silo.split('/').pop()?.trim()}` : ''}`,
        k: normalize([r.h1, r.silo, ...named, ...(facts.get(r.path) ?? [])].join(' ')),
      };
    });
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
