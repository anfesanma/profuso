/**
 * Progreso reversible de una sección gobernada por el scroll.
 * Adaptado de landing-pro (assets/scene.mjs). El scroll del documento es la única fuente de progreso.
 * Con movimiento reducido o pantallas muy bajas no hay recorrido: queda el póster en el flujo normal.
 */
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const progress = (top: number, height: number, stageHeight: number) =>
  height > stageHeight ? clamp01(-top / (height - stageHeight)) : 0;

export function mountScene(root: HTMLElement, paint: (p: number) => void, reset: () => void = () => {}) {
  const stage = root.querySelector<HTMLElement>("[data-stage]");
  if (!stage) throw new Error("Falta [data-stage] en la escena");
  const mq = window.matchMedia("(prefers-reduced-motion: reduce), (max-height: 30rem), (max-width: 56rem)");
  let frame = 0;
  let active = false;

  function draw() {
    frame = 0;
    if (!active || !stage) return;
    const box = root.getBoundingClientRect();
    paint(progress(box.top, box.height, stage.getBoundingClientRect().height));
  }
  function schedule() {
    if (active && !frame) frame = window.requestAnimationFrame(draw);
  }
  const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
  const events = ["scroll", "resize", "pageshow"] as const;

  function stop() {
    if (!active) return;
    active = false;
    window.cancelAnimationFrame(frame);
    frame = 0;
    ro?.disconnect();
    for (const type of events) window.removeEventListener(type, schedule);
    root.removeAttribute("data-scrub");
    reset();
  }
  function sync() {
    if (mq.matches) return stop();
    if (active) return;
    active = true;
    root.setAttribute("data-scrub", "");
    ro?.observe(root);
    ro?.observe(stage!);
    for (const type of events) window.addEventListener(type, schedule, { passive: true });
    schedule();
  }
  mq.addEventListener("change", sync);
  sync();
  return () => {
    mq.removeEventListener("change", sync);
    stop();
  };
}
