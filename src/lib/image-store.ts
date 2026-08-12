/**
 * Ephemeral image store for Workers AI outputs.
 * In production on Cloudflare, prefer R2. This in-memory/file store works for
 * single-instance local/dev and short-lived publish windows.
 */
import { mkdir, writeFile, readFile } from "fs/promises";
import path from "path";

const DIR = path.join("/tmp", "brandops-media");

export async function storeImage(id: string, base64: string): Promise<void> {
  await mkdir(DIR, { recursive: true });
  const clean = base64.replace(/^data:image\/\w+;base64,/, "");
  await writeFile(path.join(DIR, `${id}.png`), Buffer.from(clean, "base64"));
}

export async function loadImage(
  id: string,
): Promise<Buffer | null> {
  try {
    return await readFile(path.join(DIR, `${id}.png`));
  } catch {
    return null;
  }
}
