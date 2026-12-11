import {
  PackageChangeKinds,
  UpdatePolicies,
  type PackageChangeParams,
  type PackagesInstalledResult,
  type PackagesUpdatesResult,
  type ProjectInfo,
  type UpdatePolicy
} from "@nuget-code/protocol";
import { compareVersionTexts, isNewer, isPrerelease, lineKey, newestVersion, parseVersion } from "../lib/nugetVersion";

/** One project's use of a package. */
export interface PackageUse {
  path: string;
  name: string;
  /** The version the project asks for, as written: a version, a range or a floating version. */
  requested?: string;
  /** The version the last restore resolved. */
  resolved?: string;
  restored: boolean;
  implicit: boolean;
  policy: UpdatePolicy;
  note?: string;
  minAge: number;
  group?: string;
  /** The eligible update target for this specific project use, honoring its policy and minimum release age. */
  candidate?: string;
}

/** One line of the installed list: a package, across the projects of the target that use it. */
export interface PackageRow {
  id: string;
  /** The versions in use, oldest first, without repetition. */
  versions: readonly string[];
  projects: readonly PackageUse[];
  /** Added by the SDK in every project that has it: there is no declaration to change. */
  implicit: boolean;
  restored: boolean;
  /** The newest eligible update version across the projects of this row. */
  latest?: string;
  hasUpdate: boolean;
  /** Most restrictive policy among non-implicit uses of this row. */
  policy: UpdatePolicy;
  /** Combined distinct update notes across non-implicit uses of this row. */
  note?: string;
  /** Largest minimum release age (in days) among non-implicit uses of this row. */
  minAge: number;
  /** Update group declared on non-implicit uses of this row. */
  group?: string;
}

export interface RowsInput {
  installed: PackagesInstalledResult;
  projects: readonly ProjectInfo[];
  /** A project path, or `null` for the whole solution. */
  target: string | null;
  updates?: PackagesUpdatesResult | undefined;
  /** A feed name, or `null` for every feed. */
  feed: string | null;
  prerelease: boolean;
}

const sameText = (left: string, right: string): boolean => left.toLowerCase() === right.toLowerCase();

const policyRank = (policy: UpdatePolicy): number => {
  switch (policy) {
    case UpdatePolicies.none:
      return 3;
    case UpdatePolicies.patch:
      return 2;
    case UpdatePolicies.minor:
      return 1;
    default:
      return 0;
  }
};

function mostRestrictivePolicy(uses: readonly PackageUse[]): UpdatePolicy {
  let best: UpdatePolicy = UpdatePolicies.all;
  let bestRank = 0;
  for (const use of uses) {
    if (use.implicit) {
      continue;
    }

    const rank = policyRank(use.policy);
    if (rank > bestRank) {
      best = use.policy;
      bestRank = rank;
    }
  }

  return best;
}

/** The installed packages of the target, one row per package id. */
export function buildRows(input: RowsInput): PackageRow[] {
  const byId = new Map<string, { id: string; uses: PackageUse[] }>();
  for (const project of input.installed.projects) {
    if (input.target !== null && !sameText(project.projectPath, input.target)) {
      continue;
    }

    const name =
      input.projects.find((item) => sameText(item.path, project.projectPath))?.name ?? baseName(project.projectPath);
    for (const item of project.packages) {
      const key = item.id.toLowerCase();
      const entry = byId.get(key) ?? { id: item.id, uses: [] };
      byId.set(key, entry);
      const use: PackageUse = {
        path: project.projectPath,
        name,
        restored: item.restored,
        implicit: item.implicit,
        policy: item.updatePolicy ?? UpdatePolicies.all,
        minAge: item.updateMinAge ?? 0,
        ...(item.requestedVersion === undefined ? {} : { requested: item.requestedVersion }),
        ...(item.resolvedVersion === undefined ? {} : { resolved: item.resolvedVersion }),
        ...(item.updateNote === undefined ? {} : { note: item.updateNote }),
        ...(item.updateGroup === undefined ? {} : { group: item.updateGroup })
      };
      const candidate = candidateFor(use, item.id, input);
      if (candidate !== undefined) {
        use.candidate = candidate;
      }

      entry.uses.push(use);
    }
  }

  return [...byId.values()].map(({ id, uses }) => {
    const implicit = uses.every((use) => use.implicit);
    const explicitUses = uses.filter((use) => !use.implicit);
    const policy = mostRestrictivePolicy(uses);
    const candidates = explicitUses.flatMap((use) => (use.candidate === undefined ? [] : [use.candidate]));
    const latest =
      candidates.length > 0
        ? newestVersion(candidates)
        : policy === UpdatePolicies.none
          ? undefined
          : latestOf(id, input);
    const versions = [...new Set(uses.map(shownVersion).filter((version) => version !== undefined))].sort(
      compareVersionTexts
    );
    const notes = [...new Set(explicitUses.flatMap((use) => (use.note === undefined ? [] : [use.note])))];
    const note = notes.length === 0 ? undefined : notes.join(" · ");
    const minAge = explicitUses.reduce((max, use) => Math.max(max, use.minAge), 0);
    const group = explicitUses.find((use) => use.group !== undefined)?.group;
    return {
      id,
      versions,
      projects: uses,
      implicit,
      restored: uses.every((use) => use.restored),
      ...(latest === undefined ? {} : { latest }),
      hasUpdate: !implicit && candidates.length > 0,
      policy,
      ...(note === undefined ? {} : { note }),
      minAge,
      ...(group === undefined ? {} : { group })
    };
  });
}

/** What a project's line shows as its version: what was restored, else what the project asks for. */
export function shownVersion(use: PackageUse): string | undefined {
  return use.resolved ?? use.requested;
}

/**
 * The version a project is compared by: the resolved one, else the requested one when it is a plain
 * version. A range or floating version that was never restored cannot be compared.
 */
function comparableVersion(use: PackageUse): string | undefined {
  if (use.resolved !== undefined) {
    return use.resolved;
  }

  return use.requested !== undefined && parseVersion(use.requested) !== undefined ? use.requested : undefined;
}

function candidateFor(use: PackageUse, id: string, input: RowsInput): string | undefined {
  if (use.implicit || use.policy === UpdatePolicies.none) {
    return undefined;
  }

  const current = comparableVersion(use);
  if (current === undefined) {
    return undefined;
  }

  const known = input.updates?.packages.find((item) => sameText(item.id, id));
  if (known === undefined) {
    return undefined;
  }

  let pool: readonly { feed: string; version: string }[];
  if (use.policy === UpdatePolicies.all && use.minAge === 0) {
    pool = known.versions;
  } else {
    const line = use.policy === UpdatePolicies.all ? "*" : lineKey(use.policy, current);
    if (line === undefined) {
      return undefined;
    }

    pool = (known.lines ?? []).filter((entry) => entry.line === line && (entry.minAge ?? 0) === use.minAge);
  }

  const best = newestVersion(
    pool
      .filter((item) => input.feed === null || sameText(item.feed, input.feed))
      .map((item) => item.version)
      .filter((version) => input.prerelease || !isPrerelease(version))
  );
  return best !== undefined && isNewer(best, current) ? best : undefined;
}

function latestOf(id: string, input: RowsInput): string | undefined {
  const known = input.updates?.packages.find((item) => sameText(item.id, id));
  if (known === undefined) {
    return undefined;
  }

  return newestVersion(
    known.versions
      .filter((item) => input.feed === null || sameText(item.feed, input.feed))
      .map((item) => item.version)
      .filter((version) => input.prerelease || !isPrerelease(version))
  );
}

function baseName(path: string): string {
  const file = path.split(/[\\/]/).at(-1) ?? path;
  return file.replace(/\.[^.]+$/, "");
}

/** One project's having of a package it does not reference. */
export interface TransitiveUse {
  path: string;
  name: string;
  version: string;
  /** The packages the project references through which this one arrives. */
  via: readonly string[];
}

/** One line of the list of transitive packages: a package, across the projects of the target that have it. */
export interface TransitiveRow {
  id: string;
  /** The versions resolved, oldest first, without repetition. */
  versions: readonly string[];
  projects: readonly TransitiveUse[];
  /** The newest version on the feeds considered. */
  latest?: string;
  hasUpdate: boolean;
}

/**
 * The packages the projects of the target have without referencing them, one row per package id. `updates`
 * is the answer about the transitive packages, which is asked for apart from the one about the referenced.
 */
export function buildTransitiveRows(input: RowsInput): TransitiveRow[] {
  const found = new Map<string, { id: string; uses: TransitiveUse[] }>();
  for (const project of input.installed.projects) {
    if (input.target !== null && !sameText(project.projectPath, input.target)) {
      continue;
    }

    const name =
      input.projects.find((item) => sameText(item.path, project.projectPath))?.name ?? baseName(project.projectPath);
    for (const item of project.transitive) {
      const key = item.id.toLowerCase();
      const entry = found.get(key) ?? { id: item.id, uses: [] };
      found.set(key, entry);
      entry.uses.push({ path: project.projectPath, name, version: item.resolvedVersion, via: item.via });
    }
  }

  return [...found.values()].map(({ id, uses }) => {
    const latest = latestOf(id, input);
    return {
      id,
      versions: [...new Set(uses.map((use) => use.version))].sort(compareVersionTexts),
      projects: uses,
      ...(latest === undefined ? {} : { latest }),
      hasUpdate: latest !== undefined && uses.some((use) => isNewer(latest, use.version))
    };
  });
}

/** What the lists are ordered and filtered by; both kinds of row have it. */
interface Listed {
  id: string;
  hasUpdate: boolean;
}

const byId = (left: Listed, right: Listed): number => {
  const a = left.id.toLowerCase();
  const b = right.id.toLowerCase();
  return a < b ? -1 : a > b ? 1 : 0;
};

/**
 * Smart puts first the packages with known vulnerabilities, then the ones that have an update; both orders
 * are alphabetical within that. `vulnerable` says which packages have known vulnerabilities.
 */
export function sortRows<T extends Listed>(
  rows: readonly T[],
  mode: "smart" | "alphabetical",
  vulnerable: (row: T) => boolean = () => false
): T[] {
  // The lower the earlier: vulnerable, then with an update, then the rest.
  const rank = (row: T): number => (vulnerable(row) ? 0 : row.hasUpdate ? 1 : 2);
  return [...rows].sort((left, right) =>
    mode === "smart" && rank(left) !== rank(right) ? rank(left) - rank(right) : byId(left, right)
  );
}

export function filterRows<T extends Listed>(rows: readonly T[], query: string): T[] {
  const text = query.trim().toLowerCase();
  return text === "" ? [...rows] : rows.filter((row) => row.id.toLowerCase().includes(text));
}

/**
 * One update per distinct target version of each selected package, so projects on different version lines
 * or policies each move to their own eligible version.
 */
export function updateChanges(rows: readonly PackageRow[], selected: ReadonlySet<string>): PackageChangeParams[] {
  const changes: PackageChangeParams[] = [];
  for (const row of rows) {
    if (!selected.has(row.id) || row.implicit) {
      continue;
    }

    const byTarget = new Map<string, string[]>();
    for (const use of row.projects) {
      if (use.implicit || use.candidate === undefined) {
        continue;
      }

      const paths = byTarget.get(use.candidate) ?? [];
      paths.push(use.path);
      byTarget.set(use.candidate, paths);
    }

    for (const [version, projects] of byTarget) {
      changes.push({ kind: PackageChangeKinds.update, id: row.id, version, projects });
    }
  }

  return changes;
}

/** How many packages in `group` currently have an eligible update available. */
export function groupOutdatedCount(rows: readonly PackageRow[], group: string): number {
  return rows.filter((row) => row.group !== undefined && sameText(row.group, group) && row.hasUpdate).length;
}

/** All update changes for every outdated package belonging to `group`. */
export function groupUpdateChanges(rows: readonly PackageRow[], group: string): PackageChangeParams[] {
  const ids = new Set(
    rows.filter((row) => row.group !== undefined && sameText(row.group, group) && row.hasUpdate).map((row) => row.id)
  );
  return updateChanges(rows, ids);
}

export interface TargetOption {
  /** A project path, or `null` for the whole solution. */
  value: string | null;
  label: string;
  /** How many packages the project declares; absent for the solution. */
  count?: number;
  /** Why the project cannot be selected: it could not be evaluated. */
  error?: string;
}

/** The choices of the target selector: the solution, then each project with its package count. */
export function targetOptions(
  projects: readonly ProjectInfo[],
  installed: PackagesInstalledResult | undefined
): TargetOption[] {
  return [
    { value: null, label: "Solution" },
    ...projects.map((project) => {
      const packages = installed?.projects.find((item) => sameText(item.projectPath, project.path))?.packages ?? [];
      return {
        value: project.path,
        label: project.name,
        count: packages.filter((item) => !item.implicit).length,
        ...(project.error === undefined ? {} : { error: project.error })
      };
    })
  ];
}
