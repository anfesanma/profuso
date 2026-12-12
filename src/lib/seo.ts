// Datos y utilidades de SEO compartidos por el layout, el sitemap y las páginas de detalle.

export const SITE_URL = "https://profuso.co";
export const SITE_NAME = "PROFUSO S.A.S. BIC";
export const DEFAULT_OG_IMAGE = "/og-profuso.jpg";

export const BUSINESS = {
  phone: "+57 320 855 4400",
  nit: "901.317.220-4",
  addresses: { neiva: "Calle 7 # 6-27, oficina 507", garzon: "Calle 1 # 2A-22" },
  email: "gerencia@profuso.co",
  foundingDate: "2019",
  offices: ["Neiva", "Garzón"],
  areaServed: ["Huila", "Caquetá", "Putumayo"],
};

/** "Agua y Saneamiento" -> "agua-y-saneamiento". Sin tildes, minúsculas, guiones. */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const absoluteUrl = (path: string) => new URL(path, SITE_URL).toString();

/** Recorta una descripción a ~155 caracteres sin cortar palabras. */
export function metaDescription(text: string, max = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, clean.lastIndexOf(" ", max - 1)).replace(/[,.;:]$/, "") + "…";
}

const ORG_ID = `${SITE_URL}/#organizacion`;

/** Empresa local: oficinas en Neiva y Garzón, cobertura en tres departamentos. */
export function organizationSchema(sameAs: string[] = []) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "ProfessionalService"],
        "@id": ORG_ID,
        name: SITE_NAME,
        alternateName: "PROFUSO",
        url: SITE_URL,
        logo: absoluteUrl("/profuso-circle.webp"),
        image: absoluteUrl(DEFAULT_OG_IMAGE),
        description:
          "Soluciones en agua potable (pozos profundos), energía solar, energía eléctrica y telecomunicaciones para proyectos industriales, urbanos y rurales. Sociedad BIC.",
        foundingDate: BUSINESS.foundingDate,
        telephone: BUSINESS.phone,
        email: BUSINESS.email,
        taxID: BUSINESS.nit,
        address: {
          "@type": "PostalAddress",
          streetAddress: BUSINESS.addresses.neiva,
          addressLocality: "Neiva",
          addressRegion: "Huila",
          addressCountry: "CO",
        },
        location: BUSINESS.offices.map((city) => ({
          "@type": "Place",
          name: `Oficina ${city}`,
          address: {
            "@type": "PostalAddress",
            streetAddress: city === "Neiva" ? BUSINESS.addresses.neiva : BUSINESS.addresses.garzon,
            addressLocality: city,
            addressRegion: "Huila",
            addressCountry: "CO",
          },
        })),
        areaServed: BUSINESS.areaServed.map((name) => ({ "@type": "AdministrativeArea", name })),
        knowsAbout: [
          "Perforación de pozos profundos",
          "Estudios geofísicos",
          "Sistemas solares fotovoltaicos",
          "Bombeo solar de agua",
          "Plantas eléctricas",
          "Instalaciones eléctricas",
          "Radiocomunicaciones",
          "Comunicaciones aeronáuticas",
        ],
        contactPoint: {
          "@type": "ContactPoint",
          telephone: BUSINESS.phone,
          email: BUSINESS.email,
          contactType: "customer service",
          areaServed: "CO",
          availableLanguage: "es",
        },
        ...(sameAs.length ? { sameAs } : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#sitio`,
        url: SITE_URL,
        name: "PROFUSO",
        inLanguage: "es-CO",
        publisher: { "@id": ORG_ID },
      },
    ],
  };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: absoluteUrl(it.path),
    })),
  };
}

export function serviceSchema(s: { title: string; description: string; path: string; image?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: s.title,
    description: s.description,
    url: absoluteUrl(s.path),
    ...(s.image ? { image: absoluteUrl(s.image) } : {}),
    provider: { "@id": ORG_ID },
    areaServed: BUSINESS.areaServed.map((name) => ({ "@type": "AdministrativeArea", name })),
  };
}
