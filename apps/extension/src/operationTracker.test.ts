import { describe, expect, it } from "vitest";
import { OperationTracker } from "./operationTracker";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("OperationTracker", () => {
  it("tracks an operation from start to finish and clears on resolve or reject", async () => {
    const tracker = new OperationTracker();
    let changes = 0;
    tracker.onDidChange(() => changes++);

    const first = deferred<string>();
    const pending = tracker.track("Update", true, () => first.promise);
    expect(tracker.current).toEqual({ title: "Update", cancellable: true, cancelling: false });
    expect(changes).toBe(1);

    tracker.reportProgress("restoring");
    expect(tracker.current).toEqual({ title: "Update", step: "restoring", cancellable: true, cancelling: false });

    first.resolve("ok");
    await expect(pending).resolves.toBe("ok");
    expect(tracker.current).toBeUndefined();

    const failing = deferred<void>();
    const rejected = tracker.track("Remove", true, () => failing.promise);
    expect(tracker.current?.title).toBe("Remove");
    failing.reject(new Error("boom"));
    await expect(rejected).rejects.toThrow("boom");
    expect(tracker.current).toBeUndefined();
  });

  it("keeps queued operations active in FIFO order until all settle", async () => {
    const tracker = new OperationTracker();
    const first = deferred<void>();
    const second = deferred<void>();

    const p1 = tracker.track("Install", true, () => first.promise);
    const p2 = tracker.track("Restore", true, () => second.promise);
    expect(tracker.current?.title).toBe("Install");

    first.resolve();
    await p1;
    expect(tracker.current?.title).toBe("Restore");

    second.resolve();
    await p2;
    expect(tracker.current).toBeUndefined();
  });

  it("tracks background restore progress until restore/didFinish arrives", () => {
    const tracker = new OperationTracker();

    tracker.reportProgress("restoring");
    expect(tracker.current).toEqual({ title: "Restoring", step: "restoring", cancellable: true, cancelling: false });

    tracker.reportProgress("done");
    expect(tracker.current?.step).toBe("done");

    tracker.finishBackgroundRestore();
    expect(tracker.current).toBeUndefined();
  });

  it("marks only cancellable operations as cancelling", async () => {
    const tracker = new OperationTracker();
    const nonCancellable = deferred<void>();
    const p1 = tracker.track("Clearing caches", false, () => nonCancellable.promise);
    expect(tracker.markCancelling()).toBe(false);
    expect(tracker.current?.cancelling).toBe(false);
    nonCancellable.resolve();
    await p1;

    const cancellable = deferred<void>();
    const p2 = tracker.track("Update", true, () => cancellable.promise);
    expect(tracker.markCancelling()).toBe(true);
    expect(tracker.markCancelling()).toBe(false);
    expect(tracker.current?.cancelling).toBe(true);
    cancellable.resolve();
    await p2;
  });

  it("reset clears tracked and background operations", () => {
    const tracker = new OperationTracker();
    tracker.reportProgress("restoring");
    expect(tracker.current).toBeDefined();

    tracker.reset();
    expect(tracker.current).toBeUndefined();
  });
});
