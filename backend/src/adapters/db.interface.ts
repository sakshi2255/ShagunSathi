import type { BaseRecord } from '../types/models.js';

export type ConditionCheck = {
  /** Record must NOT exist before writing */
  mustNotExist?: boolean;
  /** Record MUST exist before writing */
  mustExist?: boolean;
  /** Every key/value in equals must strictly match the existing record */
  equals?: Record<string, unknown>;
  /** Numeric fields must be <= value */
  lte?: Record<string, number>;
  /** String field must equal one of these values */
  in?: Record<string, unknown[]>;
  /** Human-readable error message when condition fails */
  errorMessage?: string;
};

export type TransactOperation =
  | {
      type: 'put';
      item: BaseRecord;
      condition?: ConditionCheck;
    }
  | {
      type: 'update';
      PK: string;
      SK: string;
      updates: Record<string, unknown>;
      increments?: Record<string, number>;
      condition?: ConditionCheck;
    }
  | {
      type: 'delete';
      PK: string;
      SK: string;
      condition?: ConditionCheck;
    };

export interface QueryOptions {
  pk: string;
  skPrefix?: string;
  indexName?: 'GSI1' | 'GSI2';
  limit?: number;
  scanForward?: boolean;
}

export interface DatabaseAdapter {
  readonly provider: 'local' | 'dynamodb';
  get<T extends BaseRecord>(PK: string, SK: string): Promise<T | null>;
  put<T extends BaseRecord>(item: T, condition?: ConditionCheck): Promise<T>;
  update<T extends BaseRecord>(
    PK: string,
    SK: string,
    updates: Record<string, unknown>,
    condition?: ConditionCheck,
    increments?: Record<string, number>,
  ): Promise<T>;
  delete(PK: string, SK: string, condition?: ConditionCheck): Promise<void>;
  query<T extends BaseRecord>(options: QueryOptions): Promise<T[]>;
  scanByEntity<T extends BaseRecord>(entityType: string): Promise<T[]>;
  transactWrite(operations: TransactOperation[]): Promise<void>;
}
