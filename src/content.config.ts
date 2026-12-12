import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Generative cover art variants used when no `cover` image is given.
const art = z.enum(['atoll', 'lagoon', 'villa', 'sunset', 'reef', 'manta', 'sandbank', 'island']).default('lagoon');

const monthly = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/monthly' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    category: z.string(),
    author: z.string().default('Blue Atoll team'),
    cover: z.string().optional(),
    art,
    draft: z.boolean().default(false),
  }),
});

const guides = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/guides' }),
  schema: z.object({
    title: z.string(),
    region: z.string(),
    summary: z.string(),
    lat: z.number(),
    lon: z.number(),
    bestSeason: z.string(),
    transfer: z.string(),
    highlights: z.array(z.string()),
    stay: z.array(z.object({ name: z.string(), note: z.string() })),
    cover: z.string().optional(),
    art,
    order: z.number().default(0),
  }),
});

export const collections = { monthly, guides };
