import type { APIRoute } from "astro";
import { SHOW_PROJECTS } from "@lib/features";
import { getAllServices } from "@lib/repositories/serviceRepository";
import { getAllProjects } from "@lib/repositories/projectRepository";
import { absoluteUrl, slugify } from "@lib/seo";

// Sitemap generado en cada petición desde la base de datos: un proyecto nuevo aparece sin volver a desplegar.
// Incluye las fotos (image sitemap) para que Google Imágenes las encuentre.

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Entry = { path: string; lastmod?: Date; priority: string; images?: { src: string; title: string }[] };

const day = (d?: Date) => (d ? new Date(d).toISOString().slice(0, 10) : undefined);

export const GET: APIRoute = async () => {
  let services: Awaited<ReturnType<typeof getAllServices>> = [];
  let projects: Awaited<ReturnType<typeof getAllProjects>> = [];
  try {
    [services, projects] = await Promise.all([getAllServices(), getAllProjects()]);
  } catch {
    // Sin base de datos se publican al menos las páginas fijas.
  }

  const latest = [...services, ...projects]
    .map((d) => d.updatedAt)
    .filter(Boolean)
    .sort((a, b) => +new Date(b!) - +new Date(a!))[0];

  const entries: Entry[] = [
    {
      path: "/",
      lastmod: latest,
      priority: "1.0",
      images: [
        { src: "/og-profuso.jpg", title: "PROFUSO: agua, energía y telecomunicaciones" },
        ...["agua-01", "solar-01", "electrica-01", "telecom-01"].map((n) => ({
          src: `/proyectos/${n}.webp`,
          title: "Trabajo de campo de PROFUSO",
        })),
      ],
    },
    ...services.map((s) => ({
      path: `/servicios/${slugify(s.title)}`,
      lastmod: s.updatedAt,
      priority: "0.9",
      images: (s.images ?? []).map((src) => ({ src, title: s.title })),
    })),
    ...(SHOW_PROJECTS ? projects : []).map((p) => ({
      path: `/proyectos/${slugify(p.title)}`,
      lastmod: p.updatedAt,
      priority: "0.7",
      images: (p.images ?? []).slice(0, 10).map((src) => ({ src, title: p.title })),
    })),
    { path: "/terminos", priority: "0.2" },
    { path: "/politica-de-datos", priority: "0.2" },
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries
  .map(
    (e) => `  <url>
    <loc>${esc(absoluteUrl(e.path))}</loc>${e.lastmod ? `\n    <lastmod>${day(e.lastmod)}</lastmod>` : ""}
    <priority>${e.priority}</priority>${(e.images ?? [])
      .map(
        (i) => `
    <image:image><image:loc>${esc(absoluteUrl(i.src))}</image:loc><image:title>${esc(i.title)}</image:title></image:image>`,
      )
      .join("")}
  </url>`,
  )
  .join("\n")}
</urlset>
`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
};
