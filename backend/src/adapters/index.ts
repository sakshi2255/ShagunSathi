import { getConfig } from '../config/env.js';
import type { DatabaseAdapter } from './db.interface.js';
import { DynamoDbAdapter } from './dynamodb.adapter.js';
import { LocalDatabaseAdapter } from './localDb.adapter.js';
import { LocalStorageAdapter } from './localStorage.adapter.js';
import { S3StorageAdapter } from './s3Storage.adapter.js';
import type { StorageAdapter } from './storage.interface.js';

export interface AdapterBundle {
  db: DatabaseAdapter;
  storage: StorageAdapter;
}

let cachedBundle: AdapterBundle | null = null;

export function getAdapters(): AdapterBundle {
  if (cachedBundle) return cachedBundle;
  const cfg = getConfig();
  const db: DatabaseAdapter =
    cfg.databaseProvider === 'dynamodb'
      ? new DynamoDbAdapter(cfg.awsRegion, cfg.dynamodbTableName)
      : new LocalDatabaseAdapter(cfg.localDbPath);

  const storage: StorageAdapter =
    cfg.storageProvider === 's3'
      ? new S3StorageAdapter(cfg.awsRegion, cfg.s3BucketName)
      : new LocalStorageAdapter(cfg.localUploadDir);

  cachedBundle = { db, storage };
  return cachedBundle;
}

export function setAdaptersForTest(bundle: AdapterBundle): void {
  cachedBundle = bundle;
}

export function resetAdapters(): void {
  cachedBundle = null;
}
