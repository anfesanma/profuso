/**
 * Arranque del hero 3D (compatible con ClientRouter).
 * three.js se descarga solo cuando hay recorrido: con movimiento reducido, teléfonos o pantallas
 * muy bajas queda el póster y no se pide nada más.
 */
export {};

declare global {
  interface Window {
    __vxHero?: () => void;
  }
}

const noTour = () => window.matchMedia("(prefers-reduced-motion: reduce), (max-height: 30rem), (max-width: 56rem)").matches;
let generation = 0;

async function boot() {
  const mine = ++generation;
  window.__vxHero?.();
  window.__vxHero = undefined;
  const root = document.querySelector<HTMLElement>("[data-hero3d]");
  if (!root || noTour()) return;
  try {
    const { mountHero3D } = await import("./hero3d");
    // Otra navegación pudo empezar mientras se descargaba el módulo.
    if (mine !== generation || !root.isConnected) return;
    window.__vxHero = mountHero3D(root);
  } catch (error) {
    root.setAttribute("data-depth-error", "");
    console.warn("Escena 3D no disponible.", error);
  }
}

document.addEventListener("astro:page-load", boot);
