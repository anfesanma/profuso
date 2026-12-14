/**
 * Terreno escaneado del hero: solo puntos.
 * Capas en el orden de servicios de PROFUSO: solar, agua, telecomunicaciones y eléctrica.
 * Coordenadas en unidades de mundo, Y hacia arriba, terreno de -R a R en X y Z.
 */

export const TERRENO = 0;
export const SOLAR = 1;
export const AGUA = 2;
export const TELECOM = 3;
export const ELECTRICA = 4;
/** Agua bajo el terreno (revestimiento del pozo y acuífero): se enciende con la capa de agua. */
export const AGUA_SUB = 5;
export type LayerId = 0 | 1 | 2 | 3 | 4 | 5;

export const R = 80;

export type Vec3 = [number, number, number];

export interface Cloud {
  n: number;
  position: Float32Array; // x, y, z
  tone: Float32Array; // 0..1 altura normalizada
  layer: Float32Array; // id de capa
  /** Punto que la cámara mira en cada parada y donde se ancla la etiqueta. */
  anchors: Record<number, Vec3>;
}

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

function makeNoise(seed: number) {
  const rnd = mulberry32(seed);
  const SIZE = 64;
  const grid = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const at = (ix: number, iz: number) => grid[(iz & (SIZE - 1)) * SIZE + (ix & (SIZE - 1))];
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

/** dense = false reduce la densidad del terreno para teléfonos. */
export function buildCloud(dense = true): Cloud {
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
  const line = (a: Vec3, b: Vec3, l: LayerId, step = 0.22) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, l);
    }
  };
  const anchors: Record<number, Vec3> = {};

  // Terreno: filas de escaneo, densas a lo largo y espaciadas entre filas
  const rowStep = dense ? 0.72 : 0.95;
  const colStep = dense ? 0.3 : 0.42;
  for (let gz = -R; gz <= R; gz += rowStep) {
    const z = gz + (rnd() - 0.5) * 0.12;
    for (let gx = -R; gx <= R; gx += colStep) {
      const x = gx + (rnd() - 0.5) * 0.1;
      push(x, heightAt(x, z), z, TERRENO);
    }
  }

  /* ---------- Solar: campo de paneles inclinados con su caseta de inversores ---------- */
  {
    const x0 = 17;
    const z0 = 33;
    const rows = 4;
    const perRow = 5;
    const pw = 3.4; // ancho de un panel
    const pd = 2.2; // fondo inclinado
    const tilt = 0.32; // radianes
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < perRow; c++) {
        const cx = x0 + c * (pw + 0.5);
        const cz = z0 + r * 4.2;
        const gy = heightAt(cx + pw / 2, cz) + 1.2;
        // superficie del panel: retícula de celdas
        for (let u = 0; u <= pw; u += 0.28) {
          for (let v = 0; v <= pd; v += 0.28) {
            push(cx + u, gy + Math.sin(tilt) * v, cz + Math.cos(tilt) * v, SOLAR);
          }
        }
        // marco y patas
        line([cx, gy, cz], [cx + pw, gy, cz], SOLAR, 0.15);
        line([cx, gy + Math.sin(tilt) * pd, cz + Math.cos(tilt) * pd], [cx + pw, gy + Math.sin(tilt) * pd, cz + Math.cos(tilt) * pd], SOLAR, 0.15);
        line([cx + 0.3, gy - 1.2, cz + 0.2], [cx + 0.3, gy, cz + 0.2], SOLAR, 0.2);
        line([cx + pw - 0.3, gy - 1.2, cz + 0.2], [cx + pw - 0.3, gy, cz + 0.2], SOLAR, 0.2);
        line([cx + 0.3, gy - 1.2, cz + 1.9], [cx + 0.3, gy + Math.sin(tilt) * 1.9, cz + Math.cos(tilt) * 1.9], SOLAR, 0.2);
        line([cx + pw - 0.3, gy - 1.2, cz + 1.9], [cx + pw - 0.3, gy + Math.sin(tilt) * 1.9, cz + Math.cos(tilt) * 1.9], SOLAR, 0.2);
      }
    }
    // caseta de inversores
    const hx = x0 - 6;
    const hz = z0 + 6;
    const hy = heightAt(hx, hz);
    for (let k = 0; k < 900; k++) push(hx - 1.6 + rnd() * 3.2, hy + rnd() * 3, hz - 1.2 + rnd() * 2.4, SOLAR);
    const midX = x0 + (perRow * (pw + 0.5)) / 2;
    const midZ = z0 + (rows * 4.2) / 2;
    anchors[SOLAR] = [midX, heightAt(midX, midZ) + 3, midZ];
  }

  /* ---------- Agua: cauce, tanque elevado y pozo profundo con su acuífero ---------- */
  for (let z = -R; z <= R; z += 0.34) {
    const rx = riverX(z);
    for (let dx = -4.5; dx <= 4.5; dx += 0.7) push(rx + dx, heightAt(rx, z) + 1.5, z, AGUA);
  }
  const tz = -16;
  const tx = riverX(tz) + 15;
  const tankBase = heightAt(tx, tz);
  {
    const rad = 5;
    for (let row = 0; row <= 9; row++) {
      for (let k = 0; k < 90; k++) {
        const ang = (k / 90) * Math.PI * 2;
        push(tx + Math.cos(ang) * rad, tankBase + row * 0.9, tz + Math.sin(ang) * rad, AGUA);
      }
    }
    for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * Math.PI * 2;
      line([tx, tankBase + 8.1, tz], [tx + Math.cos(ang) * rad, tankBase + 8.1, tz + Math.sin(ang) * rad], AGUA, 0.3);
    }
    line([tx - rad, tankBase + 0.4, tz], [riverX(tz) + 4, heightAt(riverX(tz), tz) + 1.6, tz], AGUA, 0.25);
  }
  {
    // Pozo: torre de perforación sobre el terreno y revestimiento que baja hasta el acuífero
    const wx = 14;
    const wz = -30;
    const gy = heightAt(wx, wz);
    const depth = 26;
    // revestimiento: anillo que desciende
    for (let h = 0; h <= depth; h += 0.5) {
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        push(wx + Math.cos(a) * 0.7, gy - h, wz + Math.sin(a) * 0.7, h > 1.5 ? AGUA_SUB : AGUA);
      }
    }
    // acuífero: lente de puntos bajo el terreno
    const ay = gy - depth;
    for (let k = 0; k < 5200; k++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd());
      const px = wx + Math.cos(a) * r * 26;
      const pz = wz + Math.sin(a) * r * 15;
      push(px, ay + (rnd() - 0.5) * 2.4 * (1 - r), pz, AGUA_SUB);
    }
    // torre de perforación (trípode) y tubería hacia el tanque
    const top: Vec3 = [wx, gy + 11, wz];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      line([wx + Math.cos(a) * 3.2, gy, wz + Math.sin(a) * 3.2], top, AGUA, 0.2);
    }
    for (let h = 2; h < 11; h += 3) {
      const w = 3.2 * (1 - h / 11);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.3;
        const b = ((i + 1) / 3) * Math.PI * 2 + 0.3;
        line([wx + Math.cos(a) * w, gy + h, wz + Math.sin(a) * w], [wx + Math.cos(b) * w, gy + h, wz + Math.sin(b) * w], AGUA, 0.2);
      }
    }
    line([wx, gy + 0.4, wz], [tx + 3.5, tankBase + 0.4, tz - 3.5], AGUA, 0.25);
    anchors[AGUA] = [wx, gy + 4, wz];
  }

  /* ---------- Eléctrica: línea de transmisión con torres de celosía y una subestación ---------- */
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
    const tips: Vec3[][] = [];

    for (let t = 0; t < towers; t++) {
      const u = t / (towers - 1);
      const cx = ax + (bx - ax) * u;
      const cz = az + (bz - az) * u;
      const gy = heightAt(cx, cz) - 0.4;
      const w0 = 2.8;
      const w1 = 0.8;
      const w = (h: number) => w0 - ((w0 - w1) * h) / H;
      const P = (a: number, b: number, h: number): Vec3 => [cx + dx * a + px * b, gy + h, cz + dz * a + pz * b];
      const corners: Array<[number, number]> = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      const levels = 6;
      for (const [sx, sz] of corners) line(P(sx * w0, sz * w0, 0), P(sx * w1, sz * w1, H), ELECTRICA);
      for (let i = 0; i <= levels; i++) {
        const h = (H * i) / levels;
        for (let c = 0; c < 4; c++) {
          const [ax1, az1] = corners[c];
          const [bx1, bz1] = corners[(c + 1) % 4];
          line(P(ax1 * w(h), az1 * w(h), h), P(bx1 * w(h), bz1 * w(h), h), ELECTRICA);
          if (i < levels) {
            const h2 = (H * (i + 1)) / levels;
            line(P(ax1 * w(h), az1 * w(h), h), P(bx1 * w(h2), bz1 * w(h2), h2), ELECTRICA);
            line(P(bx1 * w(h), bz1 * w(h), h), P(ax1 * w(h2), az1 * w(h2), h2), ELECTRICA);
          }
        }
      }
      line(P(0, -8, H), P(0, 8, H), ELECTRICA);
      line(P(0, -6, H - 5.5), P(0, 6, H - 5.5), ELECTRICA);
      line(P(0, -8, H), P(0, 0, H + 2.4), ELECTRICA);
      line(P(0, 8, H), P(0, 0, H + 2.4), ELECTRICA);
      tips.push([P(0, -8, H - 0.3), P(0, 8, H - 0.3), P(0, -6, H - 5.8), P(0, 6, H - 5.8), P(0, 0, H + 2.4)]);
      if (t === 2) anchors[ELECTRICA] = P(0, 0, H - 2);
    }
    for (let t = 0; t < towers - 1; t++) {
      for (let k = 0; k < tips[t].length; k++) {
        const a = tips[t][k];
        const b = tips[t + 1][k];
        const spanLen = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const n = Math.round(spanLen / 0.24);
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const sag = (k === 4 ? 1.8 : 3.8) * 4 * u * (1 - u);
          push(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag, a[2] + (b[2] - a[2]) * u, ELECTRICA);
        }
      }
    }
    // subestación
    const sx = -18;
    const sz = 22;
    const sy = heightAt(sx, sz);
    const w = 9;
    const d = 7;
    const hh = 5.5;
    const box = (hgt: number): Vec3[] => [
      [sx - w, sy + hgt, sz - d],
      [sx + w, sy + hgt, sz - d],
      [sx + w, sy + hgt, sz + d],
      [sx - w, sy + hgt, sz + d],
    ];
    const base = box(0);
    const top = box(hh);
    for (let c = 0; c < 4; c++) {
      line(base[c], base[(c + 1) % 4], ELECTRICA);
      line(top[c], top[(c + 1) % 4], ELECTRICA);
      line(base[c], top[c], ELECTRICA);
    }
    for (let k = -w; k <= w; k += 1.5) line([sx + k, sy + hh, sz - d], [sx + k, sy + hh, sz + d], ELECTRICA, 0.3);
    for (let k = -d; k <= d; k += 1.5) line([sx - w, sy + hh, sz + k], [sx + w, sy + hh, sz + k], ELECTRICA, 0.3);
    for (let k = 0; k < 2400; k++) push(sx - 2.5 + rnd() * 5, sy + rnd() * (hh - 0.4), sz - 2.5 + rnd() * 5, ELECTRICA);
  }

  /* ---------- Telecomunicaciones: torres arriostradas con antenas y platos ---------- */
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
    const leg = (i: number, h: number): Vec3 => {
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
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + ang0 + 0.5;
      const cx = mx + Math.cos(a) * 2.2;
      const cz = mz + Math.sin(a) * 2.2;
      line([cx, gy + H - 6, cz], [cx, gy + H - 1.5, cz], TELECOM, 0.18);
      line(
        [cx + Math.cos(a + 1.57) * 0.5, gy + H - 6, cz + Math.sin(a + 1.57) * 0.5],
        [cx + Math.cos(a + 1.57) * 0.5, gy + H - 1.5, cz + Math.sin(a + 1.57) * 0.5],
        TELECOM,
        0.18,
      );
    }
    for (const hh of [H - 12, H - 17]) {
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2;
        push(mx + Math.cos(a) * 2.6 + 3.2, gy + hh + Math.sin(a) * 2.6, mz, TELECOM);
      }
    }
    if (idx === 0) anchors[TELECOM] = [mx, gy + H * 0.62, mz];
  });

  const n = xs.length;
  const position = new Float32Array(n * 3);
  const tone = new Float32Array(n);
  const layer = new Float32Array(n);
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    position[i * 3] = xs[i];
    position[i * 3 + 1] = ys[i];
    position[i * 3 + 2] = zs[i];
    layer[i] = ls[i];
    if (ls[i] !== AGUA_SUB) {
      lo = Math.min(lo, ys[i]);
      hi = Math.max(hi, ys[i]);
    }
  }
  // Estructuras claras, terreno oscuro: el tono sube con la altura. Lo subterráneo queda tenue.
  for (let i = 0; i < n; i++) tone[i] = Math.pow(Math.min(1, Math.max(0, (ys[i] - lo) / (hi - lo))), 0.7);
  return { n, position, tone, layer, anchors };
}
