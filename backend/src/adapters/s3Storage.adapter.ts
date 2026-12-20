import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { BadRequestError } from '../utils/errors.js';
import type { StorageAdapter, StoredFile } from './storage.interface.js';

const UPLOAD_PREFIX = 'uploads/';

export class S3StorageAdapter implements StorageAdapter {
  public readonly provider = 's3' as const;
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly region: string;

  constructor(region: string, bucket: string) {
    this.region = region;
    this.bucket = bucket;
    this.client = new S3Client({ region });
  }

  private sanitizeBaseKey(key: string): string {
    const stripped = key.replace(/^uploads\//, '');
    const cleaned = path.posix.basename(stripped).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleaned || cleaned.includes('..')) {
      throw new BadRequestError('Invalid file key.');
    }
    return cleaned;
  }

  private objectKey(key: string): string {
    return `${UPLOAD_PREFIX}${this.sanitizeBaseKey(key)}`;
  }

  public async saveFile(
    key: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<{ key: string; url: string }> {
    const baseKey = this.sanitizeBaseKey(key);
    const s3Key = `${UPLOAD_PREFIX}${baseKey}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: s3Key,
        Body: buffer,
        ContentType: contentType,
      }),
    );
    return { key: baseKey, url: this.getPublicUrl(baseKey) };
  }

  public async getFile(key: string): Promise<StoredFile | null> {
    const baseKey = this.sanitizeBaseKey(key);
    try {
      const res = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: this.objectKey(baseKey) }),
      );
      const bytes = await res.Body?.transformToByteArray();
      if (!bytes) return null;
      return {
        key: baseKey,
        contentType: res.ContentType || 'application/octet-stream',
        buffer: Buffer.from(bytes),
      };
    } catch {
      return null;
    }
  }

  public async deleteFile(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: this.objectKey(key) }),
    );
  }

  public getPublicUrl(key: string): string {
    const baseKey = this.sanitizeBaseKey(key);
    return `/api/uploads/${encodeURIComponent(baseKey)}`;
  }
}
