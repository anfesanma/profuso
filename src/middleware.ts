import { clerkMiddleware } from "@clerk/astro/server";

// Clerk v4: el middleware solo prepara la sesión (locals.auth()).
// La autorización vive en cada recurso protegido: src/pages/admin y los endpoints de escritura (ver @lib/auth).
export const onRequest = clerkMiddleware();
