import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const markdown = z.string();

/** Conteúdo editorial por rota. O id da entrada é o próprio path da rota (ex.: "/times/flamengo/"). */
const pages = defineCollection({
  loader: glob({
    pattern: '**/*.json',
    base: './src/content/pages',
    generateId: ({ data }) => String((data as { path: string }).path),
  }),
  schema: z.object({
    path: z.string().regex(/^\/([a-z0-9-]+\/)*$/),
    lead: markdown.min(1),
    facts: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    sections: z.array(
      z.object({
        heading: z.string(),
        body: markdown.default(''),
        subsections: z.array(z.object({ heading: z.string(), body: markdown.default('') })).default([]),
      }),
    ),
    faqs: z.array(z.object({ q: z.string(), a: markdown })).default([]),
    sources: z
      .array(z.object({ label: z.string(), url: z.string().regex(/^https:\/\/\S+$/), supports: z.string() }))
      .default([]),
    reviewNotes: z.array(z.string()).default([]),
  }),
});

export const collections = { pages };
