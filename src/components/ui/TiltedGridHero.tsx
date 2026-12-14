import { avifOf } from "@lib/media";
import * as React from "react";

/* ── fila curva de imágenes ──────────────────────────────────────
 * Una fila de fotos recorre, de derecha a izquierda, el interior de un
 * cilindro: el centro se ve plano y los extremos se curvan hacia quien
 * mira y se desvanecen. Cada foto se corta en SLICES franjas verticales,
 * cada una una cara del cilindro; la pieza entera (preserve-3d) gira con
 * una sola animación, así que sus franjas nunca se separan.
 *
 * Adaptado del componente "Tilted Grid Hero" para este proyecto: sin
 * shadcn ni `cn`, el fondo de las fichas sale del token --color-slot y
 * se puede pausar (prop `paused`), además de respetar reduced-motion.
 * ─────────────────────────────────────────────────────────────── */

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

// Franjas por ficha: menos empieza a mostrar esquinas en los bordes.
const SLICES = 16;

// Distancia de la cámara, en múltiplos del radio del cilindro.
const CAMERA = 1.6;

/** Radio del cilindro, como fracción del ancho, que deja el borde del marco a `bend` radianes. */
function arc(bend: number) {
  return (CAMERA - 1 + Math.cos(bend)) / (2 * CAMERA * Math.sin(bend));
}

// Una ficha nunca supera este % del ancho: en móvil siguen viéndose las vecinas.
const MAX_WIDTH = 55;

function measure(width: number, height: number, tile: number, aspect: number, gap: number, bend: number) {
  const h = Math.min((tile / 100) * height, ((MAX_WIDTH / 100) * width) / aspect);
  const radius = width * arc(bend);
  if (!(h > 0) || !(radius > 0)) return { columns: 2, sweep: 0, unit: 0, limit: 0 };
  const deg = (rad: number) => (rad * 180) / Math.PI;
  const unit = deg(h / radius);
  const pitch = (aspect + gap / 100) * unit;
  const limit = deg(bend) + (aspect * unit) / 2;
  const columns = Math.min(60, Math.max(2, Math.ceil((2 * limit) / pitch)));
  const round = (n: number) => +n.toFixed(4);
  const sweep = round((columns * pitch) / 2);
  return { columns, sweep, unit: round(unit), limit: round(Math.min(sweep, limit)) };
}

export type TiltedGridImage = { src: string; alt?: string };

export type TiltedGridHeroProps = {
  images: TiltedGridImage[];
  /** Segundos que tarda la fila en avanzar una ficha. @default 4 */
  speed?: number;
  /** Alto de ficha, % del alto del contenedor. @default 26 */
  tileHeight?: number;
  /** Ancho / alto de ficha. @default 16 / 9 */
  aspectRatio?: number;
  /** Espacio entre fichas, % del alto de ficha. @default 6 */
  gap?: number;
  /** Centro vertical de la fila, % del alto. @default 56 */
  axis?: number;
  /** Curvatura en grados (5–85). @default 80 */
  curve?: number;
  /** Ancho del desvanecido en cada extremo, % del ancho. @default 12 */
  fade?: number;
  /** Detiene el movimiento dejando la fila como imagen fija. */
  paused?: boolean;
  children?: React.ReactNode;
  className?: string;
};

export function TiltedGridHero({
  images,
  speed = 4,
  tileHeight = 26,
  aspectRatio = 16 / 9,
  gap = 6,
  axis = 56,
  curve = 80,
  fade = 12,
  paused = false,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & TiltedGridHeroProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const orbit = `tgh-o-${id}`;
  const tile = `tgh-t-${id}`;
  const bend = (Math.min(85, Math.max(5, curve)) * Math.PI) / 180;

  const [layout, setLayout] = React.useState<ReturnType<typeof measure> | null>(null);
  const [shown, setShown] = React.useState<Record<number, number>>({});

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const next = measure(width, height, tileHeight, aspectRatio, gap, bend);
      setLayout((prev) =>
        prev?.columns === next.columns && prev.sweep === next.sweep && prev.unit === next.unit ? prev : next,
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [tileHeight, aspectRatio, gap, bend]);

  // Al cambiar la lista (p. ej. un filtro) cada ficha vuelve a su primera foto.
  React.useEffect(() => {
    setShown({});
    // Precarga el mismo archivo que elegirá <picture>. Con type="image/avif" el navegador
    // ignora la precarga si no admite AVIF (entonces la foto WebP se pide al mostrarse).
    const links = images.map(({ src }) => {
      const link = document.createElement("link");
      const avif = avifOf(src);
      Object.assign(link, { rel: "preload", as: "image", href: avif ?? src });
      if (avif) link.type = "image/avif";
      document.head.append(link);
      return link;
    });
    return () => links.forEach((link) => link.remove());
  }, [images]);

  const { columns, sweep, unit, limit } = layout ?? measure(1200, 560, tileHeight, aspectRatio, gap, bend);

  const u = (n: number) =>
    `calc(${+n.toFixed(4)} * min(${tileHeight}cqh, ${+(MAX_WIDTH / aspectRatio).toFixed(4)}cqw))`;

  const r = 100 * arc(bend);
  const radius = `${+r.toFixed(3)}cqw`;
  const turn = (deg: number) => `translateZ(${radius}) rotateY(${+deg.toFixed(4)}deg) translateZ(-${radius})`;

  const hide = +(((sweep - limit) / (2 * sweep || 1)) * 100).toFixed(4);
  const css =
    `@keyframes ${orbit}{` +
    `from{transform:${turn(-sweep)}}to{transform:${turn(sweep)}}` +
    `0%,${hide}%,${100 - hide}%,100%{visibility:hidden}` +
    `${hide + 0.001}%,${100 - hide - 0.001}%{visibility:visible}}` +
    `@media(prefers-reduced-motion:reduce){.${tile}{animation-play-state:paused!important}}`;

  const share = aspectRatio / SLICES;
  const duration = columns * speed;
  const mask = `linear-gradient(90deg,transparent,#000 ${fade}%,#000 ${100 - fade}%,transparent)`;

  return (
    <div
      ref={ref}
      className={cx("relative overflow-hidden", className)}
      {...props}
      style={{ containerType: "size", ...props.style }}
    >
      <style>{css}</style>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: layout ? 1 : 0,
          perspective: `${+(r * CAMERA).toFixed(3)}cqw`,
          perspectiveOrigin: `50% ${axis}%`,
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      >
        {Array.from({ length: columns }, (_, t) => {
          const first = columns - 1 - t;
          const img = images[(shown[t] ?? first) % Math.max(images.length, 1)];
          return (
            <div
              key={t}
              className={cx(tile, "absolute")}
              style={{
                left: `calc(50% - ${u(aspectRatio / 2)})`,
                top: `calc(${axis}% - ${u(0.5)})`,
                width: u(aspectRatio),
                height: u(1),
                transformStyle: "preserve-3d",
                animationName: orbit,
                animationDuration: `${duration}s`,
                animationTimingFunction: "linear",
                animationDelay: `${-t * speed}s`,
                animationIterationCount: "infinite",
                animationPlayState: paused ? "paused" : "running",
              }}
              onAnimationIteration={(e) => {
                const lap = Math.round(e.elapsedTime / duration);
                setShown((prev) => {
                  const next = lap * columns + first;
                  return prev[t] === next ? prev : { ...prev, [t]: next };
                });
              }}
            >
              {Array.from({ length: SLICES }, (_, k) => (
                <div
                  key={k}
                  className="absolute top-0 overflow-hidden"
                  style={{
                    background: "var(--color-slot)",
                    borderTopLeftRadius: k === 0 ? "var(--radius-card)" : undefined,
                    borderBottomLeftRadius: k === 0 ? "var(--radius-card)" : undefined,
                    borderTopRightRadius: k === SLICES - 1 ? "var(--radius-card)" : undefined,
                    borderBottomRightRadius: k === SLICES - 1 ? "var(--radius-card)" : undefined,
                    left: u((aspectRatio - share) / 2),
                    width: k === SLICES - 1 ? u(share) : `calc(${u(share)} + 1px)`,
                    height: u(1),
                    transform: turn((aspectRatio / 2 - (k + 0.5) * share) * unit),
                  }}
                >
                  {img ? (
                    <picture data-avif>
                    {avifOf(img.src) && <source type="image/avif" srcSet={avifOf(img.src)} />}
                    <img
                      src={img.src}
                      alt=""
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                      className="absolute top-0 max-w-none object-cover"
                      style={{ left: u(-k * share), width: u(aspectRatio), height: u(1) }}
                    />
                    </picture>
                  ) : null}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {children}
    </div>
  );
}

export default TiltedGridHero;
