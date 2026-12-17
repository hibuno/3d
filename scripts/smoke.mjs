// Node smoke test: every playground example must eval strict-clean and
// export a scene GLB through the same `sculta-3d/edge` API the worker uses.
// Run: npm run test:smoke
import { readFileSync } from "node:fs";
import { loadSculta } from "sculta-3d/edge";
import { EXAMPLES } from "../src/sculta/examples.ts";
import { prepareExplosion } from "../src/components/explode.ts";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Vector3 } from "three";
import assert from "node:assert/strict";

async function checkExplosion(glb, expected) {
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer, "");
  scene.updateMatrixWorld();
  const apply = prepareExplosion(scene, 1);
  apply(1);
  const moves = new Set();
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
      const delta = mesh
        .getVertexPosition(i, new Vector3())
        .sub(new Vector3().fromBufferAttribute(positions, i));
      moves.add(
        delta
          .toArray()
          .map((v) => Math.round(v * 1000))
          .join(","),
      );
    }
  });
  assert.equal(moves.size, expected, "distinct displacements");
  apply(0);
  scene.traverse((mesh) => {
    if (mesh.isMesh) assert.equal(mesh.morphTargetInfluences[0], 0);
  });
}

const wasm = readFileSync(
  new URL("../node_modules/sculta-3d/wasm/sculta.wasm", import.meta.url),
);
const engine = await loadSculta(wasm);

let failures = 0;
for (const ex of EXAMPLES) {
  const s = engine.createSession();
  try {
    const obs = s.eval(ex.code, { strict: true });
    const bad = Object.values(obs.parts).filter(
      (p) => !p.watertight || p.non_manifold_edges > 0,
    );
    const glb = s.exportSceneBytes("glb");
    const expected = { box: 6, gears: 2, tower: 15 }[ex.id];
    if (expected) await checkExplosion(glb, expected);
    const stl = s.exportSceneBytes("stl");
    const ok =
      obs.ok && bad.length === 0 && glb.length > 100 && stl.length > 100;
    console.log(
      `${ok ? "PASS" : "FAIL"} ${ex.title}: parts=${Object.keys(obs.parts).join(",")} glb=${glb.length}B stl=${stl.length}B`,
    );
    if (!ok) failures += 1;
  } catch (e) {
    console.log(`FAIL ${ex.title}: ${String(e).slice(0, 200)}`);
    failures += 1;
  } finally {
    s.free();
  }
}

// Error path: unknown ops throw and the session stays usable afterwards.
const s = engine.createSession();
try {
  s.eval("x = box(1, 1, 1) | nope()", { strict: true });
  console.log("FAIL error-path: expected throw");
  failures += 1;
} catch {
  const obs = s.eval("mate = box(1, 1, 1)", { strict: true });
  console.log(
    `${obs.ok ? "PASS" : "FAIL"} error-path: session usable after throw`,
  );
  if (!obs.ok) failures += 1;
} finally {
  s.free();
}

if (failures > 0) {
  console.error(`\n${failures} smoke failure(s)`);
  process.exit(1);
}
console.log("\nAll smoke tests passed.");
