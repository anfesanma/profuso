/**
 * Autorización del panel de PROFUSO.
 * Clerk v4 retiró createRouteMatcher: cada página o endpoint protegido comprueba aquí
 * la sesión, la organización y el rol permitidos (CLERK_ALLOWED_ORG_ID, CLERK_ALLOWED_ROLE).
 */
import type { APIContext } from "astro";
import { getSecret } from "astro:env/server";

type Locals = APIContext["locals"];

const allowedOrgId = () => getSecret("CLERK_ALLOWED_ORG_ID");
const allowedRole = () => getSecret("CLERK_ALLOWED_ROLE");

export type AdminCheck =
  | { ok: true }
  | { ok: false; status: 401; reason: string }
  | { ok: false; status: 403; reason: string };

export function checkAdmin(locals: Locals): AdminCheck {
  // Sin el middleware de Clerk (ruta fuera de src/middleware.ts) no hay sesión: se deniega.
  if (typeof locals.auth !== "function") return { ok: false, status: 401, reason: "Inicia sesión para continuar" };
  const { isAuthenticated, orgId, orgRole } = locals.auth();
  if (!isAuthenticated) return { ok: false, status: 401, reason: "Inicia sesión para continuar" };
  const org = allowedOrgId();
  const role = allowedRole();
  // Sin configuración no se concede acceso a nadie.
  if (!org || !role || !orgId || !orgRole) return { ok: false, status: 403, reason: "Acceso restringido: falta rol u organización" };
  if (orgId !== org || orgRole !== role) return { ok: false, status: 403, reason: "No autorizado: permisos insuficientes" };
  return { ok: true };
}

/** Para endpoints: devuelve la respuesta de rechazo, o null si el usuario es administrador. */
export function requireAdmin(locals: Locals): Response | null {
  const check = checkAdmin(locals);
  if (check.ok) return null;
  return new Response(JSON.stringify({ error: check.reason }), {
    status: check.status,
    headers: { "Content-Type": "application/json" },
  });
}
