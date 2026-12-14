/**
 * Nube de puntos del hero (tema Vantage).
 * Un terreno colombiano escaneado: solo puntos, sin líneas ni brillos.
 * Altura -> color (tokens --point-lo/mid/hi), un barrido que ilumina,
 * capas reales (energía, telecomunicaciones, agua) que se encienden y apagan.
 * Lima (--color-accent) = lo encontrado: la capa que se señala.
 */

const TERRENO = 0;
const ENERGIA = 1;
const TELECOM = 2;
const AGUA = 3;
type LayerId = 0 | 1 | 2 | 3;

const R = 80; // media extensión del terreno (unidades de mundo)
const D = 215; // distancia de cámara
const PITCH = 0.5;
const REV_SECONDS = 120; // una vuelta cada dos minutos
const SWEEP_PERIOD = 7.5; // segundos entre barridos
const YCEN = 8;

interface Cloud {
  n: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  layer: Uint8Array;
  tone: Float32Array; // 0..1 altura normalizada
  anchors: Record<number, [number, number, number]>;
}

/* ---------- utilidades ---------- */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function makeNoise(seed: number) {
  const rnd = mulberry32(seed);
  const SIZE = 64;
  const grid = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const at = (ix: number, iz: number) => grid[((iz & (SIZE - 1)) * SIZE) + (ix & (SIZE - 1))];
  const value = (x: number, z: number) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const a = at(ix, iz);
    const b = at(ix + 1, iz);
    const c = at(ix, iz + 1);
    const d = at(ix + 1, iz + 1);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  };
  return (x: number, z: number) => {
    let amp = 1;
    let f = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < 4; o++) {
      sum += value(x * f, z * f) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / norm;
  };
}

/* ---------- escena ---------- */

function buildCloud(): Cloud {
  const noise = makeNoise(20190);
  const rnd = mulberry32(7);

  const riverX = (z: number) => -6 + 16 * Math.sin(z * 0.05 + 0.4);
  const heightAt = (x: number, z: number) => {
    const base = noise(x * 0.024 + 5, z * 0.024 + 9) * 9;
    const slope = (x * 0.5 + z * 0.3) * 0.05;
    const dr = Math.abs(x - riverX(z));
    const carve = 2.6 * Math.exp(-((dr / 6) * (dr / 6)));
    return base + slope - carve;
  };

  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const ls: number[] = [];
  const push = (x: number, y: number, z: number, l: LayerId) => {
    xs.push(x);
    ys.push(y);
    zs.push(z);
    ls.push(l);
  };
  const line = (
    a: [number, number, number],
    b: [number, number, number],
    l: LayerId,
    step = 0.22,
  ) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, l);
    }
  };
  const anchors: Record<number, [number, number, number]> = {};

  // Terreno: filas de escaneo, densas a lo largo y espaciadas entre filas
  for (let gz = -R; gz <= R; gz += 0.72) {
    const z = gz + (rnd() - 0.5) * 0.12;
    for (let gx = -R; gx <= R; gx += 0.3) {
      const x = gx + (rnd() - 0.5) * 0.1;
      push(x, heightAt(x, z), z, TERRENO);
    }
  }

  // Agua: cauce del río (cinta de puntos) y un tanque con su tubería
  for (let z = -R; z <= R; z += 0.34) {
    const rx = riverX(z);
    for (let dx = -4.5; dx <= 4.5; dx += 0.7) {
      push(rx + dx, heightAt(rx, z) + 1.5, z, AGUA);
    }
  }
  {
    const tz = -16;
    const tx = riverX(tz) + 15;
    const base = heightAt(tx, tz);
    const rad = 5;
    for (let row = 0; row <= 9; row++) {
      for (let k = 0; k < 90; k++) {
        const ang = (k / 90) * Math.PI * 2;
        push(tx + Math.cos(ang) * rad, base + row * 0.9, tz + Math.sin(ang) * rad, AGUA);
      }
    }
    for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * Math.PI * 2;
      line([tx, base + 8.1, tz], [tx + Math.cos(ang) * rad, base + 8.1, tz + Math.sin(ang) * rad], AGUA, 0.3);
    }
    line([tx - rad, base + 0.4, tz], [riverX(tz) + 4, heightAt(riverX(tz), tz) + 1.6, tz], AGUA, 0.25);
    anchors[AGUA] = [tx, base + 8.4, tz];
  }

  // Energía: línea de transmisión con torres de celosía, conductores y una subestación
  {
    const ax = -R * 0.9;
    const az = 6;
    const bx = R * 0.9;
    const bz = -28;
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    const px = -dz;
    const pz = dx;
    const towers = 6;
    const H = 17;
    const tips: Array<Array<[number, number, number]>> = [];

    for (let t = 0; t < towers; t++) {
      const u = t / (towers - 1);
      const cx = ax + (bx - ax) * u;
      const cz = az + (bz - az) * u;
      const gy = heightAt(cx, cz) - 0.4;
      const w0 = 2.8;
      const w1 = 0.8;
      const w = (h: number) => w0 - ((w0 - w1) * h) / H;
      const P = (a: number, b: number, h: number): [number, number, number] => [
        cx + dx * a + px * b,
        gy + h,
        cz + dz * a + pz * b,
      ];
      const corners: Array<[number, number]> = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      const levels = 6;
      // patas
      for (const [sx, sz] of corners) line(P(sx * w0, sz * w0, 0), P(sx * w1, sz * w1, H), ENERGIA);
      // anillos y diagonales
      for (let i = 0; i <= levels; i++) {
        const h = (H * i) / levels;
        for (let c = 0; c < 4; c++) {
          const [ax1, az1] = corners[c];
          const [bx1, bz1] = corners[(c + 1) % 4];
          line(P(ax1 * w(h), az1 * w(h), h), P(bx1 * w(h), bz1 * w(h), h), ENERGIA);
          if (i < levels) {
            const h2 = (H * (i + 1)) / levels;
            line(P(ax1 * w(h), az1 * w(h), h), P(bx1 * w(h2), bz1 * w(h2), h2), ENERGIA);
            line(P(bx1 * w(h), bz1 * w(h), h), P(ax1 * w(h2), az1 * w(h2), h2), ENERGIA);
          }
        }
      }
      // crucetas
      line(P(0, -8, H), P(0, 8, H), ENERGIA);
      line(P(0, -6, H - 5.5), P(0, 6, H - 5.5), ENERGIA);
      line(P(0, -8, H), P(0, 0, H + 2.4), ENERGIA);
      line(P(0, 8, H), P(0, 0, H + 2.4), ENERGIA);
      tips.push([P(0, -8, H - 0.3), P(0, 8, H - 0.3), P(0, -6, H - 5.8), P(0, 6, H - 5.8), P(0, 0, H + 2.4)]);
      if (t === 2) anchors[ENERGIA] = P(0, 0, H + 2.6);
    }
    // conductores con catenaria
    for (let t = 0; t < towers - 1; t++) {
      for (let k = 0; k < tips[t].length; k++) {
        const a = tips[t][k];
        const b = tips[t + 1][k];
        const spanLen = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const n = Math.round(spanLen / 0.24);
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const sag = (k === 4 ? 1.8 : 3.8) * 4 * u * (1 - u);
          push(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag, a[2] + (b[2] - a[2]) * u, ENERGIA);
        }
      }
    }
    // subestación: caja en alambre con losa y bloque macizo
    const sx = -18;
    const sz = 22;
    const sy = heightAt(sx, sz);
    const w = 9;
    const d = 7;
    const hh = 5.5;
    const box = (hgt: number): Array<[number, number, number]> => [
      [sx - w, sy + hgt, sz - d],
      [sx + w, sy + hgt, sz - d],
      [sx + w, sy + hgt, sz + d],
      [sx - w, sy + hgt, sz + d],
    ];
    const base = box(0);
    const top = box(hh);
    for (let c = 0; c < 4; c++) {
      line(base[c], base[(c + 1) % 4], ENERGIA);
      line(top[c], top[(c + 1) % 4], ENERGIA);
      line(base[c], top[c], ENERGIA);
    }
    for (let k = -w; k <= w; k += 1.5) line([sx + k, sy + hh, sz - d], [sx + k, sy + hh, sz + d], ENERGIA, 0.3);
    for (let k = -d; k <= d; k += 1.5) line([sx - w, sy + hh, sz + k], [sx + w, sy + hh, sz + k], ENERGIA, 0.3);
    for (let k = 0; k < 2400; k++) {
      push(sx - 2.5 + rnd() * 5, sy + rnd() * (hh - 0.4), sz - 2.5 + rnd() * 5, ENERGIA);
    }
  }

  // Telecomunicaciones: torres arriostradas con antenas y platos
  const mastSpots: Array<[number, number]> = [
    [34, 20],
    [-46, -30],
  ];
  mastSpots.forEach(([mx, mz], idx) => {
    const gy = heightAt(mx, mz) - 0.3;
    const H = 30;
    const w0 = 3;
    const w1 = 0.9;
    const w = (h: number) => w0 - ((w0 - w1) * h) / H;
    const ang0 = 0.5;
    const leg = (i: number, h: number): [number, number, number] => {
      const a = (i / 3) * Math.PI * 2 + ang0;
      return [mx + Math.cos(a) * w(h), gy + h, mz + Math.sin(a) * w(h)];
    };
    for (let i = 0; i < 3; i++) line(leg(i, 0), leg(i, H), TELECOM);
    const levels = 9;
    for (let l = 0; l <= levels; l++) {
      const h = (H * l) / levels;
      for (let i = 0; i < 3; i++) {
        line(leg(i, h), leg((i + 1) % 3, h), TELECOM);
        if (l < levels) {
          const h2 = (H * (l + 1)) / levels;
          line(leg(i, h), leg((i + 1) % 3, h2), TELECOM);
          line(leg((i + 1) % 3, h), leg(i, h2), TELECOM);
        }
      }
    }
    line([mx, gy + H, mz], [mx, gy + H + 7, mz], TELECOM);
    // antenas de panel
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + ang0 + 0.5;
      const cx = mx + Math.cos(a) * 2.2;
      const cz = mz + Math.sin(a) * 2.2;
      line([cx, gy + H - 6, cz], [cx, gy + H - 1.5, cz], TELECOM, 0.18);
      line([cx + Math.cos(a + 1.57) * 0.5, gy + H - 6, cz + Math.sin(a + 1.57) * 0.5], [cx + Math.cos(a + 1.57) * 0.5, gy + H - 1.5, cz + Math.sin(a + 1.57) * 0.5], TELECOM, 0.18);
    }
    // platos
    for (const hh of [H - 12, H - 17]) {
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2;
        push(mx + Math.cos(a) * 2.6 + 3.2, gy + hh + Math.sin(a) * 2.6, mz, TELECOM);
      }
    }
    if (idx === 0) anchors[TELECOM] = [mx, gy + H + 7.4, mz];
  });

  const n = xs.length;
  const cloud: Cloud = {
    n,
    x: Float32Array.from(xs),
    y: Float32Array.from(ys),
    z: Float32Array.from(zs),
    layer: Uint8Array.from(ls),
    tone: new Float32Array(n),
    anchors,
  };
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    lo = Math.min(lo, cloud.y[i]);
    hi = Math.max(hi, cloud.y[i]);
  }
  for (let i = 0; i < n; i++) {
    // estructuras claras, terreno oscuro: el tono sube con la altura
    cloud.tone[i] = Math.pow((cloud.y[i] - lo) / (hi - lo), 0.7);
  }
  return cloud;
}

/* ---------- color desde tokens ---------- */

type RGB = [number, number, number];

function readColor(varName: string, fallback: RGB): RGB {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    if (!raw) return fallback;
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.fillStyle = "#ff00ff";
    ctx.fillStyle = raw;
    if (ctx.fillStyle === "#ff00ff") return fallback;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
  } catch {
    return fallback;
  }
}

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/* ---------- motor ---------- */

interface Engine {
  destroy(): void;
}

export function initPointCloud(root: HTMLElement): Engine | null {
  const canvas = root.querySelector<HTMLCanvasElement>("canvas");
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cloud = buildCloud();

  const lo = readColor("--point-lo", [66, 84, 108]);
  const mid = readColor("--point-mid", [128, 150, 172]);
  const hi = readColor("--point-hi", [232, 244, 250]);
  const lime = readColor("--color-accent", [64, 160, 220]);

  const LUT = 64;
  const lut: RGB[] = [];
  for (let i = 0; i < LUT; i++) {
    const t = i / (LUT - 1);
    lut.push(t < 0.55 ? mix(lo, mid, t / 0.55) : mix(mid, hi, (t - 0.55) / 0.45));
  }

  const callouts = new Map<number, HTMLElement>();
  root.querySelectorAll<HTMLElement>("[data-callout]").forEach((el) => callouts.set(Number(el.dataset.callout), el));
  const scope = root.closest<HTMLElement>("[data-stage]") ?? root;
  const switches = Array.from(scope.querySelectorAll<HTMLButtonElement>("[data-layer]"));

  const target: Record<number, number> = { [ENERGIA]: 1, [TELECOM]: 1, [AGUA]: 1 };
  const alpha: Record<number, number> = { [ENERGIA]: 1, [TELECOM]: 1, [AGUA]: 1 };
  let hover: LayerId | 0 = 0;
  let focusAmt = 0;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let img: ImageData | null = null;
  let buf: Uint32Array | null = null;

  let yawBase = 0.6;
  let tiltX = 0;
  let tiltY = 0;
  let tiltTX = 0;
  let tiltTY = 0;
  let raf = 0;
  let running = false;
  let visible = true;
  let last = performance.now();
  let clock = 0;

  const resize = () => {
    const rect = root.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    img = ctx.createImageData(canvas.width, canvas.height);
    buf = new Uint32Array(img.data.buffer);
    draw();
  };

  const project = (x: number, y: number, z: number, yaw: number, pitch: number, F: number, cx: number, cy: number) => {
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const x1 = x * cs - z * sn;
    const z1 = x * sn + z * cs;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const yv = (y - YCEN) * cp + z1 * sp;
    const dv = D + z1 * cp - (y - YCEN) * sp;
    const s = F / dv;
    return { sx: cx + x1 * s, sy: cy - yv * s, s, x1, dv };
  };

  const draw = () => {
    if (!img || !buf) return;
    buf.fill(0);

    const W = canvas.width;
    const H = canvas.height;
    const yaw = yawBase + tiltX;
    const pitch = PITCH + tiltY;
    const wide = width > 900;
    const F = (D * W * (wide ? 0.64 : 0.9)) / (2 * R);
    const cx = W * (wide ? 0.69 : 0.5);
    const cy = H * (wide ? 0.63 : 0.58);

    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);

    const sweepT = reduced ? 0.42 : (clock % SWEEP_PERIOD) / SWEEP_PERIOD;
    const sweepPos = -R * 1.25 + sweepT * R * 2.5;
    const sweepW = 11;

    const dim = 1 - 0.5 * focusAmt;

    for (let i = 0; i < cloud.n; i++) {
      const layer = cloud.layer[i] as LayerId;
      let la = 1;
      if (layer !== TERRENO) {
        la = alpha[layer];
        if (la < 0.03) continue;
      }

      const x = cloud.x[i];
      const z = cloud.z[i];
      const y = cloud.y[i] - YCEN;
      const x1 = x * cs - z * sn;
      const z1 = x * sn + z * cs;
      const yv = y * cp + z1 * sp;
      const dv = D + z1 * cp - y * sp;
      const s = F / dv;
      const px = (cx + x1 * s) | 0;
      const py = (cy - yv * s) | 0;

      let size = s > 14 ? 2 : 1;
      if (px < 0 || py < 0 || px >= W - 3 || py >= H - 3) continue;

      const r = Math.hypot(x, z) / R;
      const edge = 1 - smooth(0.74, 1.0, r);
      if (edge <= 0.02) continue;
      const depth = 1 - 0.5 * clamp((dv - (D - R)) / (2 * R), 0, 1);

      let a = depth * edge * la;
      const found = hover !== 0 && layer === hover;
      if (hover !== 0 && !found) a *= dim;

      const lift = Math.max(0, 1 - Math.abs(x1 * 0.82 + z1 * 0.57 - sweepPos) / sweepW);
      const lift2 = lift * lift;

      let c = lut[(cloud.tone[i] * (LUT - 1)) | 0];
      if (lift2 > 0.01) {
        c = mix(c, hi, lift2 * 0.6);
        a = Math.min(1, a + lift2 * 0.25);
      }
      if (found) {
        c = lime;
        a = Math.min(1, a * 1.4 + 0.2);
        size = Math.max(size, 2);
      }

      const A = (clamp(a, 0, 1) * 255) | 0;
      if (A < 6) continue;
      const packed = ((A << 24) | (((c[2] | 0) & 255) << 16) | (((c[1] | 0) & 255) << 8) | ((c[0] | 0) & 255)) >>> 0;
      for (let oy = 0; oy < size; oy++) {
        const row = (py + oy) * W + px;
        for (let ox = 0; ox < size; ox++) buf[row + ox] = packed;
      }
    }

    ctx.putImageData(img, 0, 0);

    // Tarjetas de medida: un punto, una guía y el nombre de lo escaneado
    callouts.forEach((el, id) => {
      const anchor = cloud.anchors[id];
      const shown = anchor && alpha[id] > 0.6 && (id !== AGUA || hover === id);
      if (!shown) {
        el.dataset.on = "false";
        return;
      }
      const p = project(anchor[0], anchor[1], anchor[2], yaw, pitch, F, cx, cy);
      const sx = p.sx / dpr;
      const sy = p.sy / dpr;
      const inView = sx > width * (wide ? 0.5 : 0.12) && sx < width - (wide ? 24 : 190) && sy > 140;
      el.dataset.on = inView ? "true" : "false";
      el.dataset.hot = String(hover === id);
      el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
    });
  };

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    yawBase += (dt * Math.PI * 2) / REV_SECONDS;
    tiltX += (tiltTX - tiltX) * Math.min(1, dt * 3);
    tiltY += (tiltTY - tiltY) * Math.min(1, dt * 3);
    for (const l of [ENERGIA, TELECOM, AGUA]) {
      alpha[l] += (target[l] - alpha[l]) * Math.min(1, dt * 7);
    }
    focusAmt += ((hover !== 0 ? 1 : 0) - focusAmt) * Math.min(1, dt * 8);
    draw();
    raf = running ? requestAnimationFrame(frame) : 0;
  };

  const start = () => {
    if (reduced || running || !visible || document.hidden) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  // Redibujo puntual cuando el movimiento está reducido
  const redrawStill = () => {
    if (!reduced) return;
    for (const l of [ENERGIA, TELECOM, AGUA]) alpha[l] = target[l];
    focusAmt = hover !== 0 ? 1 : 0;
    draw();
  };

  /* controles de capas */
  const setHover = (l: LayerId | 0) => {
    hover = l;
    redrawStill();
  };

  const cleanups: Array<() => void> = [];
  for (const sw of switches) {
    const id = Number(sw.dataset.layer) as LayerId;
    const onClick = () => {
      const on = sw.getAttribute("aria-checked") !== "true";
      sw.setAttribute("aria-checked", String(on));
      target[id] = on ? 1 : 0;
      if (!on && hover === id) setHover(0);
      redrawStill();
    };
    const enter = () => {
      if (sw.getAttribute("aria-checked") === "true") setHover(id);
    };
    const leave = () => setHover(0);
    sw.addEventListener("click", onClick);
    sw.addEventListener("pointerenter", enter);
    sw.addEventListener("focus", enter);
    sw.addEventListener("pointerleave", leave);
    sw.addEventListener("blur", leave);
    cleanups.push(() => {
      sw.removeEventListener("click", onClick);
      sw.removeEventListener("pointerenter", enter);
      sw.removeEventListener("focus", enter);
      sw.removeEventListener("pointerleave", leave);
      sw.removeEventListener("blur", leave);
    });
  }

  /* inclinación con el puntero */
  const onMove = (e: PointerEvent) => {
    if (reduced) return;
    const rect = scope.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    tiltTX = clamp(nx, -1, 1) * 0.1;
    tiltTY = clamp(ny, -1, 1) * -0.035;
  };
  const onLeave = () => {
    tiltTX = 0;
    tiltTY = 0;
  };
  scope.addEventListener("pointermove", onMove);
  scope.addEventListener("pointerleave", onLeave);

  const ro = new ResizeObserver(() => resize());
  ro.observe(root);

  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    },
    { threshold: 0 },
  );
  io.observe(root);

  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);

  resize();
  start();
  root.dataset.ready = "true";

  return {
    destroy() {
      stop();
      ro.disconnect();
      io.disconnect();
      scope.removeEventListener("pointermove", onMove);
      scope.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
      cleanups.forEach((fn) => fn());
    },
  };
}

/* ---------- arranque (compatible con ClientRouter) ---------- */

declare global {
  interface Window {
    __vxCloud?: Engine | null;
  }
}

function boot() {
  window.__vxCloud?.destroy();
  window.__vxCloud = null;
  const root = document.querySelector<HTMLElement>("[data-point-cloud]");
  if (root) window.__vxCloud = initPointCloud(root);
}

document.addEventListener("astro:page-load", boot);
// Al cambiar el tema se releen los colores de los tokens.
document.addEventListener("vx:theme", boot);
if (document.readyState !== "loading") boot();
else document.addEventListener("DOMContentLoaded", boot, { once: true });
