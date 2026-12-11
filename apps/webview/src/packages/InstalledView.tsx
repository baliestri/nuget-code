import { UpdatePolicies } from "@nuget-code/protocol";
import type { ReactNode } from "react";
import { Placeholder } from "../app/Placeholder";
import { Button } from "../ui/Button";
import type { PackageRow, TransitiveRow } from "./model";
import { PackageGroup, PackageLine } from "./PackageList";

interface InstalledViewProps {
  /** The installed packages of the target, already filtered and ordered. */
  rows: readonly PackageRow[];
  /** The packages the target has without referencing them, already filtered and ordered. */
  transitive: readonly TransitiveRow[];
  /** The newest versions of the transitive packages are still being asked for. */
  transitiveLoading: boolean;
  /** The name of the target, as the group titles say it: "Solution" or a project. */
  targetName: string;
  loading: boolean;
  updatesLoading: boolean;
  selectedId: string | undefined;
  onSelect(id: string): void;
  /** Asks for the menu of a package, at a place in the window. */
  onMenu(id: string, at: { x: number; y: number }): void;
  /** The ids ticked in the update group. */
  checked: ReadonlySet<string>;
  onCheck(ids: ReadonlySet<string>): void;
  onUpdate(): void;
  /** An operation is running: nothing can be started. */
  busy: boolean;
  iconOf(id: string): string | undefined;
  /** What to say about the known vulnerabilities of a package in the given versions; undefined when it has none. */
  shieldOf(id: string, versions: readonly string[]): { label: string; severe: boolean } | undefined;
}

/** The versions of a package that are on disk in the target: what the last restore resolved. */
const resolvedOf = (row: PackageRow): string[] =>
  row.projects.flatMap((use) => (use.resolved === undefined ? [] : [use.resolved]));

function reasonNotRestored(row: PackageRow): string {
  const projects = row.projects.filter((use) => !use.restored).map((use) => use.name);
  return `Not restored in ${projects.join(", ")}. Run Restore, or see the Log for why the last restore failed.`;
}

function policyHintOf(row: PackageRow): string | undefined {
  const parts: string[] = [];
  if (row.policy === UpdatePolicies.none) {
    parts.push('Update suggestions are hidden (UpdatePolicy="None"). Manual updates still work.');
  } else if (row.policy === UpdatePolicies.minor) {
    parts.push('Only minor and patch updates are suggested (UpdatePolicy="Minor").');
  } else if (row.policy === UpdatePolicies.patch) {
    parts.push('Only patch updates are suggested (UpdatePolicy="Patch").');
  }

  if (row.minAge > 0) {
    parts.push(`Minimum release age: ${row.minAge}d.`);
  }

  if (row.group !== undefined) {
    parts.push(`Group: ${row.group}.`);
  }

  if (row.note !== undefined) {
    parts.push(`Note: ${row.note}`);
  }

  return parts.length === 0 ? undefined : parts.join(" ");
}

/** The Installed list: the packages that have a newer version, to tick and update, then every package. */
export function InstalledView(props: InstalledViewProps): ReactNode {
  const { rows, checked } = props;
  if (props.loading) {
    return <Placeholder title="Loading the installed packages…" />;
  }

  // The selection is a package id as some list wrote it; ids differ in case from one list to another.
  const isSelected = (id: string): boolean => props.selectedId?.toLowerCase() === id.toLowerCase();
  const outdated = rows.filter((row) => row.hasUpdate);
  const tickedCount = outdated.filter((row) => checked.has(row.id)).length;
  const toggle = (id: string, on: boolean): void => {
    const next = new Set(checked);
    if (on) {
      next.add(id);
    } else {
      next.delete(id);
    }

    props.onCheck(next);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pt-1">
      {outdated.length === 0 ? null : (
        <PackageGroup
          title={`Packages to Update in ${props.targetName}: ${outdated.length}`}
          loading={props.updatesLoading}
          selectAll={{
            checked: tickedCount === outdated.length,
            indeterminate: tickedCount > 0 && tickedCount < outdated.length,
            disabled: props.busy,
            onChange: (on) => props.onCheck(new Set(on ? outdated.map((row) => row.id) : []))
          }}
          action={
            <Button onClick={props.onUpdate} disabled={props.busy || tickedCount === 0}>
              Update
            </Button>
          }
        >
          {outdated.map((row) => (
            <PackageLine
              key={row.id}
              id={row.id}
              versions={row.versions.join(", ")}
              latest={row.latest}
              iconUrl={props.iconOf(row.id)}
              selected={isSelected(row.id)}
              onSelect={() => props.onSelect(row.id)}
              onMenu={(at) => props.onMenu(row.id, at)}
              check={{ checked: checked.has(row.id), disabled: props.busy, onChange: (on) => toggle(row.id, on) }}
              policyHint={policyHintOf(row)}
              shield={props.shieldOf(row.id, resolvedOf(row))}
            />
          ))}
        </PackageGroup>
      )}
      <PackageGroup title={`Installed Packages in ${props.targetName}: ${rows.length}`} loading={props.updatesLoading}>
        {rows.map((row) => (
          <PackageLine
            key={row.id}
            id={row.id}
            versions={row.versions.join(", ")}
            latest={row.hasUpdate ? row.latest : undefined}
            iconUrl={props.iconOf(row.id)}
            selected={isSelected(row.id)}
            onSelect={() => props.onSelect(row.id)}
            onMenu={(at) => props.onMenu(row.id, at)}
            dimmed={row.implicit}
            policyHint={policyHintOf(row)}
            warning={row.restored || row.implicit ? undefined : reasonNotRestored(row)}
            shield={props.shieldOf(row.id, resolvedOf(row))}
          />
        ))}
      </PackageGroup>
      {props.transitive.length === 0 ? null : (
        <PackageGroup
          title={`Implicitly Installed Packages in ${props.targetName}: ${props.transitive.length}`}
          loading={props.transitiveLoading}
        >
          {props.transitive.map((row) => (
            <PackageLine
              key={row.id}
              id={row.id}
              // In parentheses: the target has the package, but no project references it.
              versions={`(${row.versions.join(", ")})`}
              latest={row.latest}
              selected={isSelected(row.id)}
              onSelect={() => props.onSelect(row.id)}
              onMenu={(at) => props.onMenu(row.id, at)}
              shield={props.shieldOf(row.id, row.versions)}
            />
          ))}
        </PackageGroup>
      )}
    </div>
  );
}
