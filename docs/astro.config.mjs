import { fileURLToPath } from "node:url";
import { satteri } from "@astrojs/markdown-satteri";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, passthroughImageService } from "astro/config";
import { wikiMarkdownPlugin } from "./src/plugins/remark-wiki.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const wikiImagesDir = fileURLToPath(new URL("../wiki/images", import.meta.url));
const extensionDir = fileURLToPath(new URL("../apps/extension", import.meta.url));

export default defineConfig({
  site: "https://nuget.baliestri.dev",
  trailingSlash: "never",
  image: {
    service: passthroughImageService()
  },
  markdown: {
    processor: satteri({
      mdastPlugins: [wikiMarkdownPlugin]
    }),
    shikiConfig: {
      themes: {
        light: "github-light-default",
        dark: "github-dark-default"
      }
    }
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        "@wiki-images": wikiImagesDir,
        "@extension-assets": extensionDir
      }
    },
    server: {
      fs: {
        allow: [repoRoot]
      }
    }
  }
});
