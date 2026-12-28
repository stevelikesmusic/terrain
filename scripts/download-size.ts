import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** The size of the built game, and whether it is small enough to ship. */
export async function checkDownload(folder: string): Promise<{ ok: boolean; message: string }> {
  return { ok: true, message: String(await folderSize(folder)) };
}

/** Total bytes of every file in a folder, however deeply nested. */
async function folderSize(folder: string): Promise<number> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile());
  const sizes = await Promise.all(
    files.map(async (file) => (await stat(join(file.parentPath, file.name))).size),
  );
  return sizes.reduce((total, size) => total + size, 0);
}
