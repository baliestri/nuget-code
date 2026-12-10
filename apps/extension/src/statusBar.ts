import type { BackendState } from "@nuget-code/backend-client";
import { OperationSteps, type OperationStep } from "@nuget-code/protocol";
import type { ActiveOperation } from "./operationTracker";

export type SolutionState = { kind: "none" } | { kind: "opening" } | { kind: "open"; name: string };

export const Commands = {
  open: "nuget.open",
  selectSolution: "nuget.selectSolution",
  restore: "nuget.restore",
  cancelOperation: "nuget.cancelOperation",
  restartBackend: "nuget.restartBackend",
  showLog: "nuget.showLog",
  clearCredentials: "nuget.clearCredentials",
  openConsole: "nuget.openConsole"
} as const;

export const TOOLTIP_COMMANDS: readonly string[] = [
  Commands.open,
  Commands.selectSolution,
  Commands.restore,
  Commands.cancelOperation,
  Commands.restartBackend,
  Commands.showLog,
  Commands.openConsole
];

const STEP_STATUS: Record<OperationStep, string> = {
  [OperationSteps.planning]: "planning…",
  [OperationSteps.editing]: "editing project files…",
  [OperationSteps.evaluating]: "evaluating projects…",
  [OperationSteps.restoring]: "restoring packages…",
  [OperationSteps.done]: "finishing…"
};

const STEP_DETAIL: Record<OperationStep, string> = {
  [OperationSteps.planning]: "Planning the change…",
  [OperationSteps.editing]: "Editing project files…",
  [OperationSteps.evaluating]: "Evaluating projects…",
  [OperationSteps.restoring]: "Restoring packages…",
  [OperationSteps.done]: "Finishing…"
};

export interface StatusText {
  text: string;
  tooltip: string;
  command: string;
  /** The item is drawn as an error: the backend is not running. */
  error: boolean;
}

export interface StatusBarState {
  extensionVersion: string;
  backend: BackendState;
  sdkVersion?: string;
  solution: SolutionState;
  consoleEnabled: boolean;
  operation?: ActiveOperation;
}

/**
 * What the status bar item shows for a state of the backend, of the solution and of any active operation.
 * The text says the state of the backend whenever it is not simply running, or the step of the operation
 * that is running; clicking the item always stays predictable (never cancels accidentally).
 */
export function statusText(backend: BackendState, solution: SolutionState, operation?: ActiveOperation): StatusText {
  if (backend === "stopped") {
    return {
      text: "$(error) NuGet: stopped",
      tooltip: "The NuGet backend is stopped. Click to restart it.",
      command: Commands.restartBackend,
      error: true
    };
  }

  if (backend === "starting") {
    return {
      text: "$(sync~spin) NuGet: starting…",
      tooltip: "The NuGet backend is starting.",
      command: Commands.open,
      error: false
    };
  }

  if (solution.kind === "opening") {
    return {
      text: "$(sync~spin) NuGet: opening…",
      tooltip: "The NuGet backend is running and is opening the solution.",
      command: Commands.open,
      error: false
    };
  }

  if (operation !== undefined) {
    if (operation.cancelling) {
      return {
        text: "$(sync~spin) NuGet: cancelling…",
        tooltip: "Cancelling the running operation…",
        command: Commands.open,
        error: false
      };
    }

    const stepText = operation.step === undefined ? `${operation.title.toLowerCase()}…` : STEP_STATUS[operation.step];
    const detail =
      operation.step === undefined ? `${operation.title}…` : `${operation.title}: ${STEP_DETAIL[operation.step]}`;
    return {
      text: `$(sync~spin) NuGet: ${stepText}`,
      tooltip: detail,
      command: Commands.open,
      error: false
    };
  }

  // With a solution open the item leads to the view; with none, the text itself says what a click does.
  return solution.kind === "open"
    ? {
        text: `$(package) ${solution.name}`,
        tooltip: "The NuGet backend is running. Click to open the package manager.",
        command: Commands.open,
        error: false
      }
    : {
        text: "$(package) NuGet: select a solution",
        tooltip: "The NuGet backend is running, with no solution selected. Click to select one.",
        command: Commands.selectSolution,
        error: false
      };
}

/**
 * Interactive Markdown tooltip shown on hover over the status bar item (modelled on the oxc extension):
 * extension version, active operation with Cancel action, backend/SDK status, and quick commands.
 */
export function statusTooltipMarkdown(state: StatusBarState): string {
  const sections: string[][] = [];

  sections.push([`NuGet Manager v${state.extensionVersion}`]);

  if (state.backend === "ready" && state.operation !== undefined) {
    const op = state.operation;
    const opSection: string[] = [];
    if (op.cancelling) {
      opSection.push("**$(sync~spin) Cancelling operation…**");
    } else {
      const heading = op.step === undefined ? `${op.title}…` : `${op.title}: ${STEP_DETAIL[op.step]}`;
      opSection.push(`**$(sync~spin) ${heading}**`);
      if (op.cancellable) {
        opSection.push(`[$(stop-circle) Cancel Operation](command:${Commands.cancelOperation})`);
      }
    }

    sections.push(opSection);
  }

  const backendLines: string[] = [];
  if (state.backend === "stopped") {
    backendLines.push("**$(error) Backend is stopped**");
  } else if (state.backend === "starting") {
    backendLines.push("**$(sync~spin) Backend is starting…**");
  } else {
    const sdkLabel = state.sdkVersion === undefined ? "no .NET SDK" : `.NET SDK ${state.sdkVersion}`;
    const solutionSuffix =
      state.solution.kind === "open"
        ? ` · \`${escapeInlineCode(state.solution.name)}\``
        : state.solution.kind === "opening"
          ? " · opening solution…"
          : "";
    backendLines.push(`**Backend is running** (${sdkLabel})${solutionSuffix}`);
  }

  backendLines.push(`[$(package) Open NuGet View](command:${Commands.open})`);
  if (state.backend === "ready") {
    if (state.solution.kind === "open" && state.operation === undefined) {
      backendLines.push(`[$(cloud-download) Restore Solution](command:${Commands.restore})`);
    }

    backendLines.push(`[$(list-selection) Select Solution](command:${Commands.selectSolution})`);
    if (state.solution.kind === "open" && state.consoleEnabled) {
      backendLines.push(`[$(terminal) Open Package Manager Console](command:${Commands.openConsole})`);
    }
  }

  sections.push(backendLines);

  sections.push([
    `[$(output) Open Output](command:${Commands.showLog})`,
    `[$(refresh) Restart Backend](command:${Commands.restartBackend})`
  ]);

  return sections.map((lines) => lines.join("\n\n")).join("\n\n---\n\n");
}

function escapeInlineCode(value: string): string {
  return value.replaceAll("`", "'");
}

/** What the status bar needs from a VS Code status bar item. */
export interface StatusItem {
  text: string;
  tooltip: unknown;
  command: unknown;
  backgroundColor: unknown;
  show(): void;
}

export type TooltipFactory = (markdown: string, enabledCommands: readonly string[]) => unknown;

export class StatusBar {
  /** `errorBackground` is the editor's colour for a status bar item that reports an error. */
  constructor(
    private readonly item: StatusItem,
    private readonly errorBackground: unknown,
    private readonly createTooltip: TooltipFactory = (markdown) => markdown
  ) {}

  update(state: StatusBarState): void {
    const status = statusText(state.backend, state.solution, state.operation);
    this.item.text = status.text;
    this.item.tooltip = this.createTooltip(statusTooltipMarkdown(state), TOOLTIP_COMMANDS);
    this.item.command = status.command;
    this.item.backgroundColor = status.error ? this.errorBackground : undefined;
    this.item.show();
  }
}
