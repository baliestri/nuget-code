import changelogRaw from "../../../CHANGELOG.md?raw";

export type ChangeCategoryKey =
  | "features"
  | "fixes"
  | "performance"
  | "refactor"
  | "docs"
  | "security"
  | "testing"
  | "styling"
  | "build"
  | "misc";

export interface ChangelogCommit {
  scope?: string;
  breaking: boolean;
  message: string;
  shortHash?: string;
  commitUrl?: string;
  categoryKey: ChangeCategoryKey;
  categoryLabel: string;
}

export interface ChangelogGroup {
  key: ChangeCategoryKey;
  label: string;
  items: ChangelogCommit[];
}

export interface ChangelogContributor {
  username: string;
  prNumber?: string;
  prUrl?: string;
}

export interface ChangelogRelease {
  version: string;
  tag: string;
  date?: string;
  formattedDate?: string;
  compareUrl?: string;
  releaseUrl: string;
  groups: ChangelogGroup[];
  contributors: ChangelogContributor[];
  totalChanges: number;
  hasBreaking: boolean;
}

const RELEASE_HEADING = /^##\s+\[([^\]]+)\](?:\(([^)]+)\))?(?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/;
const GROUP_HEADING = /^###\s+(.+)$/;
const COMMIT_LINE =
  /^-\s+(?:\*\(([^)]+)\)\*\s+)?(?:\[\*\*breaking\*\*\]\s+)?(.+?)(?:\s+-\s+\(\[([a-f0-9]+)\]\(([^)]+)\)\))?\s*$/;
const CONTRIBUTOR_LINE = /^\*\s+@([^\s]+)\s+made their first contribution(?:\s+in\s+\[#(\d+)\]\(([^)]+)\))?/;

const REPO_URL = "https://github.com/baliestri/nuget-code";

function normalizeGroup(rawHeading: string): { key: ChangeCategoryKey; label: string } {
  const cleaned = rawHeading.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  const lower = cleaned.toLowerCase();

  if (lower.includes("feature")) return { key: "features", label: "Features" };
  if (lower.includes("fix")) return { key: "fixes", label: "Bug Fixes" };
  if (lower.includes("perf")) return { key: "performance", label: "Performance" };
  if (lower.includes("refactor")) return { key: "refactor", label: "Refactor" };
  if (lower.includes("doc")) return { key: "docs", label: "Documentation" };
  if (lower.includes("security")) return { key: "security", label: "Security" };
  if (lower.includes("test")) return { key: "testing", label: "Testing" };
  if (lower.includes("styl")) return { key: "styling", label: "Styling" };
  if (lower.includes("build")) return { key: "build", label: "Build" };
  return { key: "misc", label: cleaned || "Miscellaneous" };
}

function formatIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC"
  }).format(date);
}

export function loadChangelog(): ChangelogRelease[] {
  const lines = changelogRaw.split(/\r?\n/);

  const releases: ChangelogRelease[] = [];
  let currentRelease: ChangelogRelease | undefined;
  let currentGroup: ChangelogGroup | undefined;
  let inContributors = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("# ")) {
      continue;
    }

    if (line.startsWith("## New Contributors")) {
      inContributors = true;
      currentGroup = undefined;
      continue;
    }

    const releaseMatch = RELEASE_HEADING.exec(line);
    if (releaseMatch) {
      const version = releaseMatch[1]?.trim() ?? "";
      const compareUrl = releaseMatch[2]?.trim();
      const date = releaseMatch[3]?.trim();
      const tag = version.startsWith("v") ? version : `v${version}`;

      currentRelease = {
        version,
        tag,
        ...(date ? { date, formattedDate: formatIsoDate(date) } : {}),
        ...(compareUrl ? { compareUrl } : {}),
        releaseUrl: `${REPO_URL}/releases/tag/${tag}`,
        groups: [],
        contributors: [],
        totalChanges: 0,
        hasBreaking: false
      };
      releases.push(currentRelease);
      currentGroup = undefined;
      inContributors = false;
      continue;
    }

    if (!currentRelease) {
      continue;
    }

    if (inContributors) {
      const contributorMatch = CONTRIBUTOR_LINE.exec(line);
      if (contributorMatch?.[1]) {
        const contributor: ChangelogContributor = {
          username: contributorMatch[1],
          ...(contributorMatch[2] ? { prNumber: contributorMatch[2] } : {}),
          ...(contributorMatch[3] ? { prUrl: contributorMatch[3] } : {})
        };
        currentRelease.contributors.push(contributor);
      }
      continue;
    }

    const groupMatch = GROUP_HEADING.exec(line);
    if (groupMatch?.[1]) {
      const normalized = normalizeGroup(groupMatch[1]);
      currentGroup = {
        key: normalized.key,
        label: normalized.label,
        items: []
      };
      currentRelease.groups.push(currentGroup);
      continue;
    }

    if (currentGroup && line.startsWith("- ")) {
      const commitMatch = COMMIT_LINE.exec(line);
      if (commitMatch?.[2]) {
        const scope = commitMatch[1]?.trim();
        const breaking = line.includes("[**breaking**]");
        const message = commitMatch[2].trim();
        const shortHash = commitMatch[3]?.trim();
        const commitUrl = commitMatch[4]?.trim();

        currentGroup.items.push({
          ...(scope ? { scope } : {}),
          breaking,
          message,
          ...(shortHash ? { shortHash } : {}),
          ...(commitUrl ? { commitUrl } : {}),
          categoryKey: currentGroup.key,
          categoryLabel: currentGroup.label
        });
        currentRelease.totalChanges += 1;
        if (breaking) {
          currentRelease.hasBreaking = true;
        }
      }
    }
  }

  return releases;
}

export const CATEGORY_STYLES: Record<ChangeCategoryKey, { badge: string; dot: string; label: string }> = {
  features: {
    label: "Features",
    dot: "bg-sky-400",
    badge: "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300"
  },
  fixes: {
    label: "Bug Fixes",
    dot: "bg-amber-400",
    badge: "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300"
  },
  performance: {
    label: "Performance",
    dot: "bg-emerald-400",
    badge: "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
  },
  refactor: {
    label: "Refactor",
    dot: "bg-violet-400",
    badge: "border-violet-500/30 bg-violet-500/12 text-violet-700 dark:text-violet-300"
  },
  docs: {
    label: "Documentation",
    dot: "bg-indigo-400",
    badge: "border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
  },
  security: {
    label: "Security",
    dot: "bg-rose-400",
    badge: "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300"
  },
  testing: {
    label: "Testing",
    dot: "bg-teal-400",
    badge: "border-teal-500/30 bg-teal-500/12 text-teal-700 dark:text-teal-300"
  },
  styling: {
    label: "Styling",
    dot: "bg-fuchsia-400",
    badge: "border-fuchsia-500/30 bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300"
  },
  build: {
    label: "Build",
    dot: "bg-slate-400",
    badge: "border-slate-500/30 bg-slate-500/12 text-slate-700 dark:text-slate-300"
  },
  misc: {
    label: "Misc",
    dot: "bg-zinc-400",
    badge: "border-zinc-500/30 bg-zinc-500/12 text-zinc-700 dark:text-zinc-300"
  }
};
