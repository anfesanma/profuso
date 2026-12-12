import { useState } from "react";
import { useFetchData } from "@lib/hooks/useFetchData";
import SectionHeader from "@components/ui/SectionHeader";
import { PROJECT_CATEGORIES, type ProjectCategory } from "@lib/models";

interface Project {
  title: string;
  description?: string;
  images?: string[];
  category?: ProjectCategory;
}

// Ritmo del índice: ancho / angosto, angosto / ancho
const INITIAL = 6;
const SPAN = ["vx-proj--wide", "vx-proj--narrow", "vx-proj--narrow", "vx-proj--wide"];

export default function Projects() {
  const { data: projects, loading, error } = useFetchData<Project>("/api/projects");
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<ProjectCategory | "all">("all");

  // El índice original se conserva: la página de detalle /projects/[índice] depende de él.
  const indexed = projects.map((project, index) => ({ project, index }));
  const filtered =
    filter === "all" ? indexed : indexed.filter(({ project }) => (project.category ?? "telecom") === filter);
  const visible = all ? filtered : filtered.slice(0, INITIAL);
  const present = PROJECT_CATEGORIES.filter((c) =>
    projects.some((p) => (p.category ?? "telecom") === c.id),
  );

  return (
    <section id="projects" className="section" aria-label="Proyectos realizados y casos de éxito">
      <div className="container">
        <SectionHeader
          title="Proyectos realizados y casos de éxito"
          lead="Obras terminadas en agua, energía y telecomunicaciones en Huila, Caquetá y Putumayo."
        />

        {error && <p className="vx-notice vx-notice--err">{error}</p>}

        {present.length > 1 && (
          <div className="vx-filter vx-proj-filter" role="group" aria-label="Filtrar proyectos por área" data-animate>
            {[{ id: "all" as const, label: "Todos" }, ...present].map((o) => (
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
        )}

        <div className="vx-proj-grid">
          {loading &&
            [0, 1].map((i) => (
              <div key={i} className={`vx-proj ${SPAN[i]}`} aria-hidden="true">
                <div className="vx-skeleton" />
              </div>
            ))}

          {visible.map(({ project, index }, pos) => {
            const cover = project.images?.[0];
            return (
              <article key={index} className={`vx-proj ${SPAN[pos % 4]} is-in`} data-animate>
                <div className="vx-proj__frame ticks">
                  <div className="vx-proj__img">
                    {cover ? (
                      <img src={cover} alt={project.title} loading="lazy" />
                    ) : (
                      <div className="vx-proj__empty">Sin imagen</div>
                    )}
                  </div>
                </div>
                <div className="vx-proj__meta">
                  <h3>{project.title}</h3>
                  <a className="link" href={`/projects/${index}`}>
                    Ver proyecto
                  </a>
                  {project.description && <p>{project.description}</p>}
                </div>
              </article>
            );
          })}
        </div>

        {!all && filtered.length > INITIAL && (
          <div className="vx-more">
            <button type="button" className="btn btn--line" onClick={() => setAll(true)}>
              Ver los {filtered.length} proyectos
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
