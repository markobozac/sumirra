/** Read-only connection for page builds. Never import this from an island. */
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';

export const DB_FILE = 'data/sumirra.sqlite';

export const openReadOnly = (file: string = DB_FILE) =>
  drizzle(new Database(file, { readonly: true, fileMustExist: true }), { schema });
