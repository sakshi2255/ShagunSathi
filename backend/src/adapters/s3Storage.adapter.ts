import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { StorageAdapter, StoredFile } from './storage.interface.js';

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

  public async saveFile(
    key: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<{ key: string; url: string }> {
    const safeKey = `uploads/${key.replace(/[^a-zA-Z0-9._-]/g, '')}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
        Body: buffer,
        ContentType: contentType,
      }),
    );
    return { key: safeKey, url: this.getPublicUrl(safeKey) };
  }

  public async getFile(key: string): Promise<StoredFile | null> {
    try {
      const res = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      const bytes = await res.Body?.transformToByteArray();
      if (!bytes) return null;
      return {
        key,
        contentType: res.ContentType || 'application/octet-stream',
        buffer: Buffer.from(bytes),
      };
    } catch {
      return null;
    }
  }

  public async deleteFile(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  public getPublicUrl(key: string): string {
    return `/api/uploads/${encodeURIComponent(key)}`;
  }
}
