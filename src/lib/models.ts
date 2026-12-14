import { z } from "zod";
import type { ObjectId } from "mongodb";

/* ------------------- SCHEMAS ------------------- */

const imagePath = z.string().regex(/^(\/|blob:)/);

export const serviceSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(5),
  items: z.array(z.string()).default([]),
  images: z.array(imagePath).default([]),
  fromColor: z.string(),
  toColor: z.string(),
});

// Área de cada proyecto, para filtrar en la página. Los proyectos antiguos sin área cuentan como telecomunicaciones.
export const PROJECT_CATEGORIES = [
  { id: "agua", label: "Agua potable" },
  { id: "solar", label: "Energía solar" },
  { id: "electrica", label: "Energía eléctrica" },
  { id: "telecom", label: "Telecomunicaciones" },
] as const;
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number]["id"];

export const projectSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(5),
  images: z.array(imagePath).default([]),
  category: z.enum(["agua", "solar", "electrica", "telecom"]).default("telecom"),
});

export const contactInfoSchema = z.object({
  icon: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
  order: z.number().default(0),
});

export const socialLinkSchema = z.object({
  name: z.string().min(1),
  icon: z.string().min(1),
  url: z.string().url(),
  color: z.string().default("hover:bg-gray-600"),
  order: z.number().default(0),
});

/**
 * Validación de actualizaciones parciales (PUT).
 * En Zod 4 los .default() se aplican también en .partial(): sin este filtro, actualizar
 * solo el título vaciaría las imágenes o cambiaría el área. Solo se conservan los campos enviados.
 */
export function parsePatch<T extends z.ZodObject>(schema: T, data: unknown): Partial<z.output<T>> {
  const parsed = schema.partial().parse(data) as Record<string, unknown>;
  const sent = data && typeof data === "object" ? new Set(Object.keys(data)) : new Set<string>();
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => sent.has(key))) as Partial<z.output<T>>;
}

/* ------------------- TYPES ------------------- */

export interface Service {
  _id?: ObjectId;
  title: string;
  description: string;
  items: string[];
  images: string[];
  fromColor: string;
  toColor: string;
  /** Posición en la landing (menor primero). Sin valor va al final. */
  order?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Project {
  _id?: ObjectId;
  title: string;
  description: string;
  images: string[];
  category?: ProjectCategory;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ContactInfo {
  _id?: ObjectId;
  icon: string;
  title: string;
  content: string;
  order: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface SocialLink {
  _id?: ObjectId;
  name: string;
  icon: string;
  url: string;
  color: string;
  order: number;
  createdAt?: Date;
  updatedAt?: Date;
}

/* ------------------- COLLECTION NAMES ------------------- */

export const COLLECTIONS = {
  SERVICES: "services",
  PROJECTS: "projects",
  CONTACT_INFO: "contact",
  SOCIAL_LINKS: "social",
} as const;

/* ------------------- HELPERS ------------------- */

// Normaliza datos antes de insertar o actualizar
export function withTimestamps<T>(data: T): T & { createdAt: Date; updatedAt: Date } {
  const now = new Date();
  return { ...data, createdAt: now, updatedAt: now };
}

// Actualiza solo la marca de tiempo de actualización
export function updateTimestamp<T>(data: T): T & { updatedAt: Date } {
  return { ...data, updatedAt: new Date() };
}
