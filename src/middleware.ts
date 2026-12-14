import { defineMiddleware } from "astro:middleware";
import { clerkMiddleware } from "@clerk/astro/server";

const clerk = clerkMiddleware();

/**
 * Clerk solo donde hay sesión: el panel, la página 403 y la API (sus escrituras exigen
 * administrador, ver @lib/auth). En la web pública el middleware de Clerk añadía a cada
 * página la precarga de ClerkJS (~130 KB) sin que nada la usara.
 */
const needsClerk = (path: string) =>
  path === "/admin" || path.startsWith("/admin/") || path === "/403" || path.startsWith("/api/");

export const onRequest = defineMiddleware((context, next) =>
  needsClerk(context.url.pathname) ? clerk(context, next) : next(),
);
