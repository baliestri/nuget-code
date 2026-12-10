import { Emitter, type Disposable } from "@nuget-code/backend-client";
import type { OperationStep } from "@nuget-code/protocol";

/** The operation the backend is running right now, as shown in the editor's status bar. */
export interface ActiveOperation {
  readonly title: string;
  readonly step?: OperationStep;
  /** Whether the user can cancel this operation via `operations/cancel`. */
  readonly cancellable: boolean;
  /** True after cancellation was requested, while waiting for the backend to settle. */
  readonly cancelling: boolean;
}

/** Wraps a backend call so its progress is shown in the editor's status bar. */
export type OperationTrack = <T>(title: string, cancellable: boolean, run: () => Promise<T>) => Promise<T>;

interface MutableEntry {
  title: string;
  step?: OperationStep;
  cancellable: boolean;
  cancelling: boolean;
}

/**
 * Tracks active NuGet operations across the view, Command Palette, Package Manager Console and automatic
 * restore-on-open so the editor's status bar reflects whatever is running.
 */
export class OperationTracker {
  private readonly changed = new Emitter<void>();
  private readonly entries: MutableEntry[] = [];
  private background: MutableEntry | undefined;

  get current(): ActiveOperation | undefined {
    const active = this.entries[0] ?? this.background;
    return active === undefined
      ? undefined
      : {
          title: active.title,
          ...(active.step === undefined ? {} : { step: active.step }),
          cancellable: active.cancellable,
          cancelling: active.cancelling
        };
  }

  onDidChange(listener: () => void): Disposable {
    return this.changed.on(listener);
  }

  readonly track: OperationTrack = async (title, cancellable, run) => {
    const entry: MutableEntry = { title, cancellable, cancelling: false };
    this.background = undefined;
    this.entries.push(entry);
    this.changed.fire();
    try {
      return await run();
    } finally {
      const index = this.entries.indexOf(entry);
      if (index >= 0) {
        this.entries.splice(index, 1);
        this.changed.fire();
      }
    }
  };

  /** Updates the current step from the backend's `operation/progress` notification. */
  reportProgress(step: OperationStep): void {
    const active = this.entries[0];
    if (active !== undefined) {
      if (active.step !== step) {
        active.step = step;
        this.changed.fire();
      }

      return;
    }

    // No explicit request is tracked: this is the background restore started when a solution opens.
    if (this.background === undefined) {
      this.background = { title: "Restoring", step, cancellable: true, cancelling: false };
      this.changed.fire();
    } else if (this.background.step !== step) {
      this.background.step = step;
      this.changed.fire();
    }
  }

  /** Clears a background restore when the backend sends `restore/didFinish`. */
  finishBackgroundRestore(): void {
    if (this.background !== undefined) {
      this.background = undefined;
      this.changed.fire();
    }
  }

  /** Marks the current cancellable operation as cancelling until it finishes. */
  markCancelling(): boolean {
    const active = this.entries[0] ?? this.background;
    if (active === undefined || !active.cancellable || active.cancelling) {
      return false;
    }

    active.cancelling = true;
    this.changed.fire();
    return true;
  }

  /** Drops any tracked operation state, for example when the backend stops or restarts. */
  reset(): void {
    if (this.entries.length === 0 && this.background === undefined) {
      return;
    }

    this.entries.length = 0;
    this.background = undefined;
    this.changed.fire();
  }
}
