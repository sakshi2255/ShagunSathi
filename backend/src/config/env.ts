import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Lightweight .env loader (no extra dependency needed)
function loadDotEnv() {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, '../../../.env'),
    path.resolve(__dirname, '../../.env'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, 'utf-8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let value = line.slice(eqIdx + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
    break;
  }
}

loadDotEnv();

export type DatabaseProvider = 'local' | 'dynamodb';
export type StorageProvider = 'local' | 's3';

export interface AppConfig {
  appEnv: string;
  port: number;
  host: string;
  databaseProvider: DatabaseProvider;
  storageProvider: StorageProvider;
  localDbPath: string;
  localUploadDir: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigins: string[];
  reservationTtlHours: number;
  demoMode: boolean;
  maxUploadSizeBytes: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  awsRegion: string;
  dynamodbTableName: string;
  s3BucketName: string;
}

export function getConfig(): AppConfig {
  const repoRoot = path.resolve(__dirname, '../../..');
  const dbProvider = (process.env.DATABASE_PROVIDER || 'local').toLowerCase() as DatabaseProvider;
  const storageProvider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase() as StorageProvider;

  const rawDbPath = process.env.LOCAL_DB_PATH || path.join(repoRoot, 'backend', '.data', 'db.json');
  const rawUploadDir = process.env.LOCAL_UPLOAD_DIR || path.join(repoRoot, 'backend', '.data', 'uploads');

  const appEnv = process.env.APP_ENV || process.env.NODE_ENV || 'development';
  const jwtSecret =
    process.env.JWT_SECRET ||
    (appEnv === 'production'
      ? ''
      : 'shagunsaathi-local-dev-secret-change-in-production-min32chars');

  if (!jwtSecret || (appEnv === 'production' && jwtSecret.length < 32)) {
    throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
  }

  const corsOrigins = (
    process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    appEnv,
    port: Number(process.env.PORT || 4000),
    host: process.env.HOST || '127.0.0.1',
    databaseProvider: dbProvider === 'dynamodb' ? 'dynamodb' : 'local',
    storageProvider: storageProvider === 's3' ? 's3' : 'local',
    localDbPath: path.isAbsolute(rawDbPath) ? rawDbPath : path.resolve(process.cwd(), rawDbPath),
    localUploadDir: path.isAbsolute(rawUploadDir) ? rawUploadDir : path.resolve(process.cwd(), rawUploadDir),
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    corsOrigins,
    reservationTtlHours: Math.max(1, Number(process.env.RESERVATION_TTL_HOURS || 24)),
    // Default DEMO_MODE to false in production unless explicitly enabled
    demoMode:
      process.env.DEMO_MODE !== undefined
        ? process.env.DEMO_MODE.toLowerCase() === 'true'
        : appEnv !== 'production',
    maxUploadSizeBytes: Math.max(1, Number(process.env.MAX_UPLOAD_SIZE_MB || 5)) * 1024 * 1024,
    rateLimitWindowMs: Math.max(1000, Number(process.env.RATE_LIMIT_WINDOW_MS || 60000)),
    rateLimitMaxRequests: Math.max(10, Number(process.env.RATE_LIMIT_MAX_REQUESTS || 180)),
    awsRegion: process.env.AWS_REGION || 'ap-south-1',
    dynamodbTableName: process.env.DYNAMODB_TABLE_NAME || 'ShagunSaathiData',
    s3BucketName: process.env.S3_BUCKET_NAME || 'shagunsaathi-uploads-placeholder',
  };
}
