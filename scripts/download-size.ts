import { existsSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** The first download a player waits for. From the design's performance targets. */
const limitMegabytes = 30;

/** The size of the built game, and whether it is small enough to ship. */
export async function checkDownload(folder: string): Promise<{ ok: boolean; message: string }> {
  if (!existsSync(join(folder, 'index.html')))
    return { ok: false, message: 'there is no built game' };
  const megabytes = (await folderSize(folder)) / 1_000_000;
  return {
    ok: megabytes <= limitMegabytes,
    message: `${megabytes.toFixed(2)} MB of ${limitMegabytes} MB`,
  };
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
