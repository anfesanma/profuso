import { useMemo, useState } from "react";
import TiltedGridHero, { type TiltedGridImage } from "@components/ui/TiltedGridHero";
import SectionHeader from "@components/ui/SectionHeader";

type Category = "agua" | "solar" | "electrica" | "telecom";

const CATEGORIES: { id: Category; label: string; count: number; alt: string }[] = [
  { id: "agua", label: "Agua potable", count: 7, alt: "Perforación de pozo profundo de agua potable" },
  { id: "solar", label: "Energía solar", count: 5, alt: "Sistema solar fotovoltaico instalado" },
  { id: "electrica", label: "Energía eléctrica", count: 5, alt: "Instalación eléctrica o planta eléctrica" },
  { id: "telecom", label: "Telecomunicaciones", count: 5, alt: "Trabajo en torre o equipos de telecomunicaciones" },
];

const photos = (c: (typeof CATEGORIES)[number]): TiltedGridImage[] =>
  Array.from({ length: c.count }, (_, i) => ({
    src: `/proyectos/${c.id}-${String(i + 1).padStart(2, "0")}.webp`,
    alt: c.alt,
  }));

// "Todo" intercala las categorías para que la fila no muestre cinco pozos seguidos.
function interleave(lists: TiltedGridImage[][]): TiltedGridImage[] {
  const out: TiltedGridImage[] = [];
  const max = Math.max(...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

export default function Gallery() {
  const [filter, setFilter] = useState<Category | "all">("all");
  const [paused, setPaused] = useState(false);

  const images = useMemo(
    () =>
      filter === "all"
        ? interleave(CATEGORIES.map(photos))
        : photos(CATEGORIES.find((c) => c.id === filter)!),
    [filter],
  );

  const options = [{ id: "all" as const, label: "Todo" }, ...CATEGORIES];

  return (
    <section id="galeria" className="section vx-gallery-band" aria-label="Galería de trabajos en campo">
      <div className="container">
        <SectionHeader
          title="Así trabajamos en campo"
          lead="Fotos reales de nuestras obras de agua, energía y telecomunicaciones."
        />

        <div className="vx-gallery-band__bar" data-animate>
          <div className="vx-filter" role="group" aria-label="Filtrar fotos por servicio">
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                className="vx-filter__btn"
                aria-pressed={filter === o.id}
                onClick={() => setFilter(o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn--line btn--sm"
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "Reanudar" : "Pausar"}
          </button>
        </div>
      </div>

      <TiltedGridHero
        key={filter}
        images={images}
        paused={paused}
        className="vx-gallery-band__stage"
        tileHeight={42}
        aspectRatio={4 / 3}
        axis={50}
        curve={70}
        speed={3.5}
      />

      {/* La fila es decorativa para lectores de pantalla; aquí va su descripción. */}
      <p className="visually-hidden">
        Galería de {images.length} fotos de proyectos de PROFUSO:{" "}
        {filter === "all" ? "agua potable, energía solar, energía eléctrica y telecomunicaciones" : options.find((o) => o.id === filter)?.label}.
      </p>
    </section>
  );
}
