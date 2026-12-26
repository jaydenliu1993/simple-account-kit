import { describe, expect, it } from 'vitest';
import {
  AccountError,
  AccountManager,
  BookAccessManager,
  MemoryAccountStore,
  MemoryBookStore,
  RecordMigrationCoordinator,
  createSharePackage,
  createSyncAccountBridge,
  parseSharePackage,
  unwrapKeyWithRsaPrivate,
} from '@simple-account-kit/core';
import { SqlAccountStore, SqlBookStore, initSimpleAccountSchema, type ISqlExecutor } from '@simple-account-kit/sqlite';

describe('Books RBAC, Sharing, Visibility Conversion, Ownership Transfer, Anti-Tamper ACL & Record Migration', () => {
  it('enforces RBAC, rotates SMK on sharing/conversion, wraps RSA envelopes, and transfers ownership with pendingPush', async () => {
    const accountStore = new MemoryAccountStore();
    const bookStore = new MemoryBookStore();
    const accounts = new AccountManager({ store: accountStore, bookStore });
    const books = new BookAccessManager(accountStore, bookStore);

    const admin = await accounts.ensureDefaultAdmin({ password: 'AdminPass#1' });
    await accounts.login('admin', 'AdminPass#1');
    const wife = await accounts.adminCreateAccount({ username: 'wife', password: 'WifePass#1', display_name: 'Wife' });
    const guest = await accounts.adminCreateAccount({ username: 'guest', password: 'GuestPass#1', display_name: 'Guest' });

    const book = await books.createBook(admin.id, { name: '家庭账本', visibility: 'private' });
    const initialKey = book.book_key_b64;
    expect(books.listVisibleBooks(wife.id)).toHaveLength(0);

    // 1. Convert private -> shared (wife=editor, guest=viewer) -> rotates SMK & wraps RSA envelopes
    const shared = await books.convertBookVisibility(admin.id, book.id, 'shared', [
      { account_id: wife.id, role: 'editor' },
      { account_id: guest.id, role: 'viewer' },
    ]);
    expect(shared.rotated_key_b64).not.toBe(initialKey);
    expect(shared.key_envelopes['admin']).toBeTruthy();
    expect(shared.key_envelopes['wife']).toBeTruthy();
    expect(shared.key_envelopes['guest']).toBeTruthy();

    // Wife unwraps SMK with her RSA private key
    const wifeLogin = await accounts.login('wife', 'WifePass#1');
    const unwrapped = await unwrapKeyWithRsaPrivate(shared.key_envelopes['wife'], wifeLogin.keyring.privateKey!);
    expect(unwrapped).toBe(shared.rotated_key_b64);

    // RBAC checks: wife can edit, guest can view only, neither can manage sharing
    expect(books.getBookWithAccess(wife.id, book.id)?.can_edit).toBe(true);
    expect(books.getBookWithAccess(guest.id, book.id)?.can_edit).toBe(false);
    expect(books.getBookWithAccess(wife.id, book.id)?.can_manage_sharing).toBe(false);
    await expect(books.updateBookSharing(wife.id, book.id, 'private', [])).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // 2. Ownership transfer: admin -> wife with keepOldOwnerRole='none'
    //    MUST stay shared (wrapped to wife's RSA key) AND set pending_push=true so admin still uploads transfer shard once!
    await accounts.login('admin', 'AdminPass#1');
    const transfer = await books.transferBookOwnership(admin.id, book.id, wife.id, { keepOldOwnerRole: 'none' });
    expect(transfer.book.owner_account_id).toBe(wife.id);
    expect(transfer.book.visibility).toBe('shared');
    expect(transfer.pending_push).toBe(true);
    expect(transfer.key_envelopes['wife']).toBeTruthy();
    expect(transfer.key_envelopes['admin']).toBeUndefined();

    // Admin no longer sees the book in visible list, BUT listSyncableBooks STILL includes it until clearBookPendingPush!
    expect(books.listVisibleBooks(admin.id).some((b) => b.id === book.id)).toBe(false);
    expect(books.listSyncableBooks(admin.id).some((b) => b.id === book.id)).toBe(true);

    // Wife unwraps new rotated key & is now owner
    const wifeLogin2 = await accounts.login('wife', 'WifePass#1');
    expect(await unwrapKeyWithRsaPrivate(transfer.key_envelopes['wife'], wifeLogin2.keyring.privateKey!)).toBe(
      transfer.rotated_key_b64,
    );
    expect(books.getBookWithAccess(wife.id, book.id)?.current_role).toBe('owner');
    expect(books.getBookWithAccess(wife.id, book.id)?.can_manage_sharing).toBe(true);

    // After sync pushes transfer shard, clearing pending_push removes it from admin's syncable books
    books.clearBookPendingPush(book.book_uuid);
    expect(books.listSyncableBooks(admin.id).some((b) => b.id === book.id)).toBe(false);
  });

  it('enforces anti-tamper outer-envelope ACL revocation and prevents forged archive headers', async () => {
    const accountStore = new MemoryAccountStore();
    const bookStore = new MemoryBookStore();
    const accounts = new AccountManager({ store: accountStore, bookStore });
    const books = new BookAccessManager(accountStore, bookStore);

    const admin = await accounts.ensureDefaultAdmin({ password: 'AdminPass#1' });
    await accounts.login('admin', 'AdminPass#1');
    const wife = await accounts.adminCreateAccount({ username: 'wife', password: 'WifePass#1' });

    const b = await books.createBook(admin.id, { name: '宝宝账本', visibility: 'private' });
    const shared = await books.updateBookSharing(admin.id, b.id, 'shared', [{ account_id: wife.id, role: 'editor' }]);
    expect(books.listVisibleBooks(wife.id)).toHaveLength(1);

    // 1. Forged `is_archived: true` header against wife who STILL has a valid key envelope:
    //    MUST NOT immediately archive locally before authenticated AES-GCM decrypt!
    const forgedEval = books.evaluateRemoteBookEnvelope(
      {
        book_uuid: b.book_uuid,
        scope: 'shared',
        owner_username: 'admin',
        sharing_updated_at: shared.sharing_updated_at,
        is_archived: true,
        key_envelopes: shared.key_envelopes,
      },
      'wife',
    );
    expect(forgedEval.skipDecrypt).toBe(false);
    expect(bookStore.findBookById(b.id)?.is_archived).toBe(false);

    // 2. Owner revokes wife (newer sharing_updated_at, wife removed from key_envelopes):
    //    Wife CANNOT decrypt the new key, yet evaluateRemoteBookEnvelope immediately revokes local access!
    const newerEpoch = '2099-01-01 00:00:00.000';
    const revokeEval = books.evaluateRemoteBookEnvelope(
      {
        book_uuid: b.book_uuid,
        scope: 'private',
        owner_username: 'admin',
        sharing_updated_at: newerEpoch,
        key_envelopes: {},
      },
      'wife',
    );
    expect(revokeEval.changed).toBe(true);
    expect(revokeEval.skipDecrypt).toBe(true);
    expect(revokeEval.revokedBookUuid).toBe(b.book_uuid);
    expect(books.listVisibleBooks(wife.id)).toHaveLength(0);

    // 3. Stale older shared shard replay MUST stay rejected
    const staleEval = books.evaluateRemoteBookEnvelope(
      {
        book_uuid: b.book_uuid,
        scope: 'shared',
        owner_username: 'admin',
        sharing_updated_at: shared.sharing_updated_at,
        key_envelopes: shared.key_envelopes,
      },
      'wife',
    );
    expect(staleEval.skipDecrypt).toBe(true);
  });

  it('migrates records across books with double-ended RBAC and anti-resurrection tombstones', async () => {
    const accountStore = new MemoryAccountStore();
    const bookStore = new MemoryBookStore();
    const accounts = new AccountManager({ store: accountStore, bookStore });
    const books = new BookAccessManager(accountStore, bookStore);
    const migrator = new RecordMigrationCoordinator(accountStore, bookStore);

    const admin = await accounts.ensureDefaultAdmin({ password: 'AdminPass#1' });
    await accounts.login('admin', 'AdminPass#1');
    const wife = await accounts.adminCreateAccount({ username: 'wife', password: 'WifePass#1' });

    const srcBook = await books.createBook(admin.id, { name: '源账本' });
    const dstBook = await books.createBook(admin.id, { name: '目标账本' });
    // Share srcBook as viewer-only to wife, dstBook as editor
    await books.updateBookSharing(admin.id, srcBook.id, 'shared', [{ account_id: wife.id, role: 'viewer' }]);
    await books.updateBookSharing(admin.id, dstBook.id, 'shared', [{ account_id: wife.id, role: 'editor' }]);

    // Wife cannot migrate OUT of viewer-only source book
    await expect(
      migrator.migrateRecords({
        actor_account_id: wife.id,
        target_book_id: dstBook.id,
        items: [{ record_id: 'r1', record_key: 'uuid-r1', source_book_id: srcBook.id }],
        onMoveRecords: () => undefined,
      }),
    ).rejects.toThrow(AccountError);

    // Seed a stale tombstone in dstBook for uuid-r1 to verify migration clears it cleanly
    bookStore.upsertRecordTombstone({ book_id: dstBook.id, record_key: 'uuid-r1', deleted_at: '2026-01-01 00:00:00.000' });

    const movedIds: string[] = [];
    const res = await migrator.migrateRecords({
      actor_account_id: admin.id,
      target_book_id: dstBook.id,
      items: [
        { record_id: 'r1', record_key: 'uuid-r1', source_book_id: srcBook.id },
        { record_id: 'r2', record_key: 'uuid-r2', source_book_id: dstBook.id }, // already in target
      ],
      onMoveRecords: ({ movedItems }) => {
        for (const it of movedItems) movedIds.push(it.record_id);
      },
    });

    expect(res.moved_count).toBe(1);
    expect(res.skipped_same_book).toBe(1);
    expect(movedIds).toEqual(['r1']);
    // Source book MUST hold anti-resurrection tombstone; target book tombstone MUST be cleared
    expect(bookStore.listRecordTombstones(srcBook.id).some((t) => t.record_key === 'uuid-r1')).toBe(true);
    expect(bookStore.listRecordTombstones(dstBook.id).some((t) => t.record_key === 'uuid-r1')).toBe(false);
  });

  it('reconciles duplicate book identities, parses v1 & legacy share packages, and exposes zero-coupling SyncAccountBridge', async () => {
    const accountStore = new MemoryAccountStore();
    const bookStore = new MemoryBookStore();
    const accounts = new AccountManager({ store: accountStore, bookStore });
    const books = new BookAccessManager(accountStore, bookStore);

    const admin = await accounts.ensureDefaultAdmin({ password: 'AdminPass#1' });
    await accounts.login('admin', 'AdminPass#1');
    const b1 = await books.createBook(admin.id, { name: '日常账本', book_uuid: 'bbbb-uuid' });

    // Reconcile offline-created same-name book with smaller UUID -> converges on 'aaaa-uuid' and aliases 'bbbb-uuid'
    const reconciled = books.reconcileIncomingBook('aaaa-uuid', '日常账本', 'admin');
    expect(reconciled?.id).toBe(b1.id);
    expect(reconciled?.book_uuid).toBe('aaaa-uuid');
    expect(books.resolveBookUuid('bbbb-uuid')).toBe('aaaa-uuid');

    // Share package v1 + legacy SimpleLedger `.jzshare.json` compatibility
    const pkg = createSharePackage({ appId: 'SimpleLedger', book: reconciled!, ownerUsername: 'admin', items: [{ amount: 100 }] });
    expect(parseSharePackage(JSON.stringify(pkg)).items).toHaveLength(1);
    const legacyParsed = parseSharePackage(
      JSON.stringify({ format: 'jianzhang_shared_ledger_v1', ledger_name: '家庭账本', transactions: [{ amount_cents: 500 }] }),
    );
    expect(legacyParsed.app_id).toBe('SimpleLedger');
    expect(legacyParsed.items).toHaveLength(1);

    // SyncAccountBridge contract check
    const bridge = createSyncAccountBridge(accounts, books);
    expect(bridge.getCurrentUsername()).toBe('admin');
    expect(bridge.getUnlockedKeys()?.umkB64).toBeTruthy();
    const scopes = await bridge.listSyncScopes();
    expect(scopes).toHaveLength(1);
    expect(scopes[0].scopeId).toBe('aaaa-uuid');
  });

  it('SqlAccountStore & SqlBookStore execute schema and full CRUD through minimal ISqlExecutor', () => {
    const ran: string[] = [];
    const mockSql: ISqlExecutor = {
      run(sql) {
        ran.push(sql);
      },
      queryAll() {
        return [];
      },
      queryOne() {
        return null;
      },
    };
    initSimpleAccountSchema(mockSql);
    expect(ran.length).toBe(6);
    const accStore = new SqlAccountStore(mockSql);
    const bkStore = new SqlBookStore(mockSql);
    expect(accStore.listAccounts()).toEqual([]);
    expect(bkStore.listBooks()).toEqual([]);

    // Verify clearAll() issues clean DELETE statements without throwing
    const beforeClear = ran.length;
    accStore.clearAll();
    bkStore.clearAll();
    expect(ran.slice(beforeClear).some((s) => s.includes('DELETE FROM sak_accounts'))).toBe(true);
    expect(ran.slice(beforeClear).some((s) => s.includes('DELETE FROM sak_books'))).toBe(true);
  });

  it('executes idempotent book deduplication merging grants, tombstones, UUID aliases, and preserving distinct owners', async () => {
    const accountStore = new MemoryAccountStore();
    const bookStore = new MemoryBookStore();
    const accounts = new AccountManager({ store: accountStore, bookStore });
    const books = new BookAccessManager(accountStore, bookStore);

    const admin = await accounts.ensureDefaultAdmin({ password: 'AdminPass#1' });
    await accounts.login('admin', 'AdminPass#1');
    const wife = await accounts.adminCreateAccount({ username: 'wife', password: 'WifePass#1', display_name: 'Wife' });

    // Seed two duplicate active books owned by admin with the same name (simulating offline dual-device creation)
    const keepBook = await books.createBook(admin.id, { name: '家庭账本', book_uuid: 'aaaa-family' });
    bookStore.insertBook({
      id: 'dup-book-id',
      book_uuid: 'zzzz-family',
      name: '家庭账本',
      owner_account_id: admin.id,
      visibility: 'shared',
      is_default: false,
      is_archived: false,
      book_key_b64: 'dup-key',
      sharing_updated_at: '2026-12-26 10:00:00.000',
      updated_at: '2026-12-26 10:00:00.000',
      created_at: '2026-12-26 10:00:00.000',
    });
    bookStore.replaceBookGrants('dup-book-id', [
      { book_id: 'dup-book-id', account_id: admin.id, role: 'owner' },
      { book_id: 'dup-book-id', account_id: wife.id, role: 'editor' },
    ]);
    bookStore.upsertRecordTombstone({
      book_id: 'dup-book-id',
      record_key: 'rec-deleted-in-dup',
      deleted_at: '2026-12-26 11:00:00.000',
    });

    // Wife also has her own private book named '家庭账本' — MUST NOT be merged with admin's book!
    const wifeOwnBook = await books.createBook(wife.id, { name: '家庭账本', book_uuid: 'wwww-wife-family' });

    const movedPairs: Array<[string, string]> = [];
    const res1 = await books.executeBookDeduplication((c) => {
      movedPairs.push([c.duplicate_book_id, c.keep_book_id]);
    });

    expect(res1.merged_count).toBe(1);
    expect(movedPairs).toEqual([['dup-book-id', keepBook.id]]);
    expect(bookStore.findBookById('dup-book-id')?.is_archived).toBe(true);
    expect(bookStore.findBookById('dup-book-id')?.pending_push).toBe(true);
    expect(books.resolveBookUuid('zzzz-family')).toBe('aaaa-family');
    // Collaborator grant + tombstone preserved onto canonical book
    expect(books.getBookRole(wife.id, keepBook.id)).toBe('editor');
    expect(bookStore.listRecordTombstones(keepBook.id).some((t) => t.record_key === 'rec-deleted-in-dup')).toBe(true);
    // Wife's own distinct-owner book remains untouched
    expect(bookStore.findBookById(wifeOwnBook.id)?.is_archived).toBe(false);

    // Re-running deduplication MUST be a guaranteed 0-op
    const res2 = await books.executeBookDeduplication(() => {
      throw new Error('should not be called on second run');
    });
    expect(res2.merged_count).toBe(0);
    expect(res2.merged).toEqual([]);
  });
});
