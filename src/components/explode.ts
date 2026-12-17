import * as T from "three";

// Weld coincident triangle corners for connectivity without changing the render mesh.
function islands(p: T.BufferAttribute | T.InterleavedBufferAttribute) {
  const parents = Array.from({ length: p.count / 3 }, (_, i) => i);
  function root(i: number) {
    while (i !== parents[i]) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  }
  const points = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
    const tri = Math.floor(i / 3);
    const other = points.get(key);
    if (other === undefined) points.set(key, tri);
    else parents[root(tri)] = root(other);
  }
  return parents.map(root);
}

// Generate one relative morph target per mesh. The GPU then interpolates it
// without allocating geometry or issuing a draw call for every triangle.
export function prepareExplosion(model: T.Group, scale: number) {
  const meshes: T.Mesh[] = [];
  model.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o);
  });
  // Keep displacement proportional to distance: normalizing each vector
  // individually would move every layer on one side of a stack together.
  function offsetsFor(centers: T.Vector3[]) {
    const center = new T.Box3()
      .setFromPoints(centers)
      .getCenter(new T.Vector3());
    const offsets = centers.map((point) => point.sub(center));
    const radius = offsets.reduce((r, v) => Math.max(r, v.length()), 0);
    return offsets.map((v, i) => {
      if (radius > 1e-7) return v.divideScalar(radius);
      const angle = (2 * Math.PI * i) / centers.length;
      return v.set(Math.cos(angle), 0, Math.sin(angle));
    });
  }
  const parts = offsetsFor(
    meshes.map((mesh) =>
      new T.Box3().setFromObject(mesh).getCenter(new T.Vector3()),
    ),
  );
  for (const [index, mesh] of meshes.entries()) {
    const old = mesh.geometry;
    const geo = old.index ? old.toNonIndexed() : old.clone();
    const p = geo.getAttribute("position");
    const delta = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3();
    const ids = meshes.length === 1 ? islands(p) : [];
    const bounds = new Map<number, T.Box3>();
    ids.forEach((id, i) => {
      const box = bounds.get(id) ?? new T.Box3();
      for (let j = 0; j < 3; j++)
        box.expandByPoint(a.fromBufferAttribute(p, i * 3 + j));
      bounds.set(id, box);
    });
    const offsets = new Map<number, T.Vector3>();
    const inverse = new T.Matrix3().setFromMatrix4(mesh.matrixWorld).invert();
    const whole = parts[index].applyMatrix3(inverse);
    const shells = offsetsFor(
      Array.from(bounds.values(), (box) =>
        box.getCenter(new T.Vector3()).applyMatrix4(mesh.matrixWorld),
      ),
    );
    for (const id of bounds.keys())
      offsets.set(id, shells[offsets.size].applyMatrix3(inverse));
    for (let i = 0; i < p.count; i += 3) {
      let move = whole;
      if (meshes.length === 1) {
        if (bounds.size > 1) move = offsets.get(ids[i / 3])!;
        else {
          // Identical normals keep triangulated planar faces together.
          a.fromBufferAttribute(p, i);
          move = b
            .fromBufferAttribute(p, i + 1)
            .sub(a)
            .cross(c.fromBufferAttribute(p, i + 2).sub(a))
            .normalize()
            .divideScalar(scale);
        }
      }
      for (let j = 0; j < 3; j++) delta.setXYZ(i + j, move.x, move.y, move.z);
    }
    geo.morphTargetsRelative = true;
    geo.morphAttributes.position = [delta];
    mesh.geometry = geo;
    mesh.updateMorphTargets();
    old.dispose();
  }
  return (amount: number) => {
    for (const mesh of meshes) {
      mesh.morphTargetInfluences![0] = amount;
      for (const mat of [mesh.material].flat()) {
        const side = amount > 0 ? T.DoubleSide : T.FrontSide;
        if (mat.side !== side) {
          mat.side = side;
          mat.needsUpdate = true;
        }
      }
    }
  };
}
