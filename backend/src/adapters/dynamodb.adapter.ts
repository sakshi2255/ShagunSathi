import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { BaseRecord } from '../types/models.js';
import { ConflictError } from '../utils/errors.js';
import { nowIso } from '../utils/id.js';
import type {
  ConditionCheck,
  DatabaseAdapter,
  QueryOptions,
  TransactOperation,
} from './db.interface.js';

function buildConditionExpression(condition?: ConditionCheck): {
  ConditionExpression?: string;
  ExpressionAttributeNames: Record<string, string>;
  ExpressionAttributeValues: Record<string, unknown>;
} {
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const parts: string[] = [];
  let idx = 0;

  if (!condition) {
    return { ExpressionAttributeNames: names, ExpressionAttributeValues: values };
  }

  if (condition.mustNotExist) {
    parts.push('attribute_not_exists(PK)');
  }
  if (condition.mustExist) {
    parts.push('attribute_exists(PK)');
  }
  if (condition.equals) {
    for (const [k, v] of Object.entries(condition.equals)) {
      const n = `#cn${idx}`;
      const val = `:cv${idx}`;
      names[n] = k;
      values[val] = v;
      parts.push(`${n} = ${val}`);
      idx++;
    }
  }
  if (condition.in) {
    for (const [k, arr] of Object.entries(condition.in)) {
      const n = `#cn${idx}`;
      names[n] = k;
      const placeholders: string[] = [];
      for (const item of arr) {
        const val = `:cv${idx}`;
        values[val] = item;
        placeholders.push(val);
        idx++;
      }
      parts.push(`${n} IN (${placeholders.join(', ')})`);
    }
  }
  if (condition.lte) {
    for (const [k, maxVal] of Object.entries(condition.lte)) {
      const n = `#cn${idx}`;
      const val = `:cv${idx}`;
      names[n] = k;
      values[val] = maxVal;
      parts.push(`${n} <= ${val}`);
      idx++;
    }
  }

  return {
    ConditionExpression: parts.length ? parts.join(' AND ') : undefined,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  };
}

function mapDynamoError(err: unknown, message?: string): never {
  const e = err as { name?: string };
  if (e?.name === 'ConditionalCheckFailedException' || e?.name === 'TransactionCanceledException') {
    throw new ConflictError(message || 'Concurrent update conflict or condition failed.');
  }
  throw err;
}

export class DynamoDbAdapter implements DatabaseAdapter {
  public readonly provider = 'dynamodb' as const;
  private readonly docClient: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(region: string, tableName: string) {
    const client = new DynamoDBClient({ region });
    this.docClient = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
    this.tableName = tableName;
  }

  public async get<T extends BaseRecord>(PK: string, SK: string): Promise<T | null> {
    const res = await this.docClient.send(
      new GetCommand({ TableName: this.tableName, Key: { PK, SK } }),
    );
    return (res.Item as T) ?? null;
  }

  public async put<T extends BaseRecord>(item: T, condition?: ConditionCheck): Promise<T> {
    const cond = buildConditionExpression(condition);
    try {
      await this.docClient.send(
        new PutCommand({
          TableName: this.tableName,
          Item: item,
          ConditionExpression: cond.ConditionExpression,
          ExpressionAttributeNames: Object.keys(cond.ExpressionAttributeNames).length
            ? cond.ExpressionAttributeNames
            : undefined,
          ExpressionAttributeValues: Object.keys(cond.ExpressionAttributeValues).length
            ? cond.ExpressionAttributeValues
            : undefined,
        }),
      );
      return item;
    } catch (err) {
      mapDynamoError(err, condition?.errorMessage);
    }
  }

  public async update<T extends BaseRecord>(
    PK: string,
    SK: string,
    updates: Record<string, unknown>,
    condition?: ConditionCheck,
    increments?: Record<string, number>,
  ): Promise<T> {
    const cond = buildConditionExpression(condition ?? { mustExist: true });
    const names = { ...cond.ExpressionAttributeNames };
    const values = { ...cond.ExpressionAttributeValues };
    const sets: string[] = [];
    const removes: string[] = [];
    let i = 0;

    const merged = { ...updates, updatedAt: nowIso() };
    for (const [k, v] of Object.entries(merged)) {
      const n = `#un${i}`;
      names[n] = k;
      if (v === undefined) {
        removes.push(n);
      } else {
        const val = `:uv${i}`;
        values[val] = v;
        sets.push(`${n} = ${val}`);
      }
      i++;
    }
    if (increments) {
      for (const [k, delta] of Object.entries(increments)) {
        const n = `#un${i}`;
        const val = `:uv${i}`;
        names[n] = k;
        values[val] = delta;
        sets.push(`${n} = if_not_exists(${n}, :zero) + ${val}`);
        values[':zero'] = 0;
        i++;
      }
    }

    const exprParts: string[] = [];
    if (sets.length) exprParts.push(`SET ${sets.join(', ')}`);
    if (removes.length) exprParts.push(`REMOVE ${removes.join(', ')}`);

    try {
      const res = await this.docClient.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { PK, SK },
          UpdateExpression: exprParts.join(' '),
          ConditionExpression: cond.ConditionExpression,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ReturnValues: 'ALL_NEW',
        }),
      );
      return res.Attributes as T;
    } catch (err) {
      mapDynamoError(err, condition?.errorMessage);
    }
  }

  public async delete(PK: string, SK: string, condition?: ConditionCheck): Promise<void> {
    const cond = buildConditionExpression(condition);
    try {
      await this.docClient.send(
        new DeleteCommand({
          TableName: this.tableName,
          Key: { PK, SK },
          ConditionExpression: cond.ConditionExpression,
          ExpressionAttributeNames: Object.keys(cond.ExpressionAttributeNames).length
            ? cond.ExpressionAttributeNames
            : undefined,
          ExpressionAttributeValues: Object.keys(cond.ExpressionAttributeValues).length
            ? cond.ExpressionAttributeValues
            : undefined,
        }),
      );
    } catch (err) {
      mapDynamoError(err, condition?.errorMessage);
    }
  }

  public async query<T extends BaseRecord>(options: QueryOptions): Promise<T[]> {
    const pkAttr = options.indexName ? `${options.indexName}PK` : 'PK';
    const skAttr = options.indexName ? `${options.indexName}SK` : 'SK';
    const names: Record<string, string> = { '#pk': pkAttr };
    const values: Record<string, unknown> = { ':pk': options.pk };
    let keyExpr = '#pk = :pk';
    if (options.skPrefix) {
      names['#sk'] = skAttr;
      values[':sk'] = options.skPrefix;
      keyExpr += ' AND begins_with(#sk, :sk)';
    }
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: options.indexName,
        KeyConditionExpression: keyExpr,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ScanIndexForward: options.scanForward ?? true,
        Limit: options.limit,
      }),
    );
    return (res.Items as T[]) ?? [];
  }

  public async scanByEntity<T extends BaseRecord>(entityType: string): Promise<T[]> {
    const items: T[] = [];
    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await this.docClient.send(
        new ScanCommand({
          TableName: this.tableName,
          FilterExpression: '#et = :et',
          ExpressionAttributeNames: { '#et': 'entityType' },
          ExpressionAttributeValues: { ':et': entityType },
          ExclusiveStartKey: lastKey,
        }),
      );
      if (res.Items) items.push(...(res.Items as T[]));
      lastKey = res.LastEvaluatedKey;
    } while (lastKey);
    return items;
  }

  public async transactWrite(operations: TransactOperation[]): Promise<void> {
    const transactItems = operations.map((op) => {
      const cond = buildConditionExpression(op.condition);
      if (op.type === 'put') {
        return {
          Put: {
            TableName: this.tableName,
            Item: op.item,
            ConditionExpression: cond.ConditionExpression,
            ExpressionAttributeNames: Object.keys(cond.ExpressionAttributeNames).length
              ? cond.ExpressionAttributeNames
              : undefined,
            ExpressionAttributeValues: Object.keys(cond.ExpressionAttributeValues).length
              ? cond.ExpressionAttributeValues
              : undefined,
          },
        };
      }
      if (op.type === 'delete') {
        return {
          Delete: {
            TableName: this.tableName,
            Key: { PK: op.PK, SK: op.SK },
            ConditionExpression: cond.ConditionExpression,
            ExpressionAttributeNames: Object.keys(cond.ExpressionAttributeNames).length
              ? cond.ExpressionAttributeNames
              : undefined,
            ExpressionAttributeValues: Object.keys(cond.ExpressionAttributeValues).length
              ? cond.ExpressionAttributeValues
              : undefined,
          },
        };
      }
      const names = { ...cond.ExpressionAttributeNames };
      const values = { ...cond.ExpressionAttributeValues };
      const sets: string[] = [];
      const removes: string[] = [];
      let i = 0;
      const merged = { ...op.updates, updatedAt: nowIso() };
      for (const [k, v] of Object.entries(merged)) {
        const n = `#tn${i}`;
        names[n] = k;
        if (v === undefined) removes.push(n);
        else {
          const val = `:tv${i}`;
          values[val] = v;
          sets.push(`${n} = ${val}`);
        }
        i++;
      }
      if (op.increments) {
        for (const [k, delta] of Object.entries(op.increments)) {
          const n = `#tn${i}`;
          const val = `:tv${i}`;
          names[n] = k;
          values[val] = delta;
          values[':zero'] = 0;
          sets.push(`${n} = if_not_exists(${n}, :zero) + ${val}`);
          i++;
        }
      }
      const exprParts: string[] = [];
      if (sets.length) exprParts.push(`SET ${sets.join(', ')}`);
      if (removes.length) exprParts.push(`REMOVE ${removes.join(', ')}`);
      return {
        Update: {
          TableName: this.tableName,
          Key: { PK: op.PK, SK: op.SK },
          UpdateExpression: exprParts.join(' '),
          ConditionExpression: cond.ConditionExpression,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
        },
      };
    });

    try {
      await this.docClient.send(new TransactWriteCommand({ TransactItems: transactItems }));
    } catch (err) {
      mapDynamoError(err, operations.find((o) => o.condition?.errorMessage)?.condition?.errorMessage);
    }
  }
}
