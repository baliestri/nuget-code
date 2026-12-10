import type { ReactNode } from "react";
import { useBridge } from "../bridge/BridgeContext";
import { summarizeResult, useOperation } from "../state/operation";
import { Banner } from "../ui/Banner";
import { IconButton } from "../ui/IconButton";
import { LinkButton } from "../ui/LinkButton";

/**
 * How the last operation ended, when there is something to say: it failed, a restore failed, a file could
 * not be written, or it was cancelled. A plain success says nothing; what a change did beyond what was asked
 * is a notification of the editor, not part of the view. Running progress and cancellation live in the
 * editor's status bar.
 */
export function ResultBanner(): ReactNode {
  const bridge = useBridge();
  const { last, dismiss } = useOperation();
  if (last === undefined) {
    return null;
  }

  const showLog = <LinkButton onClick={() => void bridge.host("showLog", {}).catch(() => {})}>Show Log</LinkButton>;
  const close = <IconButton icon="close" label="Dismiss" onClick={dismiss} />;

  if (last.error !== undefined) {
    return (
      <Banner
        kind="error"
        actions={
          <>
            {showLog}
            {close}
          </>
        }
      >
        {last.title} could not run. {last.error.message}
      </Banner>
    );
  }

  const summary = last.result === undefined ? undefined : summarizeResult(last.result);
  const editErrors = last.result?.projects.flatMap((project) => project.editErrors) ?? [];
  const lines: string[] = [];
  if (summary !== undefined && summary.failed > 0) {
    lines.push(`Restore failed for ${summary.failed} of ${summary.total} projects. The edits were kept.`);
  }

  if (summary?.cancelled === true) {
    lines.push("The operation was cancelled. Files that were already edited stay edited.");
  }

  for (const error of editErrors) {
    lines.push(`Could not write ${error}`);
  }

  if (lines.length === 0) {
    return null;
  }

  const failed = summary !== undefined && (summary.failed > 0 || editErrors.length > 0);
  return (
    <Banner
      kind={failed ? "error" : "warning"}
      actions={
        <>
          {failed ? showLog : null}
          {close}
        </>
      }
    >
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Banner>
  );
}
