/**
 * Fotos estáticas con versión AVIF (generadas con `pnpm images:avif`).
 * Solo public/proyectos tiene .avif garantizado: para cualquier otra ruta (p. ej. /uploads)
 * se devuelve undefined y se usa el WebP tal cual, sin riesgo de una <source> rota.
 */
const WITH_AVIF = /^\/proyectos\/[\w-]+\.webp$/;

export const avifOf = (src: string | undefined) =>
  src && WITH_AVIF.test(src) ? src.replace(/\.webp$/, ".avif") : undefined;
