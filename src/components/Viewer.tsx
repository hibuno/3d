import { useEffect, useRef } from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { angles } from "./angles";
export type View = keyof typeof angles;
import { easing, type Easing, type Motion } from "./motion";
import { prepareExplosion } from "./explode";
export type { Motion };
export interface Display {
  view: View;
  nonce: number;
  dark: boolean;
  grid: boolean;
  wire: boolean;
  motion: Motion;
  time: number;
  easing: Easing;
  spread: number;
}

function dispose(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line) {
      o.geometry.dispose();
      for (const mat of [o.material].flat()) mat.dispose();
    }
  });
}

function create(
  host: HTMLDivElement,
  axes: SVGSVGElement,
  renderer: T.WebGLRenderer,
) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  host.append(renderer.domElement);
  const scene = new T.Scene();
  const env = new RoomEnvironment(),
    pm = new T.PMREMGenerator(renderer);
  const room = pm.fromScene(env, 0.05);
  scene.environment = room.texture;
  scene.environmentIntensity = 0.32;
  env.dispose();
  pm.dispose();
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.01, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.minZoom = 0.15;
  controls.maxZoom = 30;
  const key = new T.DirectionalLight(0xfff6ed, 2.65);
  key.position.set(-4, 7, 2);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -2,
    right: 2,
    top: 2,
    bottom: -2,
    near: 1,
    far: 15,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 9;
  key.shadow.normalBias = 0.002;
  key.shadow.bias = -0.0002;
  const rim = new T.DirectionalLight(0xffe2cb, 0.85);
  rim.position.set(1, 2, -4);
  const grid = new T.GridHelper(40, 160, 0xffffff, 0xffffff);
  grid.material.transparent = true;
  const floor = new T.Mesh(
    new T.PlaneGeometry(50, 50),
    new T.ShadowMaterial({ opacity: 0.16 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const shade = document.createElement("canvas");
  shade.width = shade.height = 256;
  const ctx = shade.getContext("2d")!;
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, "#19161c80");
  gradient.addColorStop(0.65, "#19161c52");
  gradient.addColorStop(1, "#19161c00");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new T.CanvasTexture(shade);
  const contact = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  const group = new T.Group();
  scene.add(
    group,
    key,
    rim,
    grid,
    floor,
    contact,
    new T.HemisphereLight(0xffffff, 0x9394a0, 0.27),
  );
  let state: Display,
    span = 2.25,
    frame = 0;
  const render = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const q = camera.quaternion.clone().invert();
      [
        [1, 0, 0],
        [0, 0, -1],
        [0, 1, 0],
      ].forEach((xyz, i) => {
        const { x, y } = new T.Vector3(...xyz).applyQuaternion(q);
        const axis = axes.children[i];
        axis.children[0].setAttribute("x2", `${x * 26}`);
        axis.children[0].setAttribute("y2", `${-y * 26}`);
        axis.children[1].setAttribute(
          "transform",
          `translate(${x * 34},${-y * 34})`,
        );
      });
      renderer.render(scene, camera);
    });
  };
  const timeline = host.parentElement!.querySelector<HTMLElement>(".timeline")!;
  const resize = () => {
    const w = host.clientWidth || 1,
      h = host.clientHeight || 1;
    const top = 64,
      bottom = timeline.offsetHeight + (w < 480 ? 16 : 32);
    const available = Math.max(h * 0.35, h - top - bottom);
    const half =
      Math.max(span, (2.96 * h) / w, (span * 0.79 * h) / available) / 2;
    const offset = (bottom - top) / h;
    camera.top = half * (1 - offset);
    camera.bottom = -half * (1 + offset);
    camera.right = (half * w) / h;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    render();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  ro.observe(timeline);
  controls.addEventListener("change", render);
  let loaded: T.Group | null = null,
    modelScale = 1;
  let explode: ReturnType<typeof prepareExplosion> | undefined;
  function update(next: Display) {
    if (!state || state.nonce !== next.nonce) {
      camera.position
        .fromArray(angles[next.view])
        .normalize()
        .multiplyScalar(8);
      controls.target.set(0, 0, 0);
      camera.zoom = 1;
      controls.update();
      resize();
    }
    grid.visible = next.grid;
    grid.material.color.set(next.dark ? 0xbfc4d0 : 0x535968);
    grid.material.opacity = next.dark ? 0.13 : 0.115;
    const progress = easing[next.easing](next.time);
    const amount = next.motion === "Explode" ? progress * next.spread : 0;
    if (loaded && amount && !explode) {
      group.rotation.set(0, 0, 0);
      group.updateMatrixWorld(true);
      explode = prepareExplosion(loaded, modelScale);
    }
    explode?.(amount);
    floor.visible = !next.wire && next.motion !== "Tumble" && !amount;
    contact.visible = floor.visible && !!group.children.length;
    if (!state || next.wire !== state.wire)
      group.traverse((o) => {
        if (o instanceof T.Mesh) o.material.wireframe = next.wire;
      });
    const a = next.motion === "Explode" ? 0 : progress * 2 * Math.PI;
    group.scale.setScalar(1 / (1 + amount * 0.82));
    group.rotation.set(
      next.motion === "Tumble" ? a : 0,
      next.motion === "Swing" ? Math.sin(a) * 1.4 : a,
      0,
    );
    contact.rotation.z = group.rotation.y;
    state = next;
    render();
  }
  return {
    update,
    load(model: T.Group | null) {
      loaded = model;
      explode = undefined;
      group.scale.setScalar(1);
      group.rotation.set(0, 0, 0);
      dispose(group);
      group.clear();
      contact.visible = !!model && floor.visible;
      if (model) {
        const box = new T.Box3().setFromObject(model);
        const size = box.getSize(new T.Vector3());
        const scale = 2 / Math.max(size.x, size.y, size.z);
        modelScale = scale;
        const pivot = new T.Group();
        pivot.position
          .copy(box.getCenter(new T.Vector3()))
          .multiplyScalar(-scale);
        pivot.scale.setScalar(scale);
        pivot.add(model);
        group.add(pivot);
        model.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.castShadow = o.receiveShadow = true;
            o.material.wireframe = state.wire;
          }
        });
        span = Math.max(
          2.5,
          size.length() * scale * 1.02,
          size.y * scale * 1.98,
        );
        floor.position.y = (-size.y * scale) / 2 - 0.008;
        contact.position.y = floor.position.y + 0.001;
        contact.scale.set(size.x * scale * 1.24, size.z * scale * 1.24, 1);
        grid.position.y = floor.position.y - 0.002;
        update(state);
        resize();
      }
      render();
    },
    destroy() {
      ro.disconnect();
      cancelAnimationFrame(frame);
      controls.dispose();
      dispose(scene);
      texture.dispose();
      key.shadow.dispose();
      room.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export default function Viewer({
  bytes,
  display,
  onError,
}: {
  bytes?: Uint8Array;
  display: Display;
  onError: (s: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    axes = useRef<SVGSVGElement>(null);
  const viewer = useRef<ReturnType<typeof create> | null>(null);
  useEffect(() => {
    try {
      viewer.current = create(
        host.current!,
        axes.current!,
        new T.WebGLRenderer({ alpha: true, antialias: true }),
      );
    } catch {
      onError("3D preview requires WebGL 2. You can still edit and export.");
    }
    return () => viewer.current?.destroy();
  }, [onError]);
  useEffect(() => viewer.current?.update(display), [display]);
  useEffect(() => {
    let cancelled = false;
    if (!bytes) {
      viewer.current?.load(null);
      return;
    }
    new GLTFLoader()
      .parseAsync(bytes.slice().buffer, "")
      .then(({ scene }) => {
        if (cancelled) dispose(scene);
        else viewer.current?.load(scene);
      })
      .catch((e) => onError(String(e)));
    return () => {
      cancelled = true;
    };
  }, [bytes, onError]);
  return (
    <>
      <div className="host" ref={host} aria-label="3D preview" />
      <svg className="axes" ref={axes} viewBox="-44 -44 88 88">
        {["#f25454", "#25ad78", "#3987ff"].map((color, i) => (
          <g key={color}>
            <line stroke={color} strokeWidth="2.4" />
            <text
              fill={color}
              textAnchor="middle"
              dy="4"
              fontWeight="700"
              fontSize="13"
            >
              {"XYZ"[i]}
            </text>
          </g>
        ))}
        <circle r="4" fill="currentColor" />
      </svg>
    </>
  );
}
