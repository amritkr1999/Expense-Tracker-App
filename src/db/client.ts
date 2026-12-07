import type * as SQLite from 'expo-sqlite';
import { drizzle, ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import * as schema from './schema';

export type PayCycleDb = ExpoSQLiteDatabase<typeof schema> & {
  $client: SQLite.SQLiteDatabase;
};

let activeDb: PayCycleDb | null = null;

export function getDb(): PayCycleDb {
  if (!activeDb) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const sqliteModule = require('expo-sqlite') as typeof import('expo-sqlite');
    const sqlite = sqliteModule.openDatabaseSync('paycycle.db');
    activeDb = drizzle(sqlite, { schema });
  }
  return activeDb;
}

/**
 * Allows injecting a custom SQLite client (e.g. in-memory node:sqlite in Jest).
 */
export function setDbClientForTesting(sqliteClient: SQLite.SQLiteDatabase): PayCycleDb {
  activeDb = drizzle(sqliteClient, { schema });
  return activeDb;
}

export function resetDbInstance(): void {
  activeDb = null;
}
