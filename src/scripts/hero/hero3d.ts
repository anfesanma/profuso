/**
 * Hero 3D de PROFUSO: un terreno escaneado que la cámara recorre al bajar.
 * Paradas en el orden de servicios: solar, agua, telecomunicaciones y eléctrica.
 *
 * Basado en landing-pro (references/profundidad.md, assets/depth.mjs):
 * - un solo progreso, el del scroll del documento (scene.ts);
 * - el póster del HTML queda visible sin WebGL, con movimiento reducido o si el contexto se pierde;
 * - fuera de pantalla o con la pestaña oculta no se dibuja; al desmontar se libera la GPU.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  MathUtils,
  NormalBlending,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { mountScene, clamp01 } from "./scene";
import { buildCloud, R, SOLAR, AGUA, TELECOM, ELECTRICA, type Vec3 } from "./terrain";

/* ---------- recorrido ---------- */

/** Progreso de cada fotograma clave: portada, cuatro paradas y salida. */
const KEYS = [0, 0.2, 0.4, 0.6, 0.8, 1];
const HOLD = 0.045; // la cámara se detiene un tramo en cada parada
const STOP_LAYER = [0, SOLAR, AGUA, TELECOM, ELECTRICA, 0];
const FOV = 38;

const smooth = (t: number) => t * t * (3 - 2 * t);
/** Progreso del scroll -> parámetro del raíl, con pausas en cada parada. */
function warp(p: number) {
  const n = KEYS.length - 1;
  for (let k = 0; k < n; k++) {
    if (p <= KEYS[k + 1]) {
      const a = KEYS[k] + (k === 0 ? 0 : HOLD);
      const b = KEYS[k + 1] - (k + 1 === n ? 0 : HOLD);
      return (k + smooth(clamp01((p - a) / (b - a)))) / n;
    }
  }
  return 1;
}
/** Parada visible para el progreso dado, o -1 en los tramos de vuelo. */
export function stopAt(p: number) {
  const k = Math.round(p * (KEYS.length - 1));
  return Math.abs(p - KEYS[k]) < 0.075 ? k : -1;
}
/** Posición de scroll que deja la escena en la parada k. */
export function scrollForStop(root: HTMLElement, stage: HTMLElement, k: number) {
  const top = root.getBoundingClientRect().top + window.scrollY;
  return top + KEYS[k] * (root.offsetHeight - stage.offsetHeight);
}

/** Desplazamiento esférico alrededor de un punto: ángulo, elevación y distancia. */
const orbit = (at: Vec3, theta: number, pitch: number, dist: number) =>
  new Vector3(
    at[0] + dist * Math.cos(pitch) * Math.sin(theta),
    at[1] + dist * Math.sin(pitch),
    at[2] + dist * Math.cos(pitch) * Math.cos(theta),
  );

/* ---------- color desde los tokens del tema ---------- */

type RGB = [number, number, number];
function readColor(name: string, fallback: RGB): RGB {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (!raw) return fallback;
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.fillStyle = "#ff00ff";
    ctx.fillStyle = raw;
    if (ctx.fillStyle === "#ff00ff") return fallback;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0] / 255, d[1] / 255, d[2] / 255];
  } catch {
    return fallback;
  }
}

/* ---------- material de puntos ---------- */

const vertex = /* glsl */ `
  attribute float aTone;
  attribute float aLayer;
  uniform vec3 uLo; uniform vec3 uMid; uniform vec3 uHi; uniform vec3 uAccent;
  uniform float uScale; uniform float uMaxSize; uniform float uMinSize;
  uniform float uFocus; uniform float uFocusAmt;
  uniform float uFadeNear; uniform float uFadeFar;
  uniform float uSweep; uniform float uR; uniform float uDim;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float depth = -mv.z;
    float size = clamp(uScale / depth, uMinSize, uMaxSize);

    float t = aTone;
    vec3 col = t < 0.55 ? mix(uLo, uMid, t / 0.55) : mix(uMid, uHi, (t - 0.55) / 0.45);

    float edge = 1.0 - smoothstep(0.74, 1.0, length(position.xz) / uR);
    float a = edge * (1.0 - 0.6 * smoothstep(uFadeNear, uFadeFar, depth));

    // barrido del escáner
    float s = dot(position.xz, vec2(0.82, 0.57));
    float lift = clamp(1.0 - abs(s - uSweep) / 11.0, 0.0, 1.0);
    lift *= lift;
    col = mix(col, uHi, lift * 0.6);
    a = min(1.0, a + lift * 0.25 * edge);

    // capa señalada: la del servicio de la parada
    bool sub = aLayer > 4.5;
    float layer = sub ? 2.0 : aLayer;
    bool found = uFocus > 0.5 && abs(layer - uFocus) < 0.5;
    if (found) {
      col = mix(col, uAccent, uFocusAmt);
      a = mix(a, min(1.0, a * 1.4 + 0.3), uFocusAmt);
      size = mix(size, max(size, uMinSize * 2.0), uFocusAmt);
    } else if (uFocus > 0.5) {
      a *= 1.0 - uDim * uFocusAmt;
    }
    // lo subterráneo solo se ve cuando se señala el agua
    if (sub) a *= found ? uFocusAmt : 0.12;

    vColor = col;
    vAlpha = a;
    gl_PointSize = size;
    if (a < 0.015) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;

const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(vColor, vAlpha * (1.0 - smoothstep(0.28, 0.5, d)));
  }
`;

/* ---------- motor ---------- */

export function mountHero3D(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>("[data-stage]");
  const canvas = root.querySelector<HTMLCanvasElement>("canvas[data-depth]");
  if (!stage || !canvas) return () => {};

  const callouts = new Map<number, HTMLElement>();
  root.querySelectorAll<HTMLElement>("[data-callout]").forEach((el) => callouts.set(Number(el.dataset.callout), el));
  const cards = Array.from(root.querySelectorAll<HTMLElement>("[data-stop]"));
  const navButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-go]"));

  let renderer: WebGLRenderer | null = null;
  let scene: Scene | null = null;
  let camera: PerspectiveCamera | null = null;
  let material: ShaderMaterial | null = null;
  let eyes: Vector3[] = [];
  let aims: Vector3[] = [];
  let anchors: Record<number, Vec3> = {};

  let frame = 0;
  let last = 0;
  let goal = 0;
  let at = 0;
  let fresh = true;
  let seen = true;
  let lost = false;
  let focusAmt = 0;
  let focus = 0;
  let shownStop = -2;
  let pointerX = 0;
  let pointerY = 0;
  let tiltX = 0;
  let tiltY = 0;
  let width = 1;
  let height = 1;
  let copyBottom = 0;

  const eye = new Vector3();
  const aim = new Vector3();
  const tmp = new Vector3();
  const UP = new Vector3(0, 1, 0);
  const wide = () => width > 900;

  function applyTheme() {
    if (!material) return;
    const u = material.uniforms;
    u.uLo.value.set(...readColor("--point-lo", [0.26, 0.33, 0.42]));
    u.uMid.value.set(...readColor("--point-mid", [0.5, 0.59, 0.67]));
    u.uHi.value.set(...readColor("--point-hi", [0.91, 0.96, 0.98]));
    u.uAccent.value.set(...readColor("--color-accent", [0.25, 0.63, 0.86]));
    const light = document.documentElement.dataset.theme === "light";
    // En oscuro los puntos suman luz; en claro se pintan como tinta.
    material.blending = light ? NormalBlending : AdditiveBlending;
    u.uDim.value = light ? 0.6 : 0.55;
    material.needsUpdate = true;
  }

  function buildRail() {
    // Ángulo base de la vista general y cada parada con su encuadre
    const T = -2.55;
    const center: Vec3 = [0, 8, 0];
    const a = anchors;
    const spots: Array<[Vec3, number, number, number]> = [
      [center, T, 0.5, 205],
      [a[SOLAR], T + 0.35, 0.42, 48],
      [[a[AGUA][0] - 4, a[AGUA][1] - 13, a[AGUA][2] + 2], T + 0.3, 0.16, 74],
      [a[TELECOM], T - 0.05, 0.08, 68],
      [a[ELECTRICA], T - 0.4, 0.24, 64],
      [[0, 0, 0], T - 0.7, 1.05, 250],
    ];
    eyes = spots.map(([p, th, pi, d]) => orbit(p, th, pi, d));
    aims = spots.map(([p]) => new Vector3(...p));
  }

  /** Interpolación Catmull-Rom centrípeta simple entre fotogramas clave. */
  function sample(list: Vector3[], t: number, out: Vector3) {
    const n = list.length - 1;
    const f = Math.min(n - 1e-6, Math.max(0, t * n));
    const i = Math.floor(f);
    const u = f - i;
    const p0 = list[Math.max(0, i - 1)];
    const p1 = list[i];
    const p2 = list[i + 1];
    const p3 = list[Math.min(n, i + 2)];
    const u2 = u * u;
    const u3 = u2 * u;
    for (const c of ["x", "y", "z"] as const) {
      out[c] =
        0.5 *
        (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u3);
    }
    return out;
  }

  function size() {
    if (!renderer || !camera || !material) return;
    width = stage!.clientWidth;
    height = stage!.clientHeight;
    const copy = root.querySelector<HTMLElement>(".vx-hero__copy");
    copyBottom = copy ? copy.getBoundingClientRect().bottom - stage!.getBoundingClientRect().top : height * 0.5;
    root.style.setProperty("--copy-end", `${Math.round(copyBottom)}px`);
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // En retrato conservar el campo horizontal de un encuadre 4:3 para no perder el sujeto.
    const aspect = Math.max(camera.aspect, 4 / 3);
    const half = (Math.tan(MathUtils.degToRad(FOV) / 2) * aspect) / camera.aspect;
    camera.fov = MathUtils.radToDeg(2 * Math.atan(half));
    camera.updateProjectionMatrix();
    const focal = (height * dpr) / 2 / Math.tan(MathUtils.degToRad(camera.fov) / 2);
    material.uniforms.uScale.value = 0.2 * focal;
    material.uniforms.uMinSize.value = 1.1 * dpr;
    material.uniforms.uMaxSize.value = 3.4 * dpr;
  }

  function open() {
    if (renderer || root.hasAttribute("data-depth-error")) return;
    try {
      renderer = new WebGLRenderer({ canvas: canvas!, antialias: false, alpha: true, powerPreference: "high-performance" });
      renderer.setClearColor(0x000000, 0);
      scene = new Scene();
      camera = new PerspectiveCamera(FOV, 1, 0.5, 900);

      const cloud = buildCloud(window.innerWidth > 700);
      anchors = cloud.anchors;
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(cloud.position, 3));
      geometry.setAttribute("aTone", new BufferAttribute(cloud.tone, 1));
      geometry.setAttribute("aLayer", new BufferAttribute(cloud.layer, 1));
      material = new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uLo: { value: new Vector3() },
          uMid: { value: new Vector3() },
          uHi: { value: new Vector3(1, 1, 1) },
          uAccent: { value: new Vector3(0, 0.5, 1) },
          uScale: { value: 200 },
          uMinSize: { value: 1 },
          uMaxSize: { value: 4 },
          uFocus: { value: 0 },
          uFocusAmt: { value: 0 },
          uFadeNear: { value: 150 },
          uFadeFar: { value: 400 },
          uSweep: { value: 0 },
          uR: { value: R },
          uDim: { value: 0.55 },
        },
      });
      applyTheme();
      const points = new Points(geometry, material);
      points.frustumCulled = false;
      scene.add(points);
      buildRail();
      size();
    } catch (error) {
      fail(error);
    }
  }

  function fail(error?: unknown) {
    close();
    root.setAttribute("data-depth-error", "");
    if (error) console.warn("Escena 3D desactivada.", error);
  }

  function syncDom(p: number) {
    // portada que se retira al empezar el recorrido y escena que se apaga al salir
    root.style.setProperty("--intro", (1 - smooth(clamp01((p - 0.02) / 0.1))).toFixed(3));
    root.style.setProperty("--outro", smooth(clamp01((p - 0.9) / 0.1)).toFixed(3));
    const k = stopAt(p);
    if (k !== shownStop) {
      shownStop = k;
      root.dataset.stop = String(k);
      cards.forEach((card) => (card.dataset.on = String(Number(card.dataset.stop) === k)));
      navButtons.forEach((b) => {
        if (Number(b.dataset.go) === k) b.setAttribute("aria-current", "step");
        else b.removeAttribute("aria-current");
      });
    }
  }

  function draw(now: number) {
    frame = 0;
    if (!renderer || !camera || !scene || !material || lost) return;
    const dt = last ? Math.min(64, now - last) : 16.7;
    last = now;
    const rate = 1 - Math.pow(1 - 0.1, dt / 16.7);
    at = fresh ? goal : at + (goal - at) * rate;
    if (Math.abs(goal - at) < 0.0004) at = goal;
    fresh = false;

    const time = now / 1000;
    // la mirada llega antes que la cámara
    sample(eyes, warp(at), eye);
    sample(aims, warp(Math.min(1, at + 0.025)), aim);

    // deriva lenta alrededor del sujeto y respuesta al puntero
    tiltX += (pointerX - tiltX) * Math.min(1, dt / 300);
    tiltY += (pointerY - tiltY) * Math.min(1, dt / 300);
    const drift = 0.06 * Math.sin(time * 0.11) + tiltX * 0.08;
    tmp.copy(eye).sub(aim);
    tmp.applyAxisAngle(UP, drift);
    eye.copy(aim).add(tmp);
    eye.y += tiltY * tmp.length() * 0.03;
    camera.position.copy(eye);
    camera.lookAt(aim);

    // encuadre: en escritorio el sujeto a la derecha del texto; en móvil, lejos de la tarjeta
    const intro = 1 - smooth(clamp01(at / 0.15));
    if (wide()) camera.setViewOffset(width, height, -width * (0.2 - 0.04 * (1 - intro)), -height * 0.04 * intro, width, height);
    else {
      // portada: el sujeto en el hueco bajo el texto; paradas: entre la navegación y la tarjeta
      const below = Math.min(height * 0.88, Math.max(height * 0.6, (copyBottom + height) / 2));
      const shift = (below - height / 2) * intro - height * 0.14 * (1 - intro);
      camera.setViewOffset(width, height, 0, -shift, width, height);
    }

    // capa señalada
    const k = stopAt(at);
    const target = k > 0 ? STOP_LAYER[k] : 0;
    if (target) focus = target;
    focusAmt += ((target ? 1 : 0) - focusAmt) * Math.min(1, dt / 160);

    const u = material.uniforms;
    const dist = eye.distanceTo(aim);
    u.uFocus.value = focus;
    u.uFocusAmt.value = focusAmt;
    u.uFadeNear.value = dist * 0.75;
    u.uFadeFar.value = dist * 2.4;
    u.uSweep.value = -R * 1.25 + ((time % 7.5) / 7.5) * R * 2.5;

    renderer.render(scene, camera);
    syncDom(at);
    placeCallouts(k);

    if (!root.hasAttribute("data-depth-ready")) root.setAttribute("data-depth-ready", "");
    if (seen && !document.hidden) kick();
  }

  function placeCallouts(k: number) {
    if (!camera) return;
    callouts.forEach((el, id) => {
      const anchor = anchors[id];
      const show = !!anchor && k > 0 && STOP_LAYER[k] === id && focusAmt > 0.6;
      if (!show) {
        el.dataset.on = "false";
        return;
      }
      tmp.set(anchor[0], anchor[1], anchor[2]).project(camera!);
      const sx = ((tmp.x + 1) / 2) * width;
      const sy = ((1 - tmp.y) / 2) * height;
      const inView = tmp.z < 1 && sx > 24 && sx < width - 200 && sy > 120 && sy < height - 40;
      el.dataset.on = String(inView);
      el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
    });
  }

  function kick() {
    if (!frame && renderer && !lost) frame = requestAnimationFrame(draw);
  }

  function close() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    fresh = true;
    shownStop = -2;
    root.removeAttribute("data-depth-ready");
    root.removeAttribute("data-stop");
    root.style.removeProperty("--intro");
    root.style.removeProperty("--outro");
    root.style.removeProperty("--copy-end");
    cards.forEach((c) => delete c.dataset.on);
    navButtons.forEach((b) => b.removeAttribute("aria-current"));
    callouts.forEach((el) => (el.dataset.on = "false"));
    if (!renderer) return;
    scene?.traverse((node) => {
      const n = node as Points;
      n.geometry?.dispose();
      (n.material as ShaderMaterial | undefined)?.dispose();
    });
    renderer.dispose();
    renderer = null;
    scene = null;
    camera = null;
    material = null;
  }

  /* eventos */
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    root.removeAttribute("data-depth-ready");
  };
  const onBack = () => {
    lost = false;
    size();
    kick();
  };
  const wake = () => {
    last = 0;
    kick();
  };
  const onTheme = () => {
    applyTheme();
    kick();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    pointerY = (e.clientY / window.innerHeight) * 2 - 1;
  };
  const onLeave = () => {
    pointerX = 0;
    pointerY = 0;
  };
  const go = (e: Event) => {
    const k = Number((e.currentTarget as HTMLElement).dataset.go);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: scrollForStop(root, stage, k), behavior: reduce ? "auto" : "smooth" });
  };
  // Un enlace de una tarjeta oculta que recibe el foco lleva el recorrido a su parada.
  const onFocusIn = (e: FocusEvent) => {
    if (!root.hasAttribute("data-scrub")) return;
    const card = (e.target as HTMLElement).closest<HTMLElement>("[data-stop]");
    if (!card || card.dataset.on === "true") return;
    window.scrollTo({ top: scrollForStop(root, stage, Number(card.dataset.stop)), behavior: "auto" });
  };

  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onBack);
  document.addEventListener("visibilitychange", wake);
  document.addEventListener("vx:theme", onTheme);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerleave", onLeave);
  root.addEventListener("focusin", onFocusIn);
  navButtons.forEach((b) => b.addEventListener("click", go));
  const io = new IntersectionObserver(
    ([entry]) => {
      seen = entry.isIntersecting;
      wake();
    },
    { rootMargin: "25% 0px" },
  );
  io.observe(root);
  const ro = new ResizeObserver(() => {
    size();
    kick();
  });
  ro.observe(stage);

  // mountScene decide cuándo hay recorrido. Al apagarse se libera la GPU y queda el póster.
  const release = mountScene(
    root,
    (p) => {
      goal = p;
      open();
      kick();
    },
    close,
  );

  return () => {
    release();
    io.disconnect();
    ro.disconnect();
    document.removeEventListener("visibilitychange", wake);
    document.removeEventListener("vx:theme", onTheme);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onBack);
    stage.removeEventListener("pointermove", onMove);
    stage.removeEventListener("pointerleave", onLeave);
    root.removeEventListener("focusin", onFocusIn);
    navButtons.forEach((b) => b.removeEventListener("click", go));
    close();
    root.removeAttribute("data-depth-error");
  };
}
