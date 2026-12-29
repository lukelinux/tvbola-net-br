import { Marked, type Tokens } from 'marked';

/**
 * Renderização do Markdown editorial em build time (zero JS no cliente).
 * - Links externos: rel="noopener external" e indicação visual; nunca nofollow para fontes oficiais.
 * - Tabelas: envolvidas em contêiner rolável (responsivo) com cabeçalhos semânticos.
 * - Headings no Markdown são rebaixados a parágrafo forte: a hierarquia vem do brief.
 */
const marked = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    link({ href, title, tokens }: Tokens.Link) {
      const text = this.parser.parseInline(tokens);
      const t = title ? ` title="${escapeAttr(title)}"` : '';
      if (/^https?:\/\//.test(href)) {
        return `<a href="${escapeAttr(href)}"${t} rel="noopener external" class="ext">${text}<span class="visually-hidden"> (site externo)</span></a>`;
      }
      return `<a href="${escapeAttr(href)}"${t}>${text}</a>`;
    },
    table(token: Tokens.Table) {
      const head = token.header.map((c) => `<th scope="col">${this.parser.parseInline(c.tokens)}</th>`).join('');
      const rows = token.rows
        .map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${this.parser.parseInline(c.tokens)}</th>` : `<td>${this.parser.parseInline(c.tokens)}</td>`)).join('')}</tr>`)
        .join('');
      return `<div class="table-wrap" tabindex="0" role="region" aria-label="Tabela"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
    },
    heading({ tokens }: Tokens.Heading) {
      return `<p><strong>${this.parser.parseInline(tokens)}</strong></p>`;
    },
    html() {
      return '';
    },
  },
});

function escapeAttr(s: string) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function md(src: string | undefined | null): string {
  if (!src) return '';
  return marked.parse(src, { async: false }) as string;
}

export function mdInline(src: string | undefined | null): string {
  if (!src) return '';
  return marked.parseInline(src, { async: false }) as string;
}

/** Texto puro (para JSON-LD de FAQ e meta). */
export function plain(src: string | undefined | null): string {
  if (!src) return '';
  return src
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`>#|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
