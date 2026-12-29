# TVBola — tvbola.net.br

Guia editorial independente de futebol (pt-BR): agenda, times, campeonatos e onde assistir por meios **oficiais**.
O TVBola não transmite partidas, não incorpora players e não indica sinais não autorizados.

- **Stack:** Astro 7 (SSG) · TypeScript · CSS próprio · zero framework de UI · ~2 KB de JS (busca e filtros)
- **Hospedagem prevista:** Cloudflare Pages (Free) · build `npm run build` · saída `dist` · Node `24.21.0` (`.nvmrc`)
- **Rotas:** 169, exatamente as da arquitetura aprovada (aba *URL Architecture*), com barra final

## Comandos

```bash
npm ci                 # instala dependências travadas no package-lock.json
npm run dev            # servidor local (http://127.0.0.1:4321)
npm run build          # gera dist/ (modo prévia por padrão)
npm run preview        # serve dist/ localmente
npm run check          # astro check (TypeScript + templates)
npm test               # testes de arquitetura e utilidades (node:test)
npm run qa             # auditoria do build: rotas, metadados, headings, links, sitemap, robots
node scripts/validate-content.mjs      # valida conteúdo editorial contra os briefs
node scripts/check-external.mjs        # testa todos os links externos do build
node scripts/similarity.mjs            # mede sobreposição de texto entre páginas do mesmo template
npm run sync:jogos                     # atualiza a agenda a partir do Papo de Bola
```

## Modos de publicação e indexação

| Variável | Valor | Efeito |
|---|---|---|
| `PUBLIC_SITE_MODE` | `production` (padrão) | `robots.txt` liberado com sitemap. Fica `index, follow` o que estiver em `src/data/approvals.json` (hoje: as 168 rotas de conteúdo e `/jogos/*`; `/busca/` sempre `noindex, follow`). |
| `PUBLIC_SITE_MODE` | `preview` | Todas as páginas `noindex, nofollow`; `robots.txt` com `Disallow: /`; sitemap vazio; faixa "pré-produção". |
| `INDEX_ELIGIBLE` | `true` | (somente produção) trata as 156 rotas elegíveis como aprovadas. Usar apenas após QA individual. |

Aprovação individual: `src/data/approvals.json` (`path`, `approvedBy`, `approvedAt`, `legalReview`).
As 12 rotas de `/apostas/` só ficam indexáveis com `legalReview: true`. `/busca/` é sempre `noindex, follow` e nunca entra no sitemap.

## Estrutura

```
public/            _headers (segurança/cache), _redirects (histórico), favicon, images/
scripts/           import-sheet (planilha → dados), validate-content, qa-dist, check-external, similarity, build-brand (logo, favicon TVB, OG), sync-papodebola
src/content/pages/ conteúdo editorial por rota (JSON validado por schema; id = path)
src/data/          site.ts (identidade — sem dados inventados), taxonomy.ts, fixtures.json, approvals.json
src/data/generated/ rotas, links internos, referências e blocos importados da arquitetura aprovada
src/components/    Header, Footer, Breadcrumbs, SEO, StructuredData, FixtureCard/List, Team/Competition/ChannelCard,
                   RelatedLinks, FAQ, AuthorReview, SourceList, LastUpdated, EditorialNotice, FactSheet, SearchBox
src/components/templates/ Team, Competition, Channel, Hub, Agenda, Generic (guias/apostas/institucional), Search
src/layouts/       BaseLayout, ArticleLayout
tests/             node:test
```

## Fonte da arquitetura (fora do repositório)

A planilha do cluster SEO e os briefs **não** são versionados. Para reimportar após uma revisão aprovada:

```bash
TVBOLA_DOCS_DIR="C:/caminho/para/abas-csv" npm run import:sheet
```

O importador gera somente campos publicados (title, description, H1, headings, FAQs, links internos, referências).
Não altere slugs, titles, descriptions ou H1 em `src/data/generated/` manualmente.

## Dados de partidas

`src/data/fixtures.json` é gerado por `npm run sync:jogos`, que lê as páginas públicas do Papo de Bola (www.papodebola.com.br):
agenda do dia, próximos jogos de cada time e a página de cada partida (dados estruturados SportsEvent). Rode antes de cada build.
Os canais do Papo de Bola são "emissoras com direitos da competição" e entram como `confirmed: false`.
Cada partida exige (validado no build — o build falha se faltar algo):

```json
{
  "id": "bsa-2027-r1-fla-pal",
  "competition": "brasileirao-serie-a",
  "season": "2027",
  "round": "1ª rodada",
  "home": "flamengo",
  "away": "palmeiras",
  "kickoff": "2027-04-10T21:00:00-03:00",
  "timezone": "America/Sao_Paulo",
  "venue": "Maracanã",
  "status": "confirmed",
  "broadcasts": [
    { "channel": "globo", "confirmed": true, "scope": "TV aberta — praças indicadas na grade",
      "source": { "label": "Grade oficial", "url": "https://..." }, "verifiedAt": "2027-04-08T10:00:00-03:00" }
  ],
  "source": { "label": "Tabela oficial CBF", "url": "https://..." },
  "verifiedAt": "2027-04-08T10:00:00-03:00"
}
```

Status: `confirmed`, `postponed`, `cancelled`, `pending`. Horários exibidos em America/Sao_Paulo.
`SportsEvent` (JSON-LD) só é emitido para partida real e não pendente. Não preencher com dados raspados de fontes protegidas.

## Cloudflare Pages (para a etapa de deploy, ainda não autorizada)

- Framework: Astro · Build: `npm run build` · Output: `dist` · Branch de produção: `main`
- Variáveis de produção: nenhuma obrigatória (produção é o padrão) · `NODE_VERSION` lido de `.nvmrc`
- Zona: ativar *Always Use HTTPS* e uma Redirect Rule `www.tvbola.net.br/*` → `https://tvbola.net.br/$1` (301)
- `_redirects` contém só `/canais/esportes/espn.htm → /canais/espn/` (301). URLs antigas de entretenimento respondem 404.

## Imagens editoriais

- 204 ilustrações (geradas por IA, não fotografias de jogos reais) em `public/images/editorial/`: 189 principais (uma por página), 15 complementares por seção, variantes WebP responsivas e JPEG de compartilhamento.
- Manifesto: `src/data/editorial-images.json` (caminhos, alt, dimensões). Acesso por `src/utils/editorial.ts` (`pageImage`, `sectionImages`).
- Componentes: `EditorialFigure.astro` (srcset/sizes, lazy abaixo da dobra), `SectionImages.astro` (após o H2), hero da home em `index.astro`, CSS em `src/styles/editorial.css`.
- og:image/twitter:image por página vêm do campo `social` do manifesto (via `BaseLayout`).
- Partida nova sem arte no manifesto usa a imagem da competição.
