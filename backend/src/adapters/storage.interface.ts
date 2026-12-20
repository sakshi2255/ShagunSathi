export interface StoredFile {
  key: string;
  contentType: string;
  buffer: Buffer;
}

export interface StorageAdapter {
  readonly provider: 'local' | 's3';
  saveFile(key: string, buffer: Buffer, contentType: string): Promise<{ key: string; url: string }>;
  getFile(key: string): Promise<StoredFile | null>;
  deleteFile(key: string): Promise<void>;
  getPublicUrl(key: string): string;
}
