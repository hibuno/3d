/**
 * Sculta Web Worker.
 *
 * Loads the prebuilt `sculta.wasm` shipped by the `sculta-3d` npm package
 * (no WASM plugin or Rust toolchain needed) and owns one persistent,
 * transactional `ScultaSession` for the lifetime of the worker.
 *
 * All requests are serialized through a promise chain: the WASM session
 * must never be called concurrently. Binary results are posted back with
 * their `ArrayBuffer` transferred to the main thread.
 */
import { loadSculta } from "sculta-3d/edge";
import type {
  ScultaEngine,
  ScultaExportFormat,
  ScultaSession,
} from "sculta-3d/edge";
import wasmUrl from "sculta-3d/sculta.wasm?url";
import type {
  AnalyzeResult,
  ScultaObservation,
  WorkerRequest,
  WorkerResponse,
} from "./protocol";

// Minimal dedicated-worker surface (avoids clashing DOM/Worker lib types).
const ctx = self as unknown as {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage: (msg: unknown, transfer?: Transferable[]) => void;
};

const encoder = new TextEncoder();

let enginePromise: Promise<ScultaEngine> | null = null;
let session: ScultaSession | null = null;
const assets = new Map<string, Uint8Array>();
/** Serializes every WASM call; a failed request never breaks the chain. */
let chain: Promise<unknown> = Promise.resolve();

function enqueue<T>(fn: () => T | Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function loadEngine(fresh = false): Promise<ScultaEngine> {
  if (!enginePromise || fresh) {
    enginePromise = loadSculta(fetch(wasmUrl), { fresh });
  }
  return enginePromise;
}

async function getSession(): Promise<ScultaSession> {
  const engine = await loadEngine();
  if (!session) session = engine.createSession();
  return session;
}

/** A WASM trap (e.g. OOM) poisons the cached instance — drop it so the next request starts clean. */
function recoverFromTrap(err: unknown): boolean {
  if (
    typeof WebAssembly !== "undefined" &&
    err instanceof WebAssembly.RuntimeError
  ) {
    try {
      session?.free();
    } catch {
      /* already trapped */
    }
    session = null;
    enginePromise = null;
    return true;
  }
  return false;
}

function exportFromSession(
  s: ScultaSession,
  format: ScultaExportFormat,
  opts: { scene?: boolean; part?: string; size?: number; view?: string },
): Uint8Array {
  const size = opts.size ?? 512;
  const view = opts.view ?? "quad";
  if (opts.scene === false) {
    return s.exportBytes(format, { part: opts.part ?? "", size, view });
  }
  // Scene exports: SVG/PNG have dedicated scene helpers in the WASM API.
  if (format === "svg") return encoder.encode(s.exportSceneSvg());
  if (format === "png") return s.exportScenePngBytes(size, view);
  return s.exportSceneBytes(format);
}

function analyze(s: ScultaSession, obs: ScultaObservation): AnalyzeResult {
  const out: AnalyzeResult = { features: {} };
  try {
    out.lint = s.lint();
  } catch {
    /* lint is best-effort */
  }
  for (const part of Object.keys(obs.parts)) {
    try {
      out.features[part] = s.features(part);
    } catch {
      /* part may have been removed by the script */
    }
  }
  return out;
}

async function handleEval(req: Extract<WorkerRequest, { kind: "eval" }>) {
  const s = await getSession();
  if (req.reset) {
    s.tx("reset");
    for (const [name, data] of assets) s.insertAsset(name, data);
  }
  const obs = s.eval(req.code, { strict: req.strict ?? true });

  const format = req.format ?? "glb";
  let bytes: Uint8Array | undefined;
  let exportError: string | null = null;
  if (obs.ok) {
    try {
      bytes = exportFromSession(s, format, {
        scene: req.scene ?? true,
        part: req.part,
        size: req.size,
        view: req.view,
      });
    } catch (e) {
      // e.g. empty scene — still return the observation so the UI can explain.
      exportError = e instanceof Error ? e.message : String(e);
    }
  }

  return {
    observation: obs,
    ...(bytes ? { bytes, format } : {}),
    ...(req.analyze ? { analyze: analyze(s, obs) } : {}),
    ...(exportError ? { exportError } : {}),
  };
}

type EvalOutcome = Awaited<ReturnType<typeof handleEval>>;

async function handle(req: WorkerRequest): Promise<unknown> {
  switch (req.kind) {
    case "ready":
      await getSession();
      return { ready: true as const };

    case "eval":
      return handleEval(req);

    case "export": {
      const s = await getSession();
      const bytes = exportFromSession(s, req.format, {
        scene: req.scene ?? true,
        part: req.part,
        size: req.size,
        view: req.view,
      });
      return { bytes, format: req.format };
    }

    case "inspect":
      return { observation: (await getSession()).inspect() };

    case "features":
      return { features: (await getSession()).features(req.part ?? "") };

    case "lint":
      return { lint: (await getSession()).lint() };

    case "tx": {
      const s = await getSession();
      const message = s.tx(req.action, req.tag ?? "default");
      const observation = s.inspect();
      let glb: Uint8Array | undefined;
      if (Object.keys(observation.parts).length > 0) {
        try {
          glb = s.exportSceneBytes("glb");
        } catch {
          glb = undefined;
        }
      }
      return {
        message,
        observation,
        analyze: analyze(s, observation),
        ...(glb ? { glb } : {}),
      };
    }

    case "spec": {
      const engine = await loadEngine();
      const text =
        req.topic === "gbnf"
          ? engine.spec({ gbnf: true })
          : req.topic
            ? engine.specTopic(req.topic)
            : engine.spec();
      return { text };
    }

    case "insertAsset": {
      const s = await getSession();
      const data = new Uint8Array(req.bytes);
      const message = s.insertAsset(req.name, data);
      assets.set(req.name, data);
      return { message };
    }
  }
}

function reply(msg: WorkerResponse, transfer: Transferable[] = []): void {
  ctx.postMessage(msg, transfer);
}

ctx.onmessage = (e: MessageEvent) => {
  const data = e.data as WorkerRequest & { id: number };
  const { id } = data;
  enqueue(() => handle(data)).then(
    (result) => {
      const transfer: Transferable[] = [];
      const r = result as EvalOutcome & {
        bytes?: Uint8Array;
        glb?: Uint8Array;
      };
      if (r?.bytes) transfer.push(r.bytes.buffer as ArrayBuffer);
      if (r?.glb) transfer.push(r.glb.buffer as ArrayBuffer);
      reply({ id, ok: true, result } as WorkerResponse, transfer);
    },
    (err: unknown) => {
      const trapped = recoverFromTrap(err);
      // Best effort: report the (rolled-back) scene state alongside the error.
      let observation: ScultaObservation | undefined;
      if (!trapped && session) {
        try {
          observation = session.inspect();
        } catch {
          observation = undefined;
        }
      }
      reply({
        id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        observation,
      });
    },
  );
};
