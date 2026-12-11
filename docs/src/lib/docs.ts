export interface DocMeta {
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  category: "Guide" | "Reference";
  order: number;
}

export const DOC_REGISTRY: readonly DocMeta[] = [
  {
    slug: "nuget-view",
    title: "NuGet View",
    shortTitle: "NuGet View",
    description: "Every tab and control of the panel: Packages, Sources, Folders, and Log.",
    category: "Guide",
    order: 1
  },
  {
    slug: "package-manager-console",
    title: "Package Manager Console",
    shortTitle: "Package Manager Console",
    description: "PowerShell 7 cmdlets, default project selection, -WhatIf previews, and restore queues.",
    category: "Guide",
    order: 2
  },
  {
    slug: "extension",
    title: "Extension Behavior",
    shortTitle: "Extension",
    description: "Activation, solution discovery, settings, secret storage credentials, and backend recovery.",
    category: "Reference",
    order: 3
  },
  {
    slug: "backend-protocol",
    title: "Backend Protocol",
    shortTitle: "Backend Protocol",
    description: "JSON-RPC 2.0 contract over stdio, surgical project editing, and restore engines.",
    category: "Reference",
    order: 4
  }
];

const DOC_BY_SLUG = new Map(DOC_REGISTRY.map((doc) => [doc.slug, doc]));

export function extractHeadingTitle(body: string | undefined, fallbackSlug: string): string {
  const match = body?.match(/^#\s+(.+)$/m);
  if (match?.[1]) {
    return match[1].trim();
  }
  return fallbackSlug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getDocMeta(slug: string, body?: string): DocMeta {
  const registered = DOC_BY_SLUG.get(slug);
  if (registered) {
    return registered;
  }

  const title = extractHeadingTitle(body, slug);
  return {
    slug,
    title,
    shortTitle: title,
    description: `${title} reference for NuGet Manager for VS Code.`,
    category: "Reference",
    order: 99
  };
}

export function getDocNeighbors(slug: string): { prev: DocMeta | undefined; next: DocMeta | undefined } {
  const index = DOC_REGISTRY.findIndex((doc) => doc.slug === slug);
  if (index === -1) {
    return { prev: undefined, next: undefined };
  }
  return {
    prev: DOC_REGISTRY[index - 1],
    next: DOC_REGISTRY[index + 1]
  };
}

export const EXTENSION_ID = "baliestri.nuget-code";

export const EDITOR_INSTALL_TARGETS = [
  { name: "Visual Studio Code", scheme: "vscode:", uri: `vscode:extension/${EXTENSION_ID}` },
  { name: "VS Code Insiders", scheme: "vscode-insiders:", uri: `vscode-insiders:extension/${EXTENSION_ID}` },
  { name: "Cursor", scheme: "cursor:", uri: `cursor:extension/${EXTENSION_ID}` },
  { name: "Windsurf", scheme: "windsurf:", uri: `windsurf:extension/${EXTENSION_ID}` },
  { name: "VSCodium", scheme: "vscodium:", uri: `vscodium:extension/${EXTENSION_ID}` }
] as const;

export const SITE_LINKS = {
  siteUrl: "https://nuget.baliestri.dev",
  vscodeUri: `vscode:extension/${EXTENSION_ID}`,
  vsMarketplace: `https://marketplace.visualstudio.com/items?itemName=${EXTENSION_ID}`,
  openVsx: "https://open-vsx.org/extension/baliestri/nuget-code",
  github: "https://github.com/baliestri/nuget-code",
  releases: "https://github.com/baliestri/nuget-code/releases",
  issues: "https://github.com/baliestri/nuget-code/issues",
  changelog: "/changelog",
  changelogRaw: "https://github.com/baliestri/nuget-code/blob/main/CHANGELOG.md",
  license: "https://github.com/baliestri/nuget-code/blob/main/LICENSE.md"
} as const;
