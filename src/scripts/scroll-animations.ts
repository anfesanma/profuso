/**
 * Revelado único: cada elemento [data-animate] aparece una vez al entrar en pantalla.
 * Sin JavaScript (o con movimiento reducido) todo es visible desde el principio.
 */
declare global {
  interface Window {
    scrollObserver?: IntersectionObserver;
    scrollMutations?: MutationObserver;
  }
}

/** Espera a que las islas de React hidraten para no alterar el HTML del servidor. */
function whenHydrated(cb: () => void) {
  const started = performance.now();
  const check = () => {
    const pending = document.querySelector("astro-island[ssr]");
    if (!pending || performance.now() - started > 3000) cb();
    else window.setTimeout(check, 80);
  };
  check();
}

export function initScrollAnimations() {
  window.scrollObserver?.disconnect();
  window.scrollMutations?.disconnect();
  whenHydrated(start);
}

function start() {

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const reveal = (el: Element) => el.classList.add("is-in");

  // Con movimiento reducido el CSS ya muestra todo: no se toca el DOM.
  if (reduced) return;
  if (!("IntersectionObserver" in window)) {
    document.querySelectorAll("[data-animate]").forEach(reveal);
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        reveal(entry.target);
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
  );
  window.scrollObserver = observer;

  const seen = new WeakSet<Element>();
  const watch = (el: Element) => {
    if (el.classList.contains("is-in") || seen.has(el)) return;
    seen.add(el);
    observer.observe(el);
  };

  document.querySelectorAll("[data-animate]").forEach(watch);

  // Contenido que React monta después (servicios, proyectos, formularios)
  let timer: number;
  const mutations = new MutationObserver(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      document.querySelectorAll("[data-animate]").forEach(watch);
    }, 60);
  });
  mutations.observe(document.body, { childList: true, subtree: true });
  window.scrollMutations = mutations;
}

document.addEventListener("DOMContentLoaded", initScrollAnimations);
document.addEventListener("astro:page-load", initScrollAnimations);
