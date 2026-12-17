# Hibuno 3D

Hibuno 3D, an UI for Sculta 3D Engine by Wrong Nebula — a browser interface
for [Sculta](https://github.com/wrong-nebula/sculta)
(`sculta-3d@0.4.7`): write Sculta-Pipe scripts, evaluate them in a Web Worker
against the prebuilt `sculta.wasm`, preview the resulting scene GLB in
three.js, inspect watertightness/features/lint, and download
`.glb` / `.step` / `.3mf` / `.stl` / `.obj` / `.svg` / `.png`.

No Rust toolchain and no WASM Vite plugin are needed — the npm package ships
the `.wasm` (1.70 MB) and Vite bundles it via `sculta-3d/sculta.wasm?url`.

## Run

```bash
npm install
npm run dev      # dev server
npm run build    # tsc + production build (dist/)
npm run preview  # serve the production build
npm run lint     # oxlint
npm run test:smoke  # Node: every example evals strict-clean + exports
```

## Deploy to GitHub Pages

In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**
(`build_type: workflow` in the Pages API). With **Deploy from a branch**
(`legacy`) selected instead, GitHub serves the repository's raw source files:
the root `index.html` loads `/src/main.tsx`, which the browser rejects with
`Failed to load module script … application/octet-stream` and a blank page.
The legacy "pages build and deployment" run also races the Actions deploy on
every push and can overwrite the built site seconds later.

The [Pages workflow](.github/workflows/pages.yml) builds and deploys `dist/`
on pushes to `main` and can also be run manually from the **Actions** tab.
The production build contains the compiled JavaScript, worker, WASM, and
favicon that `3d.hibuno.com` needs to load.

## Studio and agent control

The light/dark switch saves your preference locally. Choose **Examples** for
12 searchable models. **Parameters** edits numeric assignments in your source;
press **Run script** (Ctrl/⌘ + Enter) or enable **Auto-run**. Open the editor's
ellipsis menu for import, session controls and strict mode. The player lets you
scrub, loop and change duration, speed and easing for Turntable, Swing, Tumble
and Explode. The layers button separates assembly meshes, disconnected shells
or the faces of one solid. Adjust spread in animation settings. These are viewport
animations; file exports contain the original geometry.

Agents with browser JavaScript access can read `/llms.txt` and use the current
tab's `window.sculta` API. For example, in a browser console:

```js
const studio = window.sculta;
await studio.ready;
await studio.loadExample("spur");
studio.animate("Turntable", true);
console.log(await studio.inspect());
```

See [public/llms.txt](public/llms.txt) for all commands and session semantics.

## How it works

```
┌──────────────┐   promise RPC    ┌─────────────────────┐
│ React UI     │ ───────────────▶ │ sculta.worker.ts    │
│  editor      │   (postMessage,  │  loadSculta(fetch)  │
│  3D viewer   │    transferred)  │  ONE persistent     │
│  data panels │ ◀─────────────── │  ScultaSession,     │
└──────────────┘   GLB bytes      │  requests serialized│
                                  └─────────────────────┘
```

| File | Role |
| --- | --- |
| `src/sculta/sculta.worker.ts` | Loads WASM via `sculta-3d/edge`, owns one persistent session, serializes all calls, recovers from WASM traps by dropping the poisoned instance. |
| `src/sculta/client.ts` | `ScultaClient` — typed promise API (`eval`, `exportBytes`, `inspect`, `features`, `lint`, `tx`, `spec`, `insertAsset`), busy subscription, `ScultaError` with the rolled-back observation. |
| `src/sculta/protocol.ts` | Shared request/response types for the worker boundary. |
| `src/sculta/examples.ts` | Twelve verified example scripts (also exercised by `scripts/smoke.mjs`). |
| `src/components/Viewer.tsx` | three.js GLTF preview: orbit, iso/front/top/right cameras, wireframe, auto-rotate, shadows, auto-framing. |
| `src/components/CodeEditor.tsx` | Line-numbered editor, Tab inserts spaces, `⌘↵` runs. |
| `src/components/SpecPanel.tsx` | Live language reference served by the engine (`engine.spec()` / topics / GBNF). |

### Session semantics

The worker session is **persistent** (like the MCP server):

- **Run (`⌘↵`)** — resets the session, then evaluates the whole editor script
  and exports the scene GLB. Deterministic: what you see is exactly the script.
- **Eval in session** — evaluates the editor text as an incremental edit on top
  of the current scene (for step-by-step assembly building).
- **Checkpoint / Rollback / Undo / Reset** — `session.tx(...)` with an editable
  tag; viewer and observation refresh from the transaction response.
- **Strict** — on by default; non-watertight results roll back and the error is
  shown in the observation console.
- **Scene export** — on by default: all named parts export together
  (`exportSceneBytes`); off exports only the last-modified part (`exportBytes`).
  Prefix helper meshes with `_` to keep them out of the scene.
- **Downloads** — if the editor differs from the last evaluated script, a
  download first re-runs it fresh, then exports; otherwise it exports the
  current session directly.

Meshes can be imported with **Import mesh…** (`.glb`/`.obj`/`.stl`, transferred
to the worker) and referenced from scripts as `load("file.glb")`.

## Using the client from your own code

```ts
import { getScultaClient } from "./sculta/client";

const sculta = getScultaClient();
await sculta.ready;

const { observation, bytes } = await sculta.eval({
  code: "flange = box(4, 2, 0.4) | cut(cyl(0.5, 1))",
  strict: true,
  reset: true, // deterministic full-script run
  analyze: true, // also returns lint + per-part features
});
// bytes: Uint8Array scene GLB, transferred from the worker

const stl = await sculta.exportBytes("stl"); // current session, no re-eval
await sculta.tx("checkpoint", "v1");
const spec = await sculta.spec("deform");
```

Errors (unknown ops, strict rollbacks) reject with `ScultaError`, whose
`observation` carries the rolled-back scene state so a caller can self-correct
— the same loop an AI agent drives over MCP.

## Verification

- `npm run test:smoke` — all twelve examples eval `WT=ok NM=0` in Node and export
  GLB/STL; error path leaves the session usable.
- Production build checked in a real headless Firefox (Playwright): engine
  boot, flange + mug evaluation and rendering, error surfacing, tx
  checkpoint/reset, STL download, and the spec panel all pass.

## Caveats

- **License:** Sculta is `GPL-3.0-or-later`. Shipping it inside a web app can
  trigger copyleft obligations for the combined work — check before using this
  in a closed-source product. This is not legal advice.
- **Size:** `sculta.wasm` is 1.70 MB (712 KB gzipped); the main JS bundle
  (React + three.js + CodeMirror + shadcn/ui) is ~398 KB gzipped. The worker loads WASM at startup.
- **Deploy path:** `vite.config.ts` uses the default base `/`; if you host
  under a subpath, set `base` accordingly so the `.wasm` asset URL resolves.
