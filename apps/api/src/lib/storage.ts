import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Disque aujourd'hui, stockage S3 demain : seule cette interface change. */
export type Storage = { put(key: string, data: Buffer): Promise<void>; get(key: string): Promise<Buffer> };
export const diskStorage = (root: string): Storage => ({
  async put(key, data) { const p = join(root, key); await mkdir(dirname(p), { recursive: true }); await writeFile(p, data); },
  get: (key) => readFile(join(root, key)),
});
