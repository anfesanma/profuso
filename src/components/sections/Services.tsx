import { useState } from "react";
import { useFetchData } from "@lib/hooks/useFetchData";
import SectionHeader from "@components/ui/SectionHeader";
import type { Service } from "@lib/models";
import { slugify } from "@lib/seo";

export default function Services({ initial }: { initial?: Service[] }) {
  const { data: services, error } = useFetchData<Service>("/api/services", initial);
  const [active, setActive] = useState(0);

  return (
    <section id="services" className="section section--alt" aria-label="Nuestros servicios">
      <div className="container">
        <SectionHeader
          title="Nuestros servicios"
          lead="Gestión de agua, energía y telecomunicaciones: pozos profundos, sistemas solares y redes."
        />

        {error && <p className="vx-notice vx-notice--err">{error}</p>}

        <div className="vx-ledger">
          <ul className="vx-ledger__list" data-animate>
            {services.map((service, index) => {
              const open = index === active;
              return (
                <li key={index} className="vx-service" data-active={open}>
                  <button
                    type="button"
                    className="vx-service__btn"
                    aria-expanded={open}
                    aria-controls={`service-body-${index}`}
                    onClick={() => setActive(index)}
                    onMouseEnter={() => setActive(index)}
                  >
                    <span className="vx-service__title">{service.title}</span>
                    <span className="vx-service__plus" aria-hidden="true" />
                  </button>

                  <div id={`service-body-${index}`} className="vx-service__body" role="region" hidden={!open}>
                    <p>{service.description}</p>

                    {service.items?.length > 0 && (
                      <ul className="vx-service__items">
                        {service.items.slice(0, 4).map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}

                    {service.images?.[0] && (
                      <div className="vx-service__photo vx-photo ticks">
                        <img src={service.images[0]} alt={service.title} loading="lazy" />
                      </div>
                    )}

                    <a className="link" href={`/servicios/${slugify(service.title)}`}>
                      Ver servicio
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="vx-ledger__panel ticks" aria-hidden="true">
            <div className="vx-ledger__stack">
              {services.map((service, index) =>
                service.images?.[0] ? (
                  <img
                    key={index}
                    src={service.images[0]}
                    alt=""
                    loading="lazy"
                    data-on={index === active}
                  />
                ) : null,
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
