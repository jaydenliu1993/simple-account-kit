/**
 * simple-account-kit — Deterministic In-Memory Stores for testing & prototyping.
 */
import type {
  AccountRecord,
  BookAclEpochEntry,
  BookMemberGrant,
  BookRecord,
  DeletedAccountTombstone,
  IAccountStore,
  IBookStore,
  RecordTombstone,
} from './types';

export class MemoryAccountStore implements IAccountStore {
  private readonly accounts = new Map<string, AccountRecord>();
  private readonly tombstones = new Map<string, DeletedAccountTombstone>();
  private readonly kv = new Map<string, string>();

  listAccounts(): AccountRecord[] {
    return [...this.accounts.values()].map((a) => ({ ...a }));
  }

  findAccountById(id: string): AccountRecord | null {
    const a = this.accounts.get(id);
    return a ? { ...a } : null;
  }

  findAccountByUsername(username: string): AccountRecord | null {
    const needle = username.trim().toLowerCase();
    for (const a of this.accounts.values()) {
      if (a.username.trim().toLowerCase() === needle) return { ...a };
    }
    return null;
  }

  findAccountByUuid(uuid: string): AccountRecord | null {
    for (const a of this.accounts.values()) {
      if (a.member_uuid === uuid) return { ...a };
    }
    return null;
  }

  insertAccount(account: AccountRecord): void {
    this.accounts.set(account.id, { ...account });
  }

  updateAccount(id: string, patch: Partial<AccountRecord>): void {
    const cur = this.accounts.get(id);
    if (!cur) return;
    this.accounts.set(id, { ...cur, ...patch });
  }

  deleteAccount(id: string): void {
    this.accounts.delete(id);
  }

  listDeletedTombstones(): DeletedAccountTombstone[] {
    return [...this.tombstones.values()].map((t) => ({ ...t }));
  }

  upsertDeletedTombstone(tombstone: DeletedAccountTombstone): void {
    const key = tombstone.username.trim().toLowerCase() || tombstone.member_uuid || '';
    if (!key) return;
    const prev = this.tombstones.get(key);
    if (!prev || tombstone.deleted_at > prev.deleted_at) {
      this.tombstones.set(key, { ...tombstone });
    }
  }

  removeDeletedTombstone(username: string, memberUuid?: string): void {
    const key = username.trim().toLowerCase();
    if (key) this.tombstones.delete(key);
    if (memberUuid) {
      for (const [k, v] of this.tombstones.entries()) {
        if (v.member_uuid === memberUuid) this.tombstones.delete(k);
      }
    }
  }

  getKv(key: string): string | null {
    return this.kv.get(key) ?? null;
  }

  setKv(key: string, value: string): void {
    this.kv.set(key, value);
  }

  clearAll(): void {
    this.accounts.clear();
    this.tombstones.clear();
    this.kv.clear();
  }
}

export class MemoryBookStore implements IBookStore {
  private readonly books = new Map<string, BookRecord>();
  private readonly grants = new Map<string, BookMemberGrant[]>();
  private readonly recordTombstones = new Map<string, Map<string, RecordTombstone>>();
  private readonly aclByUser = new Map<string, Record<string, BookAclEpochEntry>>();
  private archivedTs: Record<string, string> = {};
  private uuidAliases: Record<string, string> = {};

  listBooks(options: { includeArchived?: boolean } = {}): BookRecord[] {
    const out: BookRecord[] = [];
    for (const b of this.books.values()) {
      if (!options.includeArchived && b.is_archived) continue;
      out.push({ ...b, meta: b.meta ? { ...b.meta } : undefined });
    }
    return out;
  }

  findBookById(id: string): BookRecord | null {
    const b = this.books.get(id);
    return b ? { ...b, meta: b.meta ? { ...b.meta } : undefined } : null;
  }

  findBookByUuid(uuid: string, includeArchived = false): BookRecord | null {
    for (const b of this.books.values()) {
      if (b.book_uuid === uuid && (includeArchived || !b.is_archived)) {
        return { ...b, meta: b.meta ? { ...b.meta } : undefined };
      }
    }
    return null;
  }

  insertBook(book: BookRecord): void {
    this.books.set(book.id, { ...book, meta: book.meta ? { ...book.meta } : undefined });
  }

  updateBook(id: string, patch: Partial<BookRecord>): void {
    const cur = this.books.get(id);
    if (!cur) return;
    this.books.set(id, { ...cur, ...patch });
  }

  listBookGrants(bookId: string): BookMemberGrant[] {
    return (this.grants.get(bookId) ?? []).map((g) => ({ ...g }));
  }

  listGrantsForAccount(accountId: string): BookMemberGrant[] {
    const out: BookMemberGrant[] = [];
    for (const list of this.grants.values()) {
      for (const g of list) {
        if (g.account_id === accountId) out.push({ ...g });
      }
    }
    return out;
  }

  replaceBookGrants(bookId: string, grants: BookMemberGrant[]): void {
    this.grants.set(
      bookId,
      grants.map((g) => ({ ...g })),
    );
  }

  upsertBookGrant(grant: BookMemberGrant): void {
    const list = this.grants.get(grant.book_id) ?? [];
    const idx = list.findIndex((g) => g.account_id === grant.account_id);
    if (idx >= 0) list[idx] = { ...grant };
    else list.push({ ...grant });
    this.grants.set(grant.book_id, list);
  }

  removeBookGrant(bookId: string, accountId: string): void {
    const list = this.grants.get(bookId);
    if (!list) return;
    this.grants.set(
      bookId,
      list.filter((g) => g.account_id !== accountId),
    );
  }

  removeAllGrantsForAccount(accountId: string): void {
    for (const [bookId, list] of this.grants.entries()) {
      this.grants.set(
        bookId,
        list.filter((g) => g.account_id !== accountId),
      );
    }
  }

  upsertRecordTombstone(tombstone: RecordTombstone): void {
    let map = this.recordTombstones.get(tombstone.book_id);
    if (!map) {
      map = new Map();
      this.recordTombstones.set(tombstone.book_id, map);
    }
    const prev = map.get(tombstone.record_key);
    if (!prev || tombstone.deleted_at > prev.deleted_at) {
      map.set(tombstone.record_key, { ...tombstone });
    }
  }

  removeRecordTombstone(bookId: string, recordKey: string): void {
    this.recordTombstones.get(bookId)?.delete(recordKey);
  }

  listRecordTombstones(bookId: string): RecordTombstone[] {
    const map = this.recordTombstones.get(bookId);
    return map ? [...map.values()].map((t) => ({ ...t })) : [];
  }

  getAclState(username: string): Record<string, BookAclEpochEntry> {
    const k = username.trim().toLowerCase();
    return { ...(this.aclByUser.get(k) ?? {}) };
  }

  setAclState(username: string, state: Record<string, BookAclEpochEntry>): void {
    this.aclByUser.set(username.trim().toLowerCase(), { ...state });
  }

  getArchivedTimestamps(): Record<string, string> {
    return { ...this.archivedTs };
  }

  setArchivedTimestamps(map: Record<string, string>): void {
    this.archivedTs = { ...map };
  }

  getUuidAliases(): Record<string, string> {
    return { ...this.uuidAliases };
  }

  setUuidAliases(map: Record<string, string>): void {
    this.uuidAliases = { ...map };
  }

  clearAll(): void {
    this.books.clear();
    this.grants.clear();
    this.recordTombstones.clear();
    this.aclByUser.clear();
    this.archivedTs = {};
    this.uuidAliases = {};
  }
}
