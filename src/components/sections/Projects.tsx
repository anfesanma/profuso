import { useState } from "react";
import { useFetchData } from "@lib/hooks/useFetchData";
import SectionHeader from "@components/ui/SectionHeader";

interface Project {
  title: string;
  description?: string;
  images?: string[];
}

// Ritmo del índice: ancho / angosto, angosto / ancho
const INITIAL = 6;
const SPAN = ["vx-proj--wide", "vx-proj--narrow", "vx-proj--narrow", "vx-proj--wide"];

export default function Projects() {
  const { data: projects, loading, error } = useFetchData<Project>("/api/projects");
  const [all, setAll] = useState(false);
  const visible = all ? projects : projects.slice(0, INITIAL);

  return (
    <section id="projects" className="section" aria-label="Proyectos realizados">
      <div className="container">
        <SectionHeader
          title="Proyectos realizados"
          lead="Una muestra de lo que hemos realizado en energía, telecomunicaciones y agua."
        />

        {error && <p className="vx-notice vx-notice--err">{error}</p>}

        <div className="vx-proj-grid">
          {loading &&
            [0, 1].map((i) => (
              <div key={i} className={`vx-proj ${SPAN[i]}`} aria-hidden="true">
                <div className="vx-skeleton" />
              </div>
            ))}

          {visible.map((project, index) => {
            const cover = project.images?.[0];
            return (
              <article key={index} className={`vx-proj ${SPAN[index % 4]}`} data-animate>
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

        {!all && projects.length > INITIAL && (
          <div className="vx-more">
            <button type="button" className="btn btn--line" onClick={() => setAll(true)}>
              Ver los {projects.length} proyectos
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
