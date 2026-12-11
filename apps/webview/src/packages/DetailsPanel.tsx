import { UpdatePolicies, type AdvisoryInfo, type ProjectInfo } from "@nuget-code/protocol";
import { useState, type ReactNode } from "react";
import { Placeholder } from "../app/Placeholder";
import { useBridge } from "../bridge/BridgeContext";
import { projectIconUrl } from "../lib/assets";
import { Collapsible } from "../ui/Collapsible";
import { IconButton } from "../ui/IconButton";
import { LinkButton } from "../ui/LinkButton";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import type { PackageRow, TransitiveRow } from "./model";
import { PackageIcon } from "./PackageIcon";
import { projectActions } from "./projectActions";
import { useDetails } from "./queries";
import { highestSeverity, isSevere } from "./vulnerabilities";

interface DetailsPanelProps {
  id: string;
  /** The package as installed in the target; absent when no project of the target has it. */
  row: PackageRow | undefined;
  /** The package as the projects of the target have it without referencing it; absent when none does. */
  transitive?: TransitiveRow | undefined;
  /** The known vulnerabilities of the versions the target has, worst first; empty when there are none. */
  advisories: readonly AdvisoryInfo[];
  /** The projects of the target. */
  projects: readonly ProjectInfo[];
  feed: string | null;
  prerelease: boolean;
  /** An operation is running: nothing can be started. */
  busy: boolean;
  /** Which of the two sections are open. Kept by the tab, so it holds from one package to the next. */
  expanded: { info: boolean; dependencies: boolean };
  onExpanded(expanded: { info: boolean; dependencies: boolean }): void;
  onInstall(projects: readonly string[], version: string): void;
  onUpdate(projects: readonly string[], version: string): void;
  onRemove(projects: readonly string[]): void;
  /** Number of packages in this row's update group that have an eligible update. */
  groupOutdatedCount?: number | undefined;
  onUpdateGroup?: ((group: string) => void) | undefined;
}

/** What is known about one package, and what can be done with it in each project of the target. */
export function DetailsPanel(props: DetailsPanelProps): ReactNode {
  const bridge = useBridge();
  const details = useDetails(props.id, props.feed, props.prerelease);
  const [chosen, setChosen] = useState<string>();
  const versions = details.data?.versions ?? [];
  // The newest version, until the user picks another one.
  const version = chosen !== undefined && versions.includes(chosen) ? chosen : versions[0];
  const actions = projectActions(props.row, props.projects, version, props.transitive);
  const open = (url: string): void => void bridge.host("openExternal", { url }).catch(() => {});
  const worst = highestSeverity(props.advisories);
  const severe = worst !== undefined && isSevere(worst);

  const toInstall = actions.filter((action) => action.canInstall).map((action) => action.path);
  const toUpdate = actions.filter((action) => action.canUpdate).map((action) => action.path);
  const toRemove = actions.filter((action) => action.canRemove).map((action) => action.path);
  const row = props.row;
  const hasMetadata =
    row !== undefined &&
    (row.policy !== UpdatePolicies.all || row.minAge > 0 || row.group !== undefined || row.note !== undefined);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
      <header className="flex items-center gap-2">
        <PackageIcon url={details.data?.iconUrl} />
        <h2 className="min-w-0 truncate font-semibold">{details.data?.id ?? props.id}</h2>
        {details.isFetching ? <Spinner label="Loading the package details" /> : null}
      </header>

      {details.isError ? <p className="text-error">The details could not be loaded. {details.error.message}</p> : null}
      {details.data !== undefined && versions.length === 0 ? (
        <p className="text-muted">No enabled feed has this package, so its versions are not known.</p>
      ) : null}
      {details.data?.failures.map((failure) => (
        <p key={failure.feed} className="text-warning">
          {failure.feed}: {failure.message}
        </p>
      ))}

      <div className="flex items-center gap-2">
        <span className="font-semibold">Version</span>
        <Select
          label="Version"
          value={version ?? ""}
          disabled={versions.length === 0}
          onChange={setChosen}
          options={versions.map((item) => {
            // Marked, not hidden: a version with known vulnerabilities can still be chosen.
            const known = details.data?.vulnerableVersions.find((entry) => entry.version === item);
            return { value: item, label: known === undefined ? item : `${item} — vulnerable (${known.severity})` };
          })}
          className="flex-1"
        />
        <IconButton
          icon="add"
          label="Install in every project that does not have it"
          disabled={props.busy || toInstall.length === 0}
          onClick={() => props.onInstall(toInstall, version!)}
        />
        <IconButton
          icon="arrow-circle-up"
          label="Change to this version in every project that has it"
          disabled={props.busy || toUpdate.length === 0}
          onClick={() => props.onUpdate(toUpdate, version!)}
        />
        <IconButton
          icon="trash"
          label="Remove from every project"
          disabled={props.busy || toRemove.length === 0}
          onClick={() => props.onRemove(toRemove)}
        />
      </div>

      {hasMetadata ? (
        <section aria-label="Update policy" className="bg-surface flex flex-col gap-0.5 rounded px-2 py-1.5">
          {row.policy === UpdatePolicies.none ? (
            <p className="text-muted">
              Update suggestions are hidden (UpdatePolicy=&quot;None&quot;). Manual updates still work.
            </p>
          ) : row.policy === UpdatePolicies.minor ? (
            <p className="text-muted">Only minor and patch updates are suggested (UpdatePolicy=&quot;Minor&quot;).</p>
          ) : row.policy === UpdatePolicies.patch ? (
            <p className="text-muted">Only patch updates are suggested (UpdatePolicy=&quot;Patch&quot;).</p>
          ) : null}
          {row.minAge > 0 ? (
            <p className="text-muted">
              Only versions published at least {row.minAge} {row.minAge === 1 ? "day" : "days"} ago are suggested
              (UpdateMinAge=&quot;{row.minAge}&quot;).
            </p>
          ) : null}
          {row.group === undefined ? null : (
            <p className="text-muted flex flex-wrap items-center gap-2">
              <span>Update group: {row.group}</span>
              {(props.groupOutdatedCount ?? 0) > 0 && props.onUpdateGroup !== undefined ? (
                <LinkButton onClick={() => props.onUpdateGroup!(row.group!)}>
                  Update group ({props.groupOutdatedCount} {props.groupOutdatedCount === 1 ? "package" : "packages"})
                </LinkButton>
              ) : null}
            </p>
          )}
          {row.note === undefined ? null : <p className="text-muted">Note: {row.note}</p>}
        </section>
      ) : null}

      {props.advisories.length === 0 ? null : (
        <section aria-label="Vulnerabilities" className="flex flex-col gap-1">
          <h3 className={`flex items-center gap-1 font-semibold ${severe ? "text-error" : "text-warning"}`}>
            <i className="codicon codicon-shield" aria-hidden="true" />
            Known vulnerabilities of what is installed
          </h3>
          <ul className="flex flex-col gap-0.5 pl-5">
            {props.advisories.map((advisory) => (
              <li key={advisory.url} className="flex min-w-0 items-baseline gap-2">
                <span className={`shrink-0 ${isSevere(advisory.severity) ? "text-error" : "text-warning"}`}>
                  {advisory.severity}
                </span>
                <LinkButton onClick={() => open(advisory.url)}>{advisory.url}</LinkButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      {details.data === undefined ? null : (
        <>
          <Collapsible
            title="Info"
            summary={details.data.description}
            open={props.expanded.info}
            onToggle={(info) => props.onExpanded({ ...props.expanded, info })}
          >
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {details.data.description === undefined ? null : (
                <>
                  <dt className="text-muted">Description</dt>
                  <dd>{details.data.description}</dd>
                </>
              )}
              {details.data.authors === undefined ? null : (
                <>
                  <dt className="text-muted">Authors</dt>
                  <dd>{details.data.authors}</dd>
                </>
              )}
              {details.data.license === undefined && details.data.licenseUrl === undefined ? null : (
                <>
                  <dt className="text-muted">License</dt>
                  <dd>
                    {details.data.licenseUrl === undefined ? (
                      details.data.license
                    ) : (
                      <LinkButton onClick={() => open(details.data.licenseUrl!)}>
                        {details.data.license ?? details.data.licenseUrl}
                      </LinkButton>
                    )}
                  </dd>
                </>
              )}
              {details.data.projectUrl === undefined ? null : (
                <>
                  <dt className="text-muted">Project</dt>
                  <dd>
                    <LinkButton onClick={() => open(details.data.projectUrl!)}>{details.data.projectUrl}</LinkButton>
                  </dd>
                </>
              )}
              {details.data.feed === undefined ? null : (
                <>
                  <dt className="text-muted">Feed</dt>
                  <dd>{details.data.feed}</dd>
                </>
              )}
            </dl>
          </Collapsible>
          <Collapsible
            title="Frameworks and Dependencies"
            summary={details.data.dependencyGroups.map((group) => group.framework).join(", ")}
            open={props.expanded.dependencies}
            onToggle={(dependencies) => props.onExpanded({ ...props.expanded, dependencies })}
          >
            {details.data.dependencyGroups.length === 0 ? (
              <p className="text-muted">No dependencies are declared.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {details.data.dependencyGroups.map((group) => (
                  <li key={group.framework}>
                    <span className="font-semibold">{group.framework}</span>
                    {group.dependencies.length === 0 ? (
                      <span className="text-muted"> — no dependencies</span>
                    ) : (
                      <ul className="pl-4">
                        {group.dependencies.map((dependency) => (
                          <li key={dependency.id}>
                            {dependency.id} <span className="text-muted">{dependency.range}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Collapsible>
        </>
      )}

      <ul aria-label="Projects" className="flex flex-col">
        {actions.map((action) => {
          const icon = projectIconUrl(action.path);
          return (
            <li key={action.path} className="hover:bg-hover flex items-center gap-2 rounded px-1 py-0.5">
              {icon === undefined ? (
                <i className="codicon codicon-file-code text-muted" aria-hidden="true" />
              ) : (
                <img src={icon} alt="" width={16} height={16} className="h-4 w-4 shrink-0" />
              )}
              <span className="min-w-0 flex-1 truncate">
                {action.name}
                {action.transitive === undefined || action.transitive.via.length === 0 ? null : (
                  <span className="text-muted"> via {action.transitive.via.join(", ")}</span>
                )}
              </span>
              {action.installed === undefined ? null : <span className="text-muted shrink-0">{action.installed}</span>}
              {action.transitive === undefined ? null : (
                // In parentheses, as in the list: the project has it, but does not reference it.
                <span className="text-muted shrink-0">({action.transitive.version})</span>
              )}
              {action.installed === undefined ? (
                <IconButton
                  icon="add"
                  label={`Install in ${action.name}`}
                  disabled={props.busy || !action.canInstall}
                  onClick={() => props.onInstall([action.path], version!)}
                />
              ) : (
                <>
                  <IconButton
                    icon="arrow-circle-up"
                    label={`Change to this version in ${action.name}`}
                    disabled={props.busy || !action.canUpdate}
                    onClick={() => props.onUpdate([action.path], version!)}
                  />
                  <IconButton
                    icon="trash"
                    label={`Remove from ${action.name}`}
                    disabled={props.busy || !action.canRemove}
                    onClick={() => props.onRemove([action.path])}
                  />
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** What the details side shows when no package is selected. */
export function NoSelection(): ReactNode {
  return <Placeholder title="No package selected">Select a package from the list to see details</Placeholder>;
}
