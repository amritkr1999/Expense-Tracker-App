import type * as ExpoSQLite from 'expo-sqlite';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    exec: (sql: string) => void;
    close: () => void;
    prepare: (sql: string) => {
      run: (...params: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint };
      all: (...params: unknown[]) => unknown[];
      get: (...params: unknown[]) => unknown;
      setReturnArrays: (enabled: boolean) => void;
    };
  };
};

function normalizeParams(params: unknown[]): unknown[] {
  return params.map((p) => (p === undefined ? null : p));
}

export function createInMemoryExpoSqliteClient(): ExpoSQLite.SQLiteDatabase {
  const rawDb = new DatabaseSync(':memory:');

  const adapter = {
    execSync(sql: string) {
      rawDb.exec(sql);
    },
    closeSync() {
      rawDb.close();
    },
    prepareSync(sql: string) {
      const stmt = rawDb.prepare(sql);
      return {
        executeSync(params: unknown[] = []) {
          const bound = normalizeParams(Array.isArray(params) ? params : []);
          const upper = sql.trimStart().toUpperCase();
          const isReader =
            upper.startsWith('SELECT') ||
            upper.startsWith('PRAGMA') ||
            upper.startsWith('WITH') ||
            upper.includes('RETURNING');

          if (isReader) {
            stmt.setReturnArrays(false);
            const rows = stmt.all(...bound);
            return {
              changes: 0,
              lastInsertRowId: 0,
              getAllSync: () => rows,
              getFirstSync: () => rows[0] ?? null,
            };
          }

          const res = stmt.run(...bound);
          return {
            changes: Number(res.changes),
            lastInsertRowId: Number(res.lastInsertRowid),
            getAllSync: () => [],
            getFirstSync: () => null,
          };
        },
        executeForRawResultSync(params: unknown[] = []) {
          const bound = normalizeParams(Array.isArray(params) ? params : []);
          const upper = sql.trimStart().toUpperCase();
          const isReader =
            upper.startsWith('SELECT') ||
            upper.startsWith('PRAGMA') ||
            upper.startsWith('WITH') ||
            upper.includes('RETURNING');

          if (isReader) {
            stmt.setReturnArrays(true);
            const rows = stmt.all(...bound);
            return {
              getAllSync: () => rows,
            };
          }

          stmt.run(...bound);
          return {
            getAllSync: () => [],
          };
        },
      };
    },
  };

  return adapter as unknown as ExpoSQLite.SQLiteDatabase;
}
