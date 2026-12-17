/**
 * Promise-based main-thread client for `sculta.worker.ts`.
 *
 * @example
 * ```ts
 * import { ScultaClient } from "./sculta/client";
 *
 * const sculta = new ScultaClient();
 * await sculta.ready;
 * const { observation, bytes } = await sculta.eval({
 *   code: "flange = box(4, 2, 0.4) | cut(cyl(0.5, 1))",
 *   strict: true,
 *   reset: true,
 * });
 * // bytes: scene GLB (Uint8Array, transferred from the worker)
 * const stl = await sculta.exportBytes("stl");
 * await sculta.tx("checkpoint", "v1");
 * ```
 */
import type {
  EvalRequest,
  EvalResult,
  ExportRequest,
  ScultaExportFormat,
  ScultaFeaturesResult,
  ScultaLintReport,
  ScultaObservation,
  SpecTopic,
  TxAction,
  TxResult,
  WorkerResponse,
} from "./protocol";

export type { EvalResult, TxResult };

/** Error thrown by the worker, carrying the rolled-back scene observation when available. */
export class ScultaError extends Error {
  readonly observation?: ScultaObservation;
  constructor(message: string, observation?: ScultaObservation) {
    super(message);
    this.name = "ScultaError";
    this.observation = observation;
  }
}

type Pending = {
  resolve: (value: never) => void;
  reject: (err: unknown) => void;
};

export class ScultaClient {
  readonly worker: Worker;
  /** Resolves once the WASM engine is loaded and a session exists. */
  readonly ready: Promise<void>;

  #seq = 0;
  #pending = new Map<number, Pending>();
  #listeners = new Set<(busy: boolean) => void>();
  #inFlight = 0;

  constructor() {
    this.worker = new Worker(new URL("./sculta.worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const { id } = e.data;
      const pending = this.#pending.get(id);
      if (!pending) return;
      this.#pending.delete(id);
      this.#decBusy();
      if (e.data.ok) {
        pending.resolve(e.data.result as never);
      } else {
        pending.reject(new ScultaError(e.data.error, e.data.observation));
      }
    };
    this.worker.onerror = (e) => {
      const err = new ScultaError(`Sculta worker error: ${e.message || "failed to load"}`);
      for (const pending of this.#pending.values()) pending.reject(err);
      this.#pending.clear();
      this.#inFlight = 0;
      this.#emitBusy();
    };
    this.ready = this.#request<{ ready: true }>({ kind: "ready" }).then(() => undefined);
  }

  /** Subscribe to busy transitions (any request in flight). Returns an unsubscribe fn. */
  onBusyChange(fn: (busy: boolean) => void): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  get busy(): boolean {
    return this.#inFlight > 0;
  }

  #emitBusy(): void {
    const busy = this.busy;
    for (const fn of this.#listeners) fn(busy);
  }

  #decBusy(): void {
    this.#inFlight = Math.max(0, this.#inFlight - 1);
    this.#emitBusy();
  }

  #request<T>(req: unknown, transfer: Transferable[] = []): Promise<T> {
    const id = ++this.#seq;
    this.#inFlight += 1;
    this.#emitBusy();
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, { resolve: resolve as Pending["resolve"], reject });
      this.worker.postMessage({ ...(req as object), id }, transfer);
    });
  }

  /**
   * Evaluate Sculta-Pipe code in the persistent session.
   * With `reset: true` (the default for full scripts) the session is cleared
   * first, so the result depends only on `code`. Omit `reset` to apply an
   * incremental edit on top of the current scene.
   */
  eval(opts: Omit<EvalRequest, "kind">): Promise<EvalResult> {
    return this.#request<EvalResult>({ kind: "eval", ...opts });
  }

  /** Export the *current* session scene/part without re-evaluating anything. */
  exportBytes(
    format: ScultaExportFormat,
    opts: Omit<ExportRequest, "kind" | "format"> = {},
  ): Promise<{ bytes: Uint8Array; format: ScultaExportFormat }> {
    return this.#request({ kind: "export", format, ...opts });
  }

  inspect(): Promise<{ observation: ScultaObservation }> {
    return this.#request({ kind: "inspect" });
  }

  features(part?: string): Promise<{ features: ScultaFeaturesResult }> {
    return this.#request({ kind: "features", part });
  }

  lint(): Promise<{ lint: ScultaLintReport }> {
    return this.#request({ kind: "lint" });
  }

  /** Transaction control: checkpoint / rollback / undo / reset. */
  tx(action: TxAction, tag = "default"): Promise<TxResult> {
    return this.#request({ kind: "tx", action, tag });
  }

  /** Language spec, a domain topic (`deform`, `curves`, …), or the GBNF grammar. */
  spec(topic?: SpecTopic | "gbnf"): Promise<{ text: string }> {
    return this.#request({ kind: "spec", topic: topic ?? "" });
  }

  /**
   * Attach a `.glb`/`.obj`/`.stl` file in memory so scripts can use it via
   * `load("name")`. The buffer is transferred to the worker.
   */
  insertAsset(name: string, bytes: ArrayBuffer): Promise<{ message: string }> {
    return this.#request({ kind: "insertAsset", name, bytes }, [bytes]);
  }

  dispose(): void {
    const err = new ScultaError("Sculta client disposed");
    for (const pending of this.#pending.values()) pending.reject(err);
    this.#pending.clear();
    this.worker.terminate();
  }
}

let sharedClient: ScultaClient | null = null;

/** App-lifetime singleton: one worker + WASM session for the page. */
export function getScultaClient(): ScultaClient {
  if (!sharedClient) sharedClient = new ScultaClient();
  return sharedClient;
}

/** Download helper: save bytes returned by the worker as a file. */
export function downloadBytes(bytes: Uint8Array, filename: string, mime: string): void {
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: mime,
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
