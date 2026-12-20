import fs from 'node:fs/promises';
import path from 'node:path';
import type { StorageAdapter, StoredFile } from './storage.interface.js';
import { BadRequestError } from '../utils/errors.js';

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

export class LocalStorageAdapter implements StorageAdapter {
  public readonly provider = 'local' as const;
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private safePath(key: string): string {
    const cleaned = key.replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleaned || cleaned.includes('..')) {
      throw new BadRequestError('Invalid file key.');
    }
    const resolved = path.resolve(this.baseDir, cleaned);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new BadRequestError('Invalid file path.');
    }
    return resolved;
  }

  public async saveFile(
    key: string,
    buffer: Buffer,
    _contentType: string,
  ): Promise<{ key: string; url: string }> {
    await fs.mkdir(this.baseDir, { recursive: true });
    const filePath = this.safePath(key);
    await fs.writeFile(filePath, buffer);
    return { key: path.basename(filePath), url: this.getPublicUrl(path.basename(filePath)) };
  }

  public async getFile(key: string): Promise<StoredFile | null> {
    try {
      const filePath = this.safePath(key);
      const buffer = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      return {
        key: path.basename(filePath),
        contentType: EXT_TO_MIME[ext] || 'application/octet-stream',
        buffer,
      };
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
  }

  public async deleteFile(key: string): Promise<void> {
    try {
      await fs.unlink(this.safePath(key));
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }

  public getPublicUrl(key: string): string {
    return `/api/uploads/${encodeURIComponent(key)}`;
  }
}
