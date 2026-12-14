/**
 * Redes sociales oficiales de PROFUSO. Se muestran en el pie, el menú móvil y la sección de
 * contacto, y Google las recibe como sameAs. Los íconos son SVG propios (trazo 1.6, como los del
 * encabezado): no dependen de la API de Iconify ni añaden peticiones.
 */
export interface SocialProfile {
  id: "instagram" | "facebook";
  name: string;
  handle: string;
  url: string;
  /** Contenido SVG en viewBox 0 0 24 24, trazo currentColor. */
  svg: string;
}

export const SOCIAL_PROFILES: SocialProfile[] = [
  {
    id: "instagram",
    name: "Instagram",
    handle: "@profusosasbic",
    url: "https://www.instagram.com/profusosasbic/",
    svg: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.9"/><circle cx="17.3" cy="6.7" r="0.4" fill="currentColor"/>',
  },
  {
    id: "facebook",
    name: "Facebook",
    handle: "PROFUSO S.A.S. BIC",
    url: "https://www.facebook.com/share/19kFquFQ2W/",
    svg: '<path d="M14.5 20.5v-7h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.5V4.4a20 20 0 0 0-2.2-.1c-2.2 0-3.7 1.3-3.7 3.8v2.4H9.2v3h2.5v7"/>',
  },
];

/** Normaliza una URL para comparar perfiles (sin www, sin barra final, sin parámetros). */
export function profileKey(url: string): string {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/+$/, "").toLowerCase();
  } catch {
    return url;
  }
}

/** Dominio de cada red oficial: un enlace de la base a la misma red se considera duplicado. */
export function isOfficialNetwork(url: string): boolean {
  const key = profileKey(url);
  return key.startsWith("instagram.com") || key.startsWith("facebook.com") || key.startsWith("fb.com");
}
