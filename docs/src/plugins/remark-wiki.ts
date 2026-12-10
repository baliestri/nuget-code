import type { SatteriProcessorOptions } from "@astrojs/markdown-satteri";

type MdastPluginEntry = NonNullable<SatteriProcessorOptions["mdastPlugins"]>[number];

const RELATIVE_WIKI_LINK = /^(?:\.\/)?([a-z0-9-]+)\.md(#.*)?$/i;

/**
 * Sätteri MDAST plugin that adapts repository `wiki/*.md` files for the static docs site
 * without mutating the source Markdown files:
 * - Removes the top-level `# Title` heading (rendered by `DocsLayout` with metadata and breadcrumbs).
 * - Rewrites relative `*.md` cross-links to `/docs/<slug>` routes while preserving `#anchors`.
 */
export const wikiMarkdownPlugin: MdastPluginEntry = {
  name: "wiki-markdown",
  heading(node, ctx) {
    if (node.depth === 1 && ctx.parent(node).type === "root") {
      ctx.removeNode(node);
    }
  },
  link(node, ctx) {
    const match = RELATIVE_WIKI_LINK.exec(node.url);
    if (match) {
      const slug = match[1];
      const hash = match[2] ?? "";
      ctx.setField(node, "url", `/docs/${slug}${hash}`);
    }
  }
};
