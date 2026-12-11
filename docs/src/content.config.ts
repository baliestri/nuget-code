import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const wiki = defineCollection({
  loader: glob({ pattern: "*.md", base: "../wiki" }),
  schema: z.object({})
});

export const collections = { wiki };
