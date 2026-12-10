import * as vscode from "vscode";
import type { BackendSession } from "./backendSession";
import type { CredentialStore } from "./credentialStore";
import type { LogChannel } from "./logChannel";
import type { OperationTracker } from "./operationTracker";
import { summarizeRestore } from "./restoreSummary";
import { Commands } from "./statusBar";

/** `NuGet: Restore`: restores the open solution, reporting progress in the status bar. */
export async function restoreCommand(
  session: BackendSession,
  log: LogChannel,
  tracker: OperationTracker
): Promise<void> {
  if (session.state !== "ready" || session.solution.kind !== "open") {
    const choice = await vscode.window.showInformationMessage("NuGet: select a solution first.", "Select Solution");
    if (choice === "Select Solution") {
      await vscode.commands.executeCommand(Commands.selectSolution);
    }

    return;
  }

  try {
    const result = await tracker.track("Restoring", true, () => session.api.restore({ force: false }));
    const summary = summarizeRestore(result);
    if (summary.kind === "succeeded") {
      vscode.window.setStatusBarMessage("NuGet: restore finished", 4000);
    } else if (summary.kind === "failed") {
      await offerLog(log, `NuGet: ${summary.failed} of ${summary.total} projects failed to restore.`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.host("error", `Restore failed: ${message}`);
    await offerLog(log, `NuGet: the restore could not run. ${message}`);
  }
}

/** `NuGet: Cancel Operation`: asks the backend to cancel the operation that is running. */
export async function cancelOperationCommand(
  session: BackendSession,
  log: LogChannel,
  tracker: OperationTracker
): Promise<void> {
  if (session.state !== "ready" || tracker.current?.cancellable !== true) {
    return;
  }

  tracker.markCancelling();
  try {
    await session.api.cancelOperation();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.host("error", `Could not cancel the operation: ${message}`);
  }
}

/** `NuGet: Clear Saved Credentials`: forgets them here and lets the backend ask again. */
export async function clearCredentialsCommand(session: BackendSession, credentials: CredentialStore): Promise<void> {
  await credentials.clear();
  if (session.state === "ready") {
    await session.api.resetCredentials({});
  }

  await vscode.window.showInformationMessage("NuGet: the saved credentials were cleared.");
}

async function offerLog(log: LogChannel, message: string): Promise<void> {
  const choice = await vscode.window.showErrorMessage(message, "Show Log");
  if (choice === "Show Log") {
    log.show();
  }
}
