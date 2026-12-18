// A tiny in-memory stand-in for D1, built on node:sqlite, so tests run in plain Node.
// It supports only what the app uses: prepare/bind/first/all/run and batch (one transaction).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function fakeD1(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  const dir = join(import.meta.dirname, '../migrations');
  for (const file of readdirSync(dir).sort()) sqlite.exec(readFileSync(join(dir, file), 'utf8'));

  const statement = (sql: string, args: any[] = []): any => ({
    sql, args,
    bind: (...values: any[]) => statement(sql, values),
    first: async (column?: string) => { const row: any = sqlite.prepare(sql).get(...args); return row ? (column ? row[column] : { ...row }) : null; },
    all: async () => ({ results: sqlite.prepare(sql).all(...args).map((r: any) => ({ ...r })) }),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
  });

  return {
    prepare: (sql: string) => statement(sql),
    batch: async (list: any[]) => {
      sqlite.exec('BEGIN');
      try { const out = []; for (const s of list) out.push(await s.run()); sqlite.exec('COMMIT'); return out; }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  } as any;
}
