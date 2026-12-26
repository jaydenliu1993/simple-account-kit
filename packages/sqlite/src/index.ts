/**
 * simple-account-kit/sqlite — Universal SQLite / sql.js Storage Adapters.
 * Zero native dependencies: works identically on Electron `sql.js`, Browser/PWA `sql.js`,
 * or wrapped `better-sqlite3` via the minimal `ISqlExecutor` interface.
 */
import type {
  AccountRecord,
  BookAclEpochEntry,
  BookMemberGrant,
  BookRecord,
  BookRole,
  BookVisibility,
  DeletedAccountTombstone,
  IAccountStore,
  IBookStore,
  RecordTombstone,
  SystemRole,
} from '@simple-account-kit/core';

export interface ISqlExecutor {
  run(sql: string, params?: unknown[]): void;
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): T[];
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): T | null;
  persist?(): void | Promise<void>;
}

/**
 * Standard SQLite DDL creating the reusable account, book/space RBAC,
 * tombstone, and ACL metadata tables (idempotent `CREATE TABLE IF NOT EXISTS`).
 */
export const SIMPLE_ACCOUNT_SQLITE_DDL = `
CREATE TABLE IF NOT EXISTS sak_accounts (
  id TEXT PRIMARY KEY,
  member_uuid TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#0EA5E9',
  system_role TEXT NOT NULL DEFAULT 'member',
  is_default INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT NOT NULL DEFAULT '',
  kdf_salt TEXT NOT NULL DEFAULT '',
  wrapped_umk TEXT NOT NULL DEFAULT '',
  public_key TEXT NOT NULL DEFAULT '',
  wrapped_private_key TEXT NOT NULL DEFAULT '',
  auth_updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sak_deleted_accounts (
  username TEXT PRIMARY KEY,
  member_uuid TEXT,
  deleted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sak_books (
  id TEXT PRIMARY KEY,
  book_uuid TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'Wallet',
  color TEXT NOT NULL DEFAULT '#0D9488',
  owner_account_id TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private',
  is_default INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  book_key_b64 TEXT NOT NULL DEFAULT '',
  sharing_updated_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  pending_push INTEGER NOT NULL DEFAULT 0,
  meta_json TEXT
);

CREATE TABLE IF NOT EXISTS sak_book_grants (
  book_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  role TEXT NOT NULL,
  granted_at TEXT,
  PRIMARY KEY (book_id, account_id)
);

CREATE TABLE IF NOT EXISTS sak_record_tombstones (
  book_id TEXT NOT NULL,
  record_key TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  PRIMARY KEY (book_id, record_key)
);

CREATE TABLE IF NOT EXISTS sak_kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export function initSimpleAccountSchema(sql: ISqlExecutor): void {
  const statements = SIMPLE_ACCOUNT_SQLITE_DDL.split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of statements) {
    sql.run(stmt);
  }
}

function mapAccountRow(r: Record<string, unknown>): AccountRecord {
  return {
    id: String(r.id),
    member_uuid: String(r.member_uuid),
    username: String(r.username),
    display_name: String(r.display_name),
    avatar_color: String(r.avatar_color || '#0EA5E9'),
    system_role: r.system_role === 'admin' ? 'admin' : ('member' as SystemRole),
    is_default: Number(r.is_default) === 1,
    password_hash: String(r.password_hash || ''),
    kdf_salt: String(r.kdf_salt || ''),
    wrapped_umk: String(r.wrapped_umk || ''),
    public_key: String(r.public_key || ''),
    wrapped_private_key: String(r.wrapped_private_key || ''),
    auth_updated_at: String(r.auth_updated_at || ''),
    created_at: String(r.created_at || ''),
  };
}

function mapBookRow(r: Record<string, unknown>): BookRecord {
  let meta: Record<string, unknown> | undefined;
  if (typeof r.meta_json === 'string' && r.meta_json) {
    try {
      meta = JSON.parse(r.meta_json) as Record<string, unknown>;
    } catch {
      meta = undefined;
    }
  }
  return {
    id: String(r.id),
    book_uuid: String(r.book_uuid),
    name: String(r.name),
    description: String(r.description || ''),
    icon: String(r.icon || 'Wallet'),
    color: String(r.color || '#0D9488'),
    owner_account_id: String(r.owner_account_id),
    visibility: r.visibility === 'shared' ? 'shared' : ('private' as BookVisibility),
    is_default: Number(r.is_default) === 1,
    is_archived: Number(r.is_archived) === 1,
    book_key_b64: String(r.book_key_b64 || ''),
    sharing_updated_at: String(r.sharing_updated_at || ''),
    updated_at: String(r.updated_at || ''),
    created_at: String(r.created_at || ''),
    pending_push: Number(r.pending_push) === 1,
    meta,
  };
}

export class SqlAccountStore implements IAccountStore {
  constructor(private readonly sql: ISqlExecutor) {}

  listAccounts(): AccountRecord[] {
    return this.sql.queryAll('SELECT * FROM sak_accounts ORDER BY is_default DESC, created_at ASC').map(mapAccountRow);
  }

  findAccountById(id: string): AccountRecord | null {
    const r = this.sql.queryOne('SELECT * FROM sak_accounts WHERE id = ?', [id]);
    return r ? mapAccountRow(r) : null;
  }

  findAccountByUsername(username: string): AccountRecord | null {
    const r = this.sql.queryOne('SELECT * FROM sak_accounts WHERE lower(username) = lower(?)', [username.trim()]);
    return r ? mapAccountRow(r) : null;
  }

  findAccountByUuid(uuid: string): AccountRecord | null {
    const r = this.sql.queryOne('SELECT * FROM sak_accounts WHERE member_uuid = ?', [uuid]);
    return r ? mapAccountRow(r) : null;
  }

  insertAccount(a: AccountRecord): void {
    this.sql.run(
      `INSERT INTO sak_accounts (
        id, member_uuid, username, display_name, avatar_color, system_role, is_default,
        password_hash, kdf_salt, wrapped_umk, public_key, wrapped_private_key, auth_updated_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        a.id,
        a.member_uuid,
        a.username,
        a.display_name,
        a.avatar_color,
        a.system_role,
        a.is_default ? 1 : 0,
        a.password_hash,
        a.kdf_salt,
        a.wrapped_umk,
        a.public_key,
        a.wrapped_private_key,
        a.auth_updated_at,
        a.created_at,
      ],
    );
  }

  updateAccount(id: string, patch: Partial<AccountRecord>): void {
    const cur = this.findAccountById(id);
    if (!cur) return;
    const next = { ...cur, ...patch };
    this.sql.run(
      `UPDATE sak_accounts SET
        member_uuid = ?, username = ?, display_name = ?, avatar_color = ?, system_role = ?, is_default = ?,
        password_hash = ?, kdf_salt = ?, wrapped_umk = ?, public_key = ?, wrapped_private_key = ?, auth_updated_at = ?
       WHERE id = ?`,
      [
        next.member_uuid,
        next.username,
        next.display_name,
        next.avatar_color,
        next.system_role,
        next.is_default ? 1 : 0,
        next.password_hash,
        next.kdf_salt,
        next.wrapped_umk,
        next.public_key,
        next.wrapped_private_key,
        next.auth_updated_at,
        id,
      ],
    );
  }

  deleteAccount(id: string): void {
    this.sql.run('DELETE FROM sak_accounts WHERE id = ?', [id]);
  }

  listDeletedTombstones(): DeletedAccountTombstone[] {
    return this.sql.queryAll('SELECT username, member_uuid, deleted_at FROM sak_deleted_accounts').map((r) => ({
      username: String(r.username || ''),
      member_uuid: r.member_uuid ? String(r.member_uuid) : undefined,
      deleted_at: String(r.deleted_at || ''),
    }));
  }

  upsertDeletedTombstone(t: DeletedAccountTombstone): void {
    const u = t.username.trim().toLowerCase();
    if (!u) return;
    this.sql.run(
      `INSERT INTO sak_deleted_accounts (username, member_uuid, deleted_at) VALUES (?, ?, ?)
       ON CONFLICT(username) DO UPDATE SET
         member_uuid = COALESCE(excluded.member_uuid, sak_deleted_accounts.member_uuid),
         deleted_at = CASE WHEN excluded.deleted_at > sak_deleted_accounts.deleted_at THEN excluded.deleted_at ELSE sak_deleted_accounts.deleted_at END`,
      [u, t.member_uuid ?? null, t.deleted_at],
    );
  }

  removeDeletedTombstone(username: string, memberUuid?: string): void {
    const u = username.trim().toLowerCase();
    if (u) this.sql.run('DELETE FROM sak_deleted_accounts WHERE username = ?', [u]);
    if (memberUuid) this.sql.run('DELETE FROM sak_deleted_accounts WHERE member_uuid = ?', [memberUuid]);
  }

  getKv(key: string): string | null {
    const r = this.sql.queryOne<{ value: string }>('SELECT value FROM sak_kv WHERE key = ?', [key]);
    return r ? String(r.value) : null;
  }

  setKv(key: string, value: string): void {
    this.sql.run('INSERT OR REPLACE INTO sak_kv (key, value) VALUES (?, ?)', [key, value]);
  }

  clearAll(): void {
    this.sql.run('DELETE FROM sak_accounts');
    this.sql.run('DELETE FROM sak_deleted_accounts');
    this.sql.run("DELETE FROM sak_kv WHERE key NOT LIKE 'acl:%' AND key NOT IN ('book_archived_ts', 'book_uuid_aliases')");
  }

  persist(): void | Promise<void> {
    return this.sql.persist?.();
  }
}

export class SqlBookStore implements IBookStore {
  constructor(private readonly sql: ISqlExecutor) {}

  listBooks(options: { includeArchived?: boolean } = {}): BookRecord[] {
    const query = options.includeArchived
      ? 'SELECT * FROM sak_books ORDER BY is_default DESC, created_at ASC'
      : 'SELECT * FROM sak_books WHERE is_archived = 0 ORDER BY is_default DESC, created_at ASC';
    return this.sql.queryAll(query).map(mapBookRow);
  }

  findBookById(id: string): BookRecord | null {
    const r = this.sql.queryOne('SELECT * FROM sak_books WHERE id = ?', [id]);
    return r ? mapBookRow(r) : null;
  }

  findBookByUuid(uuid: string, includeArchived = false): BookRecord | null {
    const query = includeArchived
      ? 'SELECT * FROM sak_books WHERE book_uuid = ?'
      : 'SELECT * FROM sak_books WHERE book_uuid = ? AND is_archived = 0';
    const r = this.sql.queryOne(query, [uuid]);
    return r ? mapBookRow(r) : null;
  }

  insertBook(b: BookRecord): void {
    this.sql.run(
      `INSERT INTO sak_books (
        id, book_uuid, name, description, icon, color, owner_account_id, visibility,
        is_default, is_archived, book_key_b64, sharing_updated_at, updated_at, created_at, pending_push, meta_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.id,
        b.book_uuid,
        b.name,
        b.description ?? '',
        b.icon ?? 'Wallet',
        b.color ?? '#0D9488',
        b.owner_account_id,
        b.visibility,
        b.is_default ? 1 : 0,
        b.is_archived ? 1 : 0,
        b.book_key_b64,
        b.sharing_updated_at,
        b.updated_at,
        b.created_at,
        b.pending_push ? 1 : 0,
        b.meta ? JSON.stringify(b.meta) : null,
      ],
    );
  }

  updateBook(id: string, patch: Partial<BookRecord>): void {
    const cur = this.findBookById(id);
    if (!cur) return;
    const next = { ...cur, ...patch };
    this.sql.run(
      `UPDATE sak_books SET
        book_uuid = ?, name = ?, description = ?, icon = ?, color = ?, owner_account_id = ?, visibility = ?,
        is_default = ?, is_archived = ?, book_key_b64 = ?, sharing_updated_at = ?, updated_at = ?, pending_push = ?, meta_json = ?
       WHERE id = ?`,
      [
        next.book_uuid,
        next.name,
        next.description ?? '',
        next.icon ?? 'Wallet',
        next.color ?? '#0D9488',
        next.owner_account_id,
        next.visibility,
        next.is_default ? 1 : 0,
        next.is_archived ? 1 : 0,
        next.book_key_b64,
        next.sharing_updated_at,
        next.updated_at,
        next.pending_push ? 1 : 0,
        next.meta ? JSON.stringify(next.meta) : null,
        id,
      ],
    );
  }

  listBookGrants(bookId: string): BookMemberGrant[] {
    return this.sql.queryAll('SELECT book_id, account_id, role, granted_at FROM sak_book_grants WHERE book_id = ?', [bookId]).map((r) => ({
      book_id: String(r.book_id),
      account_id: String(r.account_id),
      role: (r.role === 'owner' || r.role === 'viewer' ? r.role : 'editor') as BookRole,
      granted_at: r.granted_at ? String(r.granted_at) : undefined,
    }));
  }

  listGrantsForAccount(accountId: string): BookMemberGrant[] {
    return this.sql.queryAll('SELECT book_id, account_id, role, granted_at FROM sak_book_grants WHERE account_id = ?', [accountId]).map((r) => ({
      book_id: String(r.book_id),
      account_id: String(r.account_id),
      role: (r.role === 'owner' || r.role === 'viewer' ? r.role : 'editor') as BookRole,
      granted_at: r.granted_at ? String(r.granted_at) : undefined,
    }));
  }

  replaceBookGrants(bookId: string, grants: BookMemberGrant[]): void {
    this.sql.run('DELETE FROM sak_book_grants WHERE book_id = ?', [bookId]);
    for (const g of grants) {
      this.upsertBookGrant(g);
    }
  }

  upsertBookGrant(grant: BookMemberGrant): void {
    this.sql.run(
      'INSERT OR REPLACE INTO sak_book_grants (book_id, account_id, role, granted_at) VALUES (?, ?, ?, ?)',
      [grant.book_id, grant.account_id, grant.role, grant.granted_at ?? null],
    );
  }

  removeBookGrant(bookId: string, accountId: string): void {
    this.sql.run('DELETE FROM sak_book_grants WHERE book_id = ? AND account_id = ?', [bookId, accountId]);
  }

  removeAllGrantsForAccount(accountId: string): void {
    this.sql.run('DELETE FROM sak_book_grants WHERE account_id = ?', [accountId]);
  }

  upsertRecordTombstone(t: RecordTombstone): void {
    this.sql.run(
      `INSERT INTO sak_record_tombstones (book_id, record_key, deleted_at) VALUES (?, ?, ?)
       ON CONFLICT(book_id, record_key) DO UPDATE SET
         deleted_at = CASE WHEN excluded.deleted_at > sak_record_tombstones.deleted_at THEN excluded.deleted_at ELSE sak_record_tombstones.deleted_at END`,
      [t.book_id, t.record_key, t.deleted_at],
    );
  }

  removeRecordTombstone(bookId: string, recordKey: string): void {
    this.sql.run('DELETE FROM sak_record_tombstones WHERE book_id = ? AND record_key = ?', [bookId, recordKey]);
  }

  listRecordTombstones(bookId: string): RecordTombstone[] {
    return this.sql
      .queryAll('SELECT book_id, record_key, deleted_at FROM sak_record_tombstones WHERE book_id = ?', [bookId])
      .map((r) => ({
        book_id: String(r.book_id),
        record_key: String(r.record_key),
        deleted_at: String(r.deleted_at),
      }));
  }

  getAclState(username: string): Record<string, BookAclEpochEntry> {
    return this.readJsonKv<Record<string, BookAclEpochEntry>>(`acl:${username.trim().toLowerCase()}`, {});
  }

  setAclState(username: string, state: Record<string, BookAclEpochEntry>): void {
    this.writeJsonKv(`acl:${username.trim().toLowerCase()}`, state);
  }

  getArchivedTimestamps(): Record<string, string> {
    return this.readJsonKv<Record<string, string>>('book_archived_ts', {});
  }

  setArchivedTimestamps(map: Record<string, string>): void {
    this.writeJsonKv('book_archived_ts', map);
  }

  getUuidAliases(): Record<string, string> {
    return this.readJsonKv<Record<string, string>>('book_uuid_aliases', {});
  }

  setUuidAliases(map: Record<string, string>): void {
    this.writeJsonKv('book_uuid_aliases', map);
  }

  clearAll(): void {
    this.sql.run('DELETE FROM sak_books');
    this.sql.run('DELETE FROM sak_book_grants');
    this.sql.run('DELETE FROM sak_record_tombstones');
    this.sql.run("DELETE FROM sak_kv WHERE key LIKE 'acl:%' OR key IN ('book_archived_ts', 'book_uuid_aliases')");
  }

  persist(): void | Promise<void> {
    return this.sql.persist?.();
  }

  private readJsonKv<T>(key: string, fallback: T): T {
    const r = this.sql.queryOne<{ value: string }>('SELECT value FROM sak_kv WHERE key = ?', [key]);
    if (!r?.value) return fallback;
    try {
      return JSON.parse(String(r.value)) as T;
    } catch {
      return fallback;
    }
  }

  private writeJsonKv(key: string, value: unknown): void {
    this.sql.run('INSERT OR REPLACE INTO sak_kv (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]);
  }
}
