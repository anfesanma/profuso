/**
 * Genera la versión AVIF de cada foto WebP de public/proyectos (≈35 % menos peso).
 * Las páginas sirven AVIF con WebP de respaldo (<picture>); ver src/lib/media.ts.
 * Uso: pnpm images:avif   (solo crea o rehace los .avif que falten o estén desactualizados)
 */
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const DIR = "public/proyectos";
let made = 0;
for (const name of await readdir(DIR)) {
  if (!name.endsWith(".webp")) continue;
  const src = join(DIR, name);
  const out = src.replace(/\.webp$/, ".avif");
  const srcTime = (await stat(src)).mtimeMs;
  const outTime = await stat(out).then((o) => o.mtimeMs, () => 0);
  if (outTime >= srcTime) continue;
  const info = await sharp(src).avif({ quality: 50, effort: 6 }).toFile(out);
  made++;
  console.log(`${out}  ${Math.round(info.size / 1024)} KB`);
}
console.log(made ? `${made} AVIF generados` : "AVIF al día");
