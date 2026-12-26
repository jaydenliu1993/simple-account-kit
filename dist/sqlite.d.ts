type SystemRole = 'admin' | 'member';
interface AccountRecord {
    id: string;
    member_uuid: string;
    username: string;
    display_name: string;
    avatar_color: string;
    system_role: SystemRole;
    is_default: boolean;
    password_hash: string;
    kdf_salt: string;
    wrapped_umk: string;
    public_key: string;
    wrapped_private_key: string;
    auth_updated_at: string;
    created_at: string;
}
interface DeletedAccountTombstone {
    username: string;
    member_uuid?: string;
    deleted_at: string;
}
type BookRole = 'owner' | 'editor' | 'viewer';
type BookVisibility = 'private' | 'shared';
interface BookMemberGrant {
    book_id: string;
    account_id: string;
    role: BookRole;
    granted_at?: string;
}
interface BookRecord {
    id: string;
    book_uuid: string;
    name: string;
    description?: string;
    icon?: string;
    color?: string;
    owner_account_id: string;
    visibility: BookVisibility;
    is_default: boolean;
    is_archived: boolean;
    /** Base64 256-bit shared symmetric key (SMK / LK); rotated on sharing changes & ownership transfer. */
    book_key_b64: string;
    /** Monotonic timestamp of the latest sharing / ACL / ownership epoch. */
    sharing_updated_at: string;
    updated_at: string;
    created_at: string;
    /** Forces one-shot push even if current user downgraded to viewer/none (e.g. after transferring ownership). */
    pending_push?: boolean;
    /** Optional host-domain metadata (e.g. medical relation/blood_type or financial budget_cents). */
    meta?: Record<string, unknown>;
}
interface BookAclEpochEntry {
    ts: string;
    revoked: boolean;
}
interface RecordTombstone {
    book_id: string;
    record_key: string;
    deleted_at: string;
}
interface IAccountStore {
    listAccounts(): AccountRecord[];
    findAccountById(id: string): AccountRecord | null;
    findAccountByUsername(username: string): AccountRecord | null;
    findAccountByUuid(uuid: string): AccountRecord | null;
    insertAccount(account: AccountRecord): void;
    updateAccount(id: string, patch: Partial<AccountRecord>): void;
    deleteAccount(id: string): void;
    listDeletedTombstones(): DeletedAccountTombstone[];
    upsertDeletedTombstone(tombstone: DeletedAccountTombstone): void;
    removeDeletedTombstone(username: string, memberUuid?: string): void;
    getKv?(key: string): string | null;
    setKv?(key: string, value: string): void;
    clearAll?(): void;
    persist?(): void | Promise<void>;
}
interface IBookStore {
    listBooks(options?: {
        includeArchived?: boolean;
    }): BookRecord[];
    findBookById(id: string): BookRecord | null;
    findBookByUuid(uuid: string, includeArchived?: boolean): BookRecord | null;
    insertBook(book: BookRecord): void;
    updateBook(id: string, patch: Partial<BookRecord>): void;
    listBookGrants(bookId: string): BookMemberGrant[];
    listGrantsForAccount(accountId: string): BookMemberGrant[];
    replaceBookGrants(bookId: string, grants: BookMemberGrant[]): void;
    upsertBookGrant(grant: BookMemberGrant): void;
    removeBookGrant(bookId: string, accountId: string): void;
    removeAllGrantsForAccount(accountId: string): void;
    upsertRecordTombstone(tombstone: RecordTombstone): void;
    removeRecordTombstone(bookId: string, recordKey: string): void;
    listRecordTombstones(bookId: string): RecordTombstone[];
    getAclState(username: string): Record<string, BookAclEpochEntry>;
    setAclState(username: string, state: Record<string, BookAclEpochEntry>): void;
    getArchivedTimestamps(): Record<string, string>;
    setArchivedTimestamps(map: Record<string, string>): void;
    getUuidAliases(): Record<string, string>;
    setUuidAliases(map: Record<string, string>): void;
    clearAll?(): void;
    persist?(): void | Promise<void>;
}

/**
 * simple-account-kit/sqlite — Universal SQLite / sql.js Storage Adapters.
 * Zero native dependencies: works identically on Electron `sql.js`, Browser/PWA `sql.js`,
 * or wrapped `better-sqlite3` via the minimal `ISqlExecutor` interface.
 */

interface ISqlExecutor {
    run(sql: string, params?: unknown[]): void;
    queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): T[];
    queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): T | null;
    persist?(): void | Promise<void>;
}
/**
 * Standard SQLite DDL creating the reusable account, book/space RBAC,
 * tombstone, and ACL metadata tables (idempotent `CREATE TABLE IF NOT EXISTS`).
 */
declare const SIMPLE_ACCOUNT_SQLITE_DDL = "\nCREATE TABLE IF NOT EXISTS sak_accounts (\n  id TEXT PRIMARY KEY,\n  member_uuid TEXT NOT NULL UNIQUE,\n  username TEXT NOT NULL UNIQUE,\n  display_name TEXT NOT NULL,\n  avatar_color TEXT NOT NULL DEFAULT '#0EA5E9',\n  system_role TEXT NOT NULL DEFAULT 'member',\n  is_default INTEGER NOT NULL DEFAULT 0,\n  password_hash TEXT NOT NULL DEFAULT '',\n  kdf_salt TEXT NOT NULL DEFAULT '',\n  wrapped_umk TEXT NOT NULL DEFAULT '',\n  public_key TEXT NOT NULL DEFAULT '',\n  wrapped_private_key TEXT NOT NULL DEFAULT '',\n  auth_updated_at TEXT NOT NULL,\n  created_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS sak_deleted_accounts (\n  username TEXT PRIMARY KEY,\n  member_uuid TEXT,\n  deleted_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS sak_books (\n  id TEXT PRIMARY KEY,\n  book_uuid TEXT NOT NULL UNIQUE,\n  name TEXT NOT NULL,\n  description TEXT NOT NULL DEFAULT '',\n  icon TEXT NOT NULL DEFAULT 'Wallet',\n  color TEXT NOT NULL DEFAULT '#0D9488',\n  owner_account_id TEXT NOT NULL,\n  visibility TEXT NOT NULL DEFAULT 'private',\n  is_default INTEGER NOT NULL DEFAULT 0,\n  is_archived INTEGER NOT NULL DEFAULT 0,\n  book_key_b64 TEXT NOT NULL DEFAULT '',\n  sharing_updated_at TEXT NOT NULL,\n  updated_at TEXT NOT NULL,\n  created_at TEXT NOT NULL,\n  pending_push INTEGER NOT NULL DEFAULT 0,\n  meta_json TEXT\n);\n\nCREATE TABLE IF NOT EXISTS sak_book_grants (\n  book_id TEXT NOT NULL,\n  account_id TEXT NOT NULL,\n  role TEXT NOT NULL,\n  granted_at TEXT,\n  PRIMARY KEY (book_id, account_id)\n);\n\nCREATE TABLE IF NOT EXISTS sak_record_tombstones (\n  book_id TEXT NOT NULL,\n  record_key TEXT NOT NULL,\n  deleted_at TEXT NOT NULL,\n  PRIMARY KEY (book_id, record_key)\n);\n\nCREATE TABLE IF NOT EXISTS sak_kv (\n  key TEXT PRIMARY KEY,\n  value TEXT NOT NULL\n);\n";
declare function initSimpleAccountSchema(sql: ISqlExecutor): void;
declare class SqlAccountStore implements IAccountStore {
    private readonly sql;
    constructor(sql: ISqlExecutor);
    listAccounts(): AccountRecord[];
    findAccountById(id: string): AccountRecord | null;
    findAccountByUsername(username: string): AccountRecord | null;
    findAccountByUuid(uuid: string): AccountRecord | null;
    insertAccount(a: AccountRecord): void;
    updateAccount(id: string, patch: Partial<AccountRecord>): void;
    deleteAccount(id: string): void;
    listDeletedTombstones(): DeletedAccountTombstone[];
    upsertDeletedTombstone(t: DeletedAccountTombstone): void;
    removeDeletedTombstone(username: string, memberUuid?: string): void;
    getKv(key: string): string | null;
    setKv(key: string, value: string): void;
    clearAll(): void;
    persist(): void | Promise<void>;
}
declare class SqlBookStore implements IBookStore {
    private readonly sql;
    constructor(sql: ISqlExecutor);
    listBooks(options?: {
        includeArchived?: boolean;
    }): BookRecord[];
    findBookById(id: string): BookRecord | null;
    findBookByUuid(uuid: string, includeArchived?: boolean): BookRecord | null;
    insertBook(b: BookRecord): void;
    updateBook(id: string, patch: Partial<BookRecord>): void;
    listBookGrants(bookId: string): BookMemberGrant[];
    listGrantsForAccount(accountId: string): BookMemberGrant[];
    replaceBookGrants(bookId: string, grants: BookMemberGrant[]): void;
    upsertBookGrant(grant: BookMemberGrant): void;
    removeBookGrant(bookId: string, accountId: string): void;
    removeAllGrantsForAccount(accountId: string): void;
    upsertRecordTombstone(t: RecordTombstone): void;
    removeRecordTombstone(bookId: string, recordKey: string): void;
    listRecordTombstones(bookId: string): RecordTombstone[];
    getAclState(username: string): Record<string, BookAclEpochEntry>;
    setAclState(username: string, state: Record<string, BookAclEpochEntry>): void;
    getArchivedTimestamps(): Record<string, string>;
    setArchivedTimestamps(map: Record<string, string>): void;
    getUuidAliases(): Record<string, string>;
    setUuidAliases(map: Record<string, string>): void;
    clearAll(): void;
    persist(): void | Promise<void>;
    private readJsonKv;
    private writeJsonKv;
}

export { SIMPLE_ACCOUNT_SQLITE_DDL, SqlAccountStore, SqlBookStore, initSimpleAccountSchema };
export type { ISqlExecutor };
