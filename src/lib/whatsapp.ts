// Número de WhatsApp de PROFUSO (320 855 4400) en formato internacional, sin "+".
export const PROFUSO_WHATSAPP = "573208554400";

export function whatsappUrl(message?: string): string {
  const base = `https://wa.me/${PROFUSO_WHATSAPP}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/**
 * Abre una pestaña vacía dentro del gesto del usuario (antes de cualquier await),
 * para que el navegador no la bloquee cuando luego se le asigne la URL de WhatsApp.
 */
export function reserveWhatsAppWindow(): Window | null {
  try {
    const win = window.open("", "_blank");
    if (win) {
      win.opener = null;
      win.document.title = "Abriendo WhatsApp…";
      win.document.body.style.cssText = "font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0";
      win.document.body.textContent = "Abriendo WhatsApp…";
    }
    return win;
  } catch {
    return null;
  }
}

/** Lleva la pestaña reservada (o la actual, si el navegador la bloqueó) al chat con el mensaje. */
export function sendToWhatsApp(win: Window | null, message: string): void {
  const url = whatsappUrl(message);
  if (win && !win.closed) win.location.href = url;
  else window.location.href = url;
}

/** fetch con límite de tiempo, para no dejar la pestaña de WhatsApp esperando. */
export async function postWithTimeout(url: string, body: FormData, ms = 8000): Promise<any | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { method: "POST", body, signal: ctrl.signal });
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
