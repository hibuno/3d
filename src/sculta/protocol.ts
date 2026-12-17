/**
 * Wire protocol between the main thread and `sculta.worker.ts`.
 *
 * The worker owns one persistent `ScultaSession`. Requests are handled
 * strictly in order (the WASM session is not safe to call concurrently),
 * and binary results are transferred back zero-copy.
 */
import type {
  ScultaExportFormat,
  ScultaFeaturesResult,
  ScultaLintReport,
  ScultaObservation,
  ScultaRenderView,
} from "sculta-3d/edge";

export type { ScultaExportFormat, ScultaRenderView };
export type { ScultaFeaturesResult, ScultaLintReport, ScultaObservation };

export type TxAction = "checkpoint" | "rollback" | "undo" | "reset";
export type SpecTopic = "deform" | "curves" | "uv" | "normals" | "remesh" | "scene";

export interface EvalRequest {
  kind: "eval";
  code: string;
  /** Roll back on any non-watertight result (Sculta strict mode). Default true. */
  strict?: boolean;
  /** Reset the persistent session before evaluating (deterministic full-script run). */
  reset?: boolean;
  /** Scene (all named parts) vs. last-part export. Default true. */
  scene?: boolean;
  part?: string;
  format?: ScultaExportFormat;
  /** Pixel size for PNG renders. Default 512. */
  size?: number;
  view?: ScultaRenderView;
  /** Also compute lint + per-part geometric features in the same round trip. */
  analyze?: boolean;
}

export interface ExportRequest {
  kind: "export";
  format: ScultaExportFormat;
  scene?: boolean;
  part?: string;
  size?: number;
  view?: ScultaRenderView;
}

export type WorkerRequest =
  | { kind: "ready" }
  | EvalRequest
  | ExportRequest
  | { kind: "inspect" }
  | { kind: "features"; part?: string }
  | { kind: "lint" }
  | { kind: "tx"; action: TxAction; tag?: string }
  | { kind: "spec"; topic?: SpecTopic | "" | "gbnf" }
  | { kind: "insertAsset"; name: string; bytes: ArrayBuffer };

export interface AnalyzeResult {
  lint?: ScultaLintReport;
  features: Record<string, ScultaFeaturesResult>;
}

export interface EvalResult {
  observation: ScultaObservation;
  /** Transferred export bytes; absent when the scene is empty/export failed. */
  bytes?: Uint8Array;
  format?: ScultaExportFormat;
  analyze?: AnalyzeResult;
  /** Set when evaluation succeeded but the requested export failed (e.g. empty scene). */
  exportError?: string;
}

export interface TxResult {
  analyze: AnalyzeResult;
  message: string;
  observation: ScultaObservation;
  /** Refreshed scene GLB so the viewer can update without re-running code. */
  glb?: Uint8Array;
}

export type WorkerResponse =
  | { id: number; ok: true; result: { ready: true } }
  | { id: number; ok: true; result: EvalResult }
  | {
      id: number;
      ok: true;
      result: { bytes: Uint8Array; format: ScultaExportFormat };
    }
  | { id: number; ok: true; result: { observation: ScultaObservation } }
  | {
      id: number;
      ok: true;
      result: { features: ScultaFeaturesResult };
    }
  | { id: number; ok: true; result: { lint: ScultaLintReport } }
  | { id: number; ok: true; result: TxResult }
  | { id: number; ok: true; result: { text: string } }
  | { id: number; ok: true; result: { message: string } }
  | {
      id: number;
      ok: false;
      error: string;
      /** Best-effort scene observation when a script error rolled back. */
      observation?: ScultaObservation;
    };

export const EXPORT_FORMATS: { format: ScultaExportFormat; label: string; ext: string; mime: string }[] = [
  { format: "glb", label: "GLB", ext: "glb", mime: "model/gltf-binary" },
  { format: "step", label: "STEP", ext: "step", mime: "model/step" },
  { format: "3mf", label: "3MF", ext: "3mf", mime: "model/3mf" },
  { format: "stl", label: "STL", ext: "stl", mime: "model/stl" },
  { format: "obj", label: "OBJ", ext: "obj", mime: "text/plain" },
  { format: "svg", label: "SVG blueprint", ext: "svg", mime: "image/svg+xml" },
  { format: "png", label: "PNG render", ext: "png", mime: "image/png" },
];
