import { describe, expect, it } from "vitest";
import {
  Commands,
  StatusBar,
  statusText,
  statusTooltipMarkdown,
  TOOLTIP_COMMANDS,
  type StatusBarState,
  type StatusItem
} from "./statusBar";

describe("statusText", () => {
  it("a stopped backend says so as an error and restarts on click, whatever the solution or operation", () => {
    const status = statusText(
      "stopped",
      { kind: "open", name: "Sample.slnx" },
      { title: "Update", step: "restoring", cancellable: true, cancelling: false }
    );

    expect(status.text).toBe("$(error) NuGet: stopped");
    expect(status.command).toBe(Commands.restartBackend);
    expect(status.error).toBe(true);
  });

  it("a starting backend spins and says it is starting", () => {
    const status = statusText("starting", { kind: "none" });

    expect(status.text).toBe("$(sync~spin) NuGet: starting…");
    expect(status.error).toBe(false);
  });

  it("a solution being opened spins and says it is opening", () => {
    expect(statusText("ready", { kind: "opening" }).text).toBe("$(sync~spin) NuGet: opening…");
  });

  it("an open solution shows its file name, and the tooltip says the backend is running", () => {
    const status = statusText("ready", { kind: "open", name: "Sample.slnx" });

    expect(status.text).toBe("$(package) Sample.slnx");
    expect(status.tooltip).toContain("running");
    expect(status.command).toBe(Commands.open);
    expect(status.error).toBe(false);
  });

  it("while it starts or opens, a click opens the view", () => {
    expect(statusText("starting", { kind: "none" }).command).toBe(Commands.open);
    expect(statusText("ready", { kind: "opening" }).command).toBe(Commands.open);
  });

  it("no solution asks for one", () => {
    const status = statusText("ready", { kind: "none" });

    expect(status.text).toBe("$(package) NuGet: select a solution");
    expect(status.command).toBe(Commands.selectSolution);
  });

  it("a running operation spins with its title before the first step and updates with each step", () => {
    const started = statusText(
      "ready",
      { kind: "open", name: "Sample.slnx" },
      { title: "Updating", cancellable: true, cancelling: false }
    );
    expect(started.text).toBe("$(sync~spin) NuGet: updating…");
    expect(started.command).toBe(Commands.open);
    expect(started.error).toBe(false);

    const restoring = statusText(
      "ready",
      { kind: "open", name: "Sample.slnx" },
      { title: "Updating", step: "restoring", cancellable: true, cancelling: false }
    );
    expect(restoring.text).toBe("$(sync~spin) NuGet: restoring packages…");
    expect(restoring.command).toBe(Commands.open);
  });

  it("a cancelling operation says it is cancelling", () => {
    const status = statusText(
      "ready",
      { kind: "open", name: "Sample.slnx" },
      { title: "Restore", step: "restoring", cancellable: true, cancelling: true }
    );

    expect(status.text).toBe("$(sync~spin) NuGet: cancelling…");
    expect(status.command).toBe(Commands.open);
  });

  it("non-cancellable operations show their title in the status bar", () => {
    const status = statusText(
      "ready",
      { kind: "none" },
      { title: "Clearing caches", cancellable: false, cancelling: false }
    );

    expect(status.text).toBe("$(sync~spin) NuGet: clearing caches…");
    expect(status.command).toBe(Commands.open);
  });
});

describe("statusTooltipMarkdown", () => {
  const base: StatusBarState = {
    extensionVersion: "3.1.1",
    backend: "ready",
    sdkVersion: "10.0.403",
    solution: { kind: "open", name: "Sample.slnx" },
    consoleEnabled: true
  };

  it("shows version, backend status, SDK, solution and quick commands when idle", () => {
    const md = statusTooltipMarkdown(base);

    expect(md).toContain("NuGet Manager v3.1.1");
    expect(md).toContain("**Backend is running** (.NET SDK 10.0.403) · `Sample.slnx`");
    expect(md).toContain(`command:${Commands.open}`);
    expect(md).toContain(`command:${Commands.restore}`);
    expect(md).toContain(`command:${Commands.selectSolution}`);
    expect(md).toContain(`command:${Commands.openConsole}`);
    expect(md).toContain(`command:${Commands.showLog}`);
    expect(md).toContain(`command:${Commands.restartBackend}`);
    expect(md).not.toContain(`command:${Commands.cancelOperation}`);
  });

  it("shows active operation and Cancel Operation link while a cancellable operation runs", () => {
    const md = statusTooltipMarkdown({
      ...base,
      operation: { title: "Update", step: "restoring", cancellable: true, cancelling: false }
    });

    expect(md).toContain("**$(sync~spin) Update: Restoring packages…**");
    expect(md).toContain(`[$(stop-circle) Cancel Operation](command:${Commands.cancelOperation})`);
    expect(md).not.toContain(`command:${Commands.restore}`);
  });

  it("hides Cancel Operation when the operation is non-cancellable or already cancelling", () => {
    const clearing = statusTooltipMarkdown({
      ...base,
      operation: { title: "Clearing caches", cancellable: false, cancelling: false }
    });
    expect(clearing).toContain("**$(sync~spin) Clearing caches…**");
    expect(clearing).not.toContain(`command:${Commands.cancelOperation}`);

    const cancelling = statusTooltipMarkdown({
      ...base,
      operation: { title: "Restoring", step: "restoring", cancellable: true, cancelling: true }
    });
    expect(cancelling).toContain("**$(sync~spin) Cancelling operation…**");
    expect(cancelling).not.toContain(`command:${Commands.cancelOperation}`);
  });

  it("omits Package Manager Console when disabled and notes missing SDK", () => {
    const md = statusTooltipMarkdown({
      extensionVersion: "3.1.1",
      backend: "ready",
      solution: { kind: "none" },
      consoleEnabled: false
    });

    expect(md).toContain("no .NET SDK");
    expect(md).not.toContain(`command:${Commands.openConsole}`);
    expect(md).not.toContain(`command:${Commands.restore}`);
  });
});

describe("StatusBar", () => {
  function item(): StatusItem & { shown: number } {
    const value = {
      text: "",
      tooltip: "" as unknown,
      command: "",
      backgroundColor: undefined as unknown,
      shown: 0,
      show: () => value.shown++
    };
    return value;
  }

  const readyState: StatusBarState = {
    extensionVersion: "3.1.1",
    backend: "ready",
    sdkVersion: "10.0.403",
    solution: { kind: "open", name: "App.sln" },
    consoleEnabled: true
  };

  it("applies text, rich tooltip and command to the item and shows it", () => {
    const target = item();
    let passedCommands: readonly string[] = [];
    const bar = new StatusBar(target, "error-colour", (markdown, commands) => {
      passedCommands = commands;
      return { markdown };
    });

    bar.update(readyState);

    expect(target.text).toBe("$(package) App.sln");
    expect(target.command).toBe(Commands.open);
    expect(target.tooltip).toEqual({ markdown: expect.stringContaining("NuGet Manager v3.1.1") });
    expect(passedCommands).toEqual(TOOLTIP_COMMANDS);
    expect(target.backgroundColor).toBeUndefined();
    expect(target.shown).toBe(1);
  });

  it("a stopped backend takes the error colour, and loses it when it runs again", () => {
    const target = item();
    const bar = new StatusBar(target, "error-colour");

    bar.update({ ...readyState, backend: "stopped", solution: { kind: "none" } });
    expect(target.backgroundColor).toBe("error-colour");

    bar.update({ ...readyState, backend: "ready", solution: { kind: "none" } });
    expect(target.backgroundColor).toBeUndefined();
  });
});
