import fs from 'node:fs/promises';
import path from 'node:path';
import type { BaseRecord } from '../types/models.js';
import { ConflictError } from '../utils/errors.js';
import { nowIso } from '../utils/id.js';
import type {
  ConditionCheck,
  DatabaseAdapter,
  QueryOptions,
  TransactOperation,
} from './db.interface.js';

function compositeKey(PK: string, SK: string): string {
  return `${PK}||${SK}`;
}

function isTtlExpired(record: BaseRecord | undefined): boolean {
  if (!record || typeof record.ttl !== 'number') return false;
  return record.ttl * 1000 <= Date.now();
}

function evaluateCondition(existing: BaseRecord | undefined, condition?: ConditionCheck): void {
  if (!condition) return;
  const exists = Boolean(existing && !isTtlExpired(existing));

  if (condition.mustNotExist && exists) {
    throw new ConflictError(condition.errorMessage || 'Record already exists.');
  }
  if (condition.mustExist && !exists) {
    throw new ConflictError(condition.errorMessage || 'Record does not exist.');
  }
  if (!exists) return;

  const rec = existing as unknown as Record<string, unknown>;
  if (condition.equals) {
    for (const [k, expected] of Object.entries(condition.equals)) {
      if (rec[k] !== expected) {
        throw new ConflictError(
          condition.errorMessage || `Condition failed: expected ${k} to be ${String(expected)}.`,
        );
      }
    }
  }
  if (condition.in) {
    for (const [k, allowed] of Object.entries(condition.in)) {
      if (!allowed.includes(rec[k])) {
        throw new ConflictError(
          condition.errorMessage || `Condition failed: ${k} is not in allowed states.`,
        );
      }
    }
  }
  if (condition.lte) {
    for (const [k, maxVal] of Object.entries(condition.lte)) {
      const current = Number(rec[k] ?? 0);
      if (current > maxVal) {
        throw new ConflictError(
          condition.errorMessage || `Condition failed: ${k} exceeds allowed limit.`,
        );
      }
    }
  }
}

export class LocalDatabaseAdapter implements DatabaseAdapter {
  public readonly provider = 'local' as const;
  private readonly filePath: string;
  private cache: Map<string, BaseRecord> | null = null;
  private mutex: Promise<void> = Promise.resolve();

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  private async withLock<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.mutex;
    this.mutex = next;
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private async loadUnlocked(): Promise<Map<string, BaseRecord>> {
    if (this.cache) return this.cache;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const arr = JSON.parse(raw) as BaseRecord[];
      const map = new Map<string, BaseRecord>();
      for (const item of arr) {
        if (!isTtlExpired(item)) {
          map.set(compositeKey(item.PK, item.SK), item);
        }
      }
      this.cache = map;
    } catch (err: unknown) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code === 'ENOENT') {
        this.cache = new Map<string, BaseRecord>();
        await this.persistUnlocked(this.cache);
      } else {
        throw err;
      }
    }
    return this.cache;
  }

  private async persistUnlocked(store: Map<string, BaseRecord>): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    const serialized = JSON.stringify(Array.from(store.values()), null, 2);
    await fs.writeFile(tmpPath, serialized, 'utf-8');
    await fs.rename(tmpPath, this.filePath);
  }

  /** Reload cache from disk (useful for tests or external seed) */
  public async reload(): Promise<void> {
    await this.withLock(async () => {
      this.cache = null;
      await this.loadUnlocked();
    });
  }

  public async get<T extends BaseRecord>(PK: string, SK: string): Promise<T | null> {
    return this.withLock(async () => {
      const store = await this.loadUnlocked();
      const rec = store.get(compositeKey(PK, SK));
      if (!rec || isTtlExpired(rec)) return null;
      return structuredClone(rec) as T;
    });
  }

  public async put<T extends BaseRecord>(item: T, condition?: ConditionCheck): Promise<T> {
    return this.withLock(async () => {
      const store = await this.loadUnlocked();
      const key = compositeKey(item.PK, item.SK);
      evaluateCondition(store.get(key), condition);
      const clone = structuredClone(item);
      store.set(key, clone);
      await this.persistUnlocked(store);
      return structuredClone(clone);
    });
  }

  public async update<T extends BaseRecord>(
    PK: string,
    SK: string,
    updates: Record<string, unknown>,
    condition?: ConditionCheck,
    increments?: Record<string, number>,
  ): Promise<T> {
    return this.withLock(async () => {
      const store = await this.loadUnlocked();
      const key = compositeKey(PK, SK);
      const existing = store.get(key);
      evaluateCondition(existing, condition ?? { mustExist: true });
      if (!existing || isTtlExpired(existing)) {
        throw new ConflictError('Record does not exist.');
      }
      const next = structuredClone(existing) as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(updates)) {
        if (v === undefined) {
          delete next[k];
        } else {
          next[k] = v;
        }
      }
      if (increments) {
        for (const [k, delta] of Object.entries(increments)) {
          next[k] = Math.round(((Number(next[k] ?? 0) + delta) * 100)) / 100;
        }
      }
      next.updatedAt = nowIso();
      store.set(key, next as unknown as BaseRecord);
      await this.persistUnlocked(store);
      return structuredClone(next) as unknown as T;
    });
  }

  public async delete(PK: string, SK: string, condition?: ConditionCheck): Promise<void> {
    await this.withLock(async () => {
      const store = await this.loadUnlocked();
      const key = compositeKey(PK, SK);
      evaluateCondition(store.get(key), condition);
      store.delete(key);
      await this.persistUnlocked(store);
    });
  }

  public async query<T extends BaseRecord>(options: QueryOptions): Promise<T[]> {
    return this.withLock(async () => {
      const store = await this.loadUnlocked();
      const pkField =
        options.indexName === 'GSI1' ? 'GSI1PK' : options.indexName === 'GSI2' ? 'GSI2PK' : 'PK';
      const skField =
        options.indexName === 'GSI1' ? 'GSI1SK' : options.indexName === 'GSI2' ? 'GSI2SK' : 'SK';

      const results: BaseRecord[] = [];
      for (const item of store.values()) {
        if (isTtlExpired(item)) continue;
        const rec = item as unknown as Record<string, unknown>;
        if (rec[pkField] !== options.pk) continue;
        if (options.skPrefix) {
          const skVal = String(rec[skField] ?? '');
          if (!skVal.startsWith(options.skPrefix)) continue;
        }
        results.push(item);
      }

      results.sort((a, b) => {
        const av = String((a as unknown as Record<string, unknown>)[skField] ?? '');
        const bv = String((b as unknown as Record<string, unknown>)[skField] ?? '');
        const cmp = av.localeCompare(bv);
        return options.scanForward === false ? -cmp : cmp;
      });

      const sliced = options.limit ? results.slice(0, options.limit) : results;
      return structuredClone(sliced) as T[];
    });
  }

  public async scanByEntity<T extends BaseRecord>(entityType: string): Promise<T[]> {
    return this.withLock(async () => {
      const store = await this.loadUnlocked();
      const results: BaseRecord[] = [];
      for (const item of store.values()) {
        if (isTtlExpired(item)) continue;
        if (item.entityType === entityType) {
          results.push(item);
        }
      }
      return structuredClone(results) as T[];
    });
  }

  public async transactWrite(operations: TransactOperation[]): Promise<void> {
    await this.withLock(async () => {
      const store = await this.loadUnlocked();
      // Validate ALL conditions against a snapshot before mutating anything (atomic!)
      const staged = new Map<string, BaseRecord | null>();

      for (const op of operations) {
        const key = op.type === 'put' ? compositeKey(op.item.PK, op.item.SK) : compositeKey(op.PK, op.SK);
        const current = staged.has(key) ? staged.get(key) ?? undefined : store.get(key);
        evaluateCondition(current, op.condition);

        if (op.type === 'put') {
          staged.set(key, structuredClone(op.item));
        } else if (op.type === 'update') {
          if (!current || isTtlExpired(current)) {
            throw new ConflictError(op.condition?.errorMessage || 'Record does not exist for update.');
          }
          const next = structuredClone(current) as unknown as Record<string, unknown>;
          for (const [k, v] of Object.entries(op.updates)) {
            if (v === undefined) delete next[k];
            else next[k] = v;
          }
          if (op.increments) {
            for (const [k, delta] of Object.entries(op.increments)) {
              next[k] = Math.round(((Number(next[k] ?? 0) + delta) * 100)) / 100;
            }
          }
          next.updatedAt = nowIso();
          staged.set(key, next as unknown as BaseRecord);
        } else if (op.type === 'delete') {
          staged.set(key, null);
        }
      }

      // Commit staged changes atomically
      for (const [key, value] of staged.entries()) {
        if (value === null) store.delete(key);
        else store.set(key, value);
      }
      await this.persistUnlocked(store);
    });
  }
}
