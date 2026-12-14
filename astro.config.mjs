// astro.config.mjs
import { defineConfig, fontProviders } from "astro/config";
import node from "@astrojs/node";
import react from "@astrojs/react";
import clerk from "@clerk/astro";
import tailwindcss from "@tailwindcss/vite";

/**
 * @clerk/astro inyecta ClerkJS (~130 KB) en todas las páginas. La web pública no lo usa:
 * se descartan sus scripts de página y el panel lo carga por su cuenta (ClerkBrowser.astro).
 * El middleware del servidor (autenticación real) no cambia.
 */
function clerkServerOnly(integration) {
  const setup = integration.hooks["astro:config:setup"];
  return {
    ...integration,
    hooks: {
      ...integration.hooks,
      "astro:config:setup": (options) =>
        setup({
          ...options,
          injectScript: (stage, content) => {
            if (stage === "page" || stage === "before-hydration") return;
            options.injectScript(stage, content);
          },
        }),
    },
  };
}

export default defineConfig({
  site: "https://profuso.co",
  output: "server",
  adapter: node({ mode: "standalone" }),
  // Geologica servida desde el propio sitio, con métricas de respaldo calculadas: el texto
  // no cambia de tamaño al llegar la fuente (antes movía el hero ~60 px) y no se depende de Google.
  fonts: [
    {
      provider: fontProviders.google(),
      name: "Geologica",
      cssVariable: "--font-geologica",
      weights: ["200 500"],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["sans-serif"],
      options: { experimental: { variableAxis: { CRSV: ["0"], SHRP: [["0", "100"]] } } },
    },
  ],
  integrations: [
    clerkServerOnly(clerk()),
    react()
  ],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        "@components": "/src/components",
        "@layouts": "/src/layouts",
        "@lib": "/src/lib",
        "@styles": "/src/styles",
        "@assets": "/src/assets",
        "@scripts": "/src/scripts"
      }
    }
  }
});
