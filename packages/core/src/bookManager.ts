/**
 * simple-account-kit — Book/Space Access Control, Sharing & Key Rotation,
 * Visibility Conversion, Ownership Transfer, Anti-Tamper Remote Envelope ACL,
 * Cross-Book Anti-Resurrection Record Migration, Identity Reconciliation & Share Packages.
 */
import {
  generateSharedBookKeyB64,
  generateUuid,
  nextMonotonicTimestamp,
  wrapSharedBookKeyForMembers,
} from './crypto';
import {
  assertAuthenticated,
  assertCanEditBook,
  assertCanManageBookSharing,
  assertCanTransferBookOwnership,
  canDeleteBook,
  canEditBook,
  canManageBookSharing,
  canMigrateRecords,
  canTransferBookOwnership,
  getEffectiveBookRole,
  isSystemAdmin,
} from './rbac';
import {
  AccountError,
  type AccountRecord,
  type BookDedupExecutionItem,
  type BookDedupExecutionResult,
  type BookIdentityMergeCandidate,
  type BookMemberGrant,
  type BookMemberGrantView,
  type BookRecord,
  type BookRole,
  type BookSharingGrantInput,
  type BookSharingResult,
  type BookTransferOptions,
  type BookTransferResult,
  type BookVisibility,
  type BookWithAccess,
  type EnvelopeAclEvaluation,
  type IAccountStore,
  type IBookStore,
  type RecordMigrationPlan,
  type RecordMigrationResult,
  type RemoteBookEnvelopeHeader,
  type SharePackageEnvelope,
} from './types';

export interface CreateBookInput {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  visibility?: BookVisibility;
  is_default?: boolean;
  book_uuid?: string;
  book_key_b64?: string;
  meta?: Record<string, unknown>;
}

export interface UpdateBookInput {
  name?: string;
  description?: string;
  icon?: string;
  color?: string;
  meta?: Record<string, unknown>;
}

export class BookAccessManager {
  constructor(
    private readonly accountStore: IAccountStore,
    private readonly bookStore: IBookStore,
  ) {}

  // ============================================================
  // Book CRUD & Visibility Queries
  // ============================================================

  listVisibleBooks(actorAccountId: string, options: { allowAdminOverrideTransfer?: boolean } = {}): BookWithAccess[] {
    const actor = this.accountStore.findAccountById(actorAccountId);
    if (!actor) return [];
    const accounts = new Map(this.accountStore.listAccounts().map((a) => [a.id, a]));
    const out: BookWithAccess[] = [];
    for (const book of this.bookStore.listBooks({ includeArchived: false })) {
      const grants = this.bookStore.listBookGrants(book.id);
      const role = getEffectiveBookRole(actor.id, book, grants);
      if (!role) continue;
      out.push(this.hydrateBook(book, actor, role, grants, accounts, options.allowAdminOverrideTransfer ?? true));
    }
    return out.sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.created_at.localeCompare(b.created_at));
  }

  /**
   * Books to export/sync for the current account: visible active books PLUS any book marked `pending_push`
   * (e.g. a newly archived book or a book whose ownership was just transferred away with `keepOldOwnerRole: 'none'`).
   */
  listSyncableBooks(actorAccountId: string): BookRecord[] {
    const out = new Map<string, BookRecord>();
    for (const b of this.bookStore.listBooks({ includeArchived: true })) {
      if (b.pending_push) {
        out.set(b.id, b);
        continue;
      }
      if (b.is_archived) continue;
      const grants = this.bookStore.listBookGrants(b.id);
      if (getEffectiveBookRole(actorAccountId, b, grants) !== null) {
        out.set(b.id, b);
      }
    }
    return [...out.values()];
  }

  getBookWithAccess(actorAccountId: string, bookId: string): BookWithAccess | null {
    const actor = this.accountStore.findAccountById(actorAccountId);
    const book = this.bookStore.findBookById(bookId);
    if (!actor || !book || book.is_archived) return null;
    const grants = this.bookStore.listBookGrants(book.id);
    const role = getEffectiveBookRole(actor.id, book, grants);
    if (!role) return null;
    const accounts = new Map(this.accountStore.listAccounts().map((a) => [a.id, a]));
    return this.hydrateBook(book, actor, role, grants, accounts, true);
  }

  getBookRole(actorAccountId: string, bookId: string): BookRole | null {
    const book = this.bookStore.findBookById(bookId);
    if (!book) return null;
    return getEffectiveBookRole(actorAccountId, book, this.bookStore.listBookGrants(bookId));
  }

  async createBook(actorAccountId: string, input: CreateBookInput): Promise<BookWithAccess> {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const name = String(input.name || '').trim();
    if (!name) {
      throw new AccountError({ code: 'VALIDATION_ERROR', message: '账本名称不能为空' });
    }
    this.assertUniqueBookName(name, actor.id);

    const ts = nextMonotonicTimestamp();
    const book: BookRecord = {
      id: generateUuid(),
      book_uuid: input.book_uuid || generateUuid(),
      name,
      description: input.description?.trim() ?? '',
      icon: input.icon ?? 'Wallet',
      color: input.color ?? '#0D9488',
      owner_account_id: actor.id,
      visibility: input.visibility ?? 'private',
      is_default: Boolean(input.is_default),
      is_archived: false,
      book_key_b64: input.book_key_b64 || generateSharedBookKeyB64(),
      sharing_updated_at: ts,
      updated_at: ts,
      created_at: ts,
      pending_push: false,
      meta: input.meta,
    };
    this.bookStore.insertBook(book);
    this.bookStore.replaceBookGrants(book.id, [{ book_id: book.id, account_id: actor.id, role: 'owner', granted_at: ts }]);
    await this.bookStore.persist?.();
    return this.getBookWithAccess(actor.id, book.id)!;
  }

  async updateBook(actorAccountId: string, bookId: string, input: UpdateBookInput): Promise<BookWithAccess> {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const book = this.bookStore.findBookById(bookId);
    if (!book || book.is_archived) {
      throw new AccountError({ code: 'NOT_FOUND', message: '账本不存在或已归档' });
    }
    const grants = this.bookStore.listBookGrants(bookId);
    if (getEffectiveBookRole(actor.id, book, grants) !== 'owner') {
      throw new AccountError({ code: 'FORBIDDEN', message: '仅账本所有者可以修改账本基本信息' });
    }
    const nextName = input.name != null ? input.name.trim() : book.name;
    if (!nextName) {
      throw new AccountError({ code: 'VALIDATION_ERROR', message: '账本名称不能为空' });
    }
    if (nextName !== book.name) {
      this.assertUniqueBookName(nextName, book.owner_account_id, book.id);
    }
    const ts = nextMonotonicTimestamp(book.updated_at);
    this.bookStore.updateBook(book.id, {
      name: nextName,
      description: input.description != null ? input.description.trim() : book.description,
      icon: input.icon ?? book.icon,
      color: input.color ?? book.color,
      meta: input.meta !== undefined ? input.meta : book.meta,
      updated_at: ts,
    });
    await this.bookStore.persist?.();
    return this.getBookWithAccess(actor.id, book.id)!;
  }

  async archiveBook(
    actorAccountId: string,
    bookId: string,
    options: { requireAtLeastOneRemaining?: boolean } = {},
  ): Promise<{ book_uuid: string; archived_at: string }> {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const book = this.bookStore.findBookById(bookId);
    if (!book || book.is_archived) {
      throw new AccountError({ code: 'NOT_FOUND', message: '账本不存在或已归档' });
    }
    if (book.is_default) {
      throw new AccountError({ code: 'CANNOT_DELETE_DEFAULT', message: '默认账本不可删除' });
    }
    const grants = this.bookStore.listBookGrants(bookId);
    if (!canDeleteBook(actor.id, book, grants)) {
      throw new AccountError({ code: 'FORBIDDEN', message: '仅账本所有者可以归档删除该账本' });
    }
    if (options.requireAtLeastOneRemaining) {
      const visible = this.listVisibleBooks(actor.id);
      if (visible.length <= 1) {
        throw new AccountError({ code: 'LAST_BOOK_PROTECTED', message: '至少需要保留一个可用账本' });
      }
    }

    const prevTs = book.updated_at > book.sharing_updated_at ? book.updated_at : book.sharing_updated_at;
    const ts = nextMonotonicTimestamp(prevTs);
    this.bookStore.updateBook(book.id, { is_archived: true, updated_at: ts, pending_push: true });
    this.recordBookArchivedTs(book.book_uuid, ts);
    await this.bookStore.persist?.();
    return { book_uuid: book.book_uuid, archived_at: ts };
  }

  // ============================================================
  // Sharing, Permission Grants & Private <-> Shared Conversion
  // ============================================================

  async updateBookSharing(
    actorAccountId: string,
    bookId: string,
    visibility: BookVisibility,
    grantsInput: readonly BookSharingGrantInput[],
  ): Promise<BookSharingResult> {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const book = this.bookStore.findBookById(bookId);
    const existingGrants = book ? this.bookStore.listBookGrants(bookId) : [];
    assertCanManageBookSharing(actor.id, book, existingGrants);
    const targetBook = book!;

    // Forward secrecy: ALWAYS rotate shared book key (SMK) when visibility or grants change
    const rotatedKey = generateSharedBookKeyB64();
    const prevTs = targetBook.sharing_updated_at > targetBook.updated_at ? targetBook.sharing_updated_at : targetBook.updated_at;
    const ts = nextMonotonicTimestamp(prevTs);

    const nextGrants: BookMemberGrant[] = [
      { book_id: targetBook.id, account_id: targetBook.owner_account_id, role: 'owner', granted_at: ts },
    ];
    if (visibility === 'shared') {
      const seen = new Set<string>([targetBook.owner_account_id]);
      for (const g of grantsInput) {
        if (!g.account_id || seen.has(g.account_id)) continue;
        if (!this.accountStore.findAccountById(g.account_id)) continue;
        seen.add(g.account_id);
        nextGrants.push({
          book_id: targetBook.id,
          account_id: g.account_id,
          role: g.role === 'viewer' ? 'viewer' : 'editor',
          granted_at: ts,
        });
      }
    }

    this.bookStore.updateBook(targetBook.id, {
      visibility,
      book_key_b64: rotatedKey,
      sharing_updated_at: ts,
      updated_at: ts,
      pending_push: true,
    });
    this.bookStore.replaceBookGrants(targetBook.id, nextGrants);
    await this.bookStore.persist?.();

    const keyEnvelopes =
      visibility === 'shared'
        ? await wrapSharedBookKeyForMembers(rotatedKey, this.getMemberPublicKeysForBook(targetBook.id))
        : {};

    return {
      book: this.getBookWithAccess(actor.id, targetBook.id)!,
      rotated_key_b64: rotatedKey,
      key_envelopes: keyEnvelopes,
      sharing_updated_at: ts,
    };
  }

  /** Convenience helper for converting a book between private and shared modes cleanly. */
  async convertBookVisibility(
    actorAccountId: string,
    bookId: string,
    targetVisibility: BookVisibility,
    grantsWhenShared: readonly BookSharingGrantInput[] = [],
  ): Promise<BookSharingResult> {
    return this.updateBookSharing(
      actorAccountId,
      bookId,
      targetVisibility,
      targetVisibility === 'shared' ? grantsWhenShared : [],
    );
  }

  // ============================================================
  // Book Ownership Transfer (with forced shared envelope & pending_push)
  // ============================================================

  async transferBookOwnership(
    actorAccountId: string,
    bookId: string,
    newOwnerAccountId: string,
    options: BookTransferOptions = {},
  ): Promise<BookTransferResult> {
    const actor = assertAuthenticated(this.accountStore.findAccountById(actorAccountId));
    const book = this.bookStore.findBookById(bookId);
    const grants = book ? this.bookStore.listBookGrants(bookId) : [];
    const allowAdminOverride = options.allowAdminOverride ?? true;
    assertCanTransferBookOwnership(actor, book, grants, { allowAdminOverride });

    const targetBook = book!;
    if (targetBook.owner_account_id === newOwnerAccountId) {
      throw new AccountError({ code: 'CONFLICT', message: '该账本已经归属于目标账号' });
    }
    const newOwner = this.accountStore.findAccountById(newOwnerAccountId);
    if (!newOwner) {
      throw new AccountError({ code: 'NOT_FOUND', message: '目标账号不存在' });
    }

    const keepOldOwnerRole = options.keepOldOwnerRole ?? 'editor';
    const oldOwnerId = targetBook.owner_account_id;
    const prevTs = targetBook.sharing_updated_at > targetBook.updated_at ? targetBook.sharing_updated_at : targetBook.updated_at;
    const ts = nextMonotonicTimestamp(prevTs);
    const rotatedKey = generateSharedBookKeyB64();

    // Critical cryptographic invariant:
    // A transferred book MUST stay in `shared` scope (encrypted with SMK wrapped to newOwner's RSA public key),
    // because the old owner's private UMK can NEVER be decrypted by the new owner!
    const nextGrants: BookMemberGrant[] = grants
      .filter((g) => g.account_id !== oldOwnerId && g.account_id !== newOwnerAccountId)
      .map((g) => ({ ...g }));
    nextGrants.push({ book_id: targetBook.id, account_id: newOwnerAccountId, role: 'owner', granted_at: ts });
    if (keepOldOwnerRole !== 'none') {
      nextGrants.push({ book_id: targetBook.id, account_id: oldOwnerId, role: keepOldOwnerRole, granted_at: ts });
    }

    // Mark `pending_push = true` so even if the old owner downgraded to `viewer` or `none`,
    // the transfer shard STILL uploads once to cloud so the new owner receives ownership cleanly!
    this.bookStore.updateBook(targetBook.id, {
      owner_account_id: newOwnerAccountId,
      visibility: 'shared',
      book_key_b64: rotatedKey,
      sharing_updated_at: ts,
      updated_at: ts,
      pending_push: true,
    });
    this.bookStore.replaceBookGrants(targetBook.id, nextGrants);
    await this.bookStore.persist?.();

    const keyEnvelopes = await wrapSharedBookKeyForMembers(rotatedKey, this.getMemberPublicKeysForBook(targetBook.id));
    return {
      book: this.bookStore.findBookById(targetBook.id)!,
      previous_owner_id: oldOwnerId,
      new_owner_id: newOwnerAccountId,
      keep_old_owner_role: keepOldOwnerRole,
      rotated_key_b64: rotatedKey,
      key_envelopes: keyEnvelopes,
      sharing_updated_at: ts,
      pending_push: true,
    };
  }

  clearBookPendingPush(bookIdOrUuid: string): void {
    const byId = this.bookStore.findBookById(bookIdOrUuid);
    const book = byId ?? this.bookStore.findBookByUuid(bookIdOrUuid, true);
    if (book && book.pending_push) {
      this.bookStore.updateBook(book.id, { pending_push: false });
    }
  }

  getMemberPublicKeysForBook(bookId: string): Record<string, string> {
    const book = this.bookStore.findBookById(bookId);
    if (!book) return {};
    const ids = new Set<string>([book.owner_account_id]);
    for (const g of this.bookStore.listBookGrants(bookId)) {
      ids.add(g.account_id);
    }
    const map: Record<string, string> = {};
    for (const id of ids) {
      const a = this.accountStore.findAccountById(id);
      if (a && a.username && a.public_key) {
        map[a.username.trim().toLowerCase()] = a.public_key;
      }
    }
    return map;
  }

  async buildKeyEnvelopesForBook(bookId: string): Promise<Record<string, string>> {
    const book = this.bookStore.findBookById(bookId);
    if (!book || !book.book_key_b64 || book.visibility !== 'shared') return {};
    return wrapSharedBookKeyForMembers(book.book_key_b64, this.getMemberPublicKeysForBook(bookId));
  }

  // ============================================================
  // Anti-Tamper Remote Envelope ACL Engine (battle-tested from SimpleLedger)
  // ============================================================

  recordBookArchivedTs(bookUuid: string, ts: string): void {
    const uuid = this.resolveBookUuid(bookUuid);
    if (!uuid || !ts) return;
    const map = this.bookStore.getArchivedTimestamps();
    if (ts > (map[uuid] || '')) {
      map[uuid] = ts;
      this.bookStore.setArchivedTimestamps(map);
    }
  }

  /**
   * Evaluate non-sensitive outer shard envelope headers BEFORE/INSTEAD OF decryption:
   * - Propagates share revocation / private-switch immediately even when the revoked member cannot decrypt the rotated key.
   * - Defers `is_archived: true` until AFTER authenticated AES-GCM decryption when the member CAN decrypt (prevents header tampering!).
   * - Rejects stale shards older than a known revocation or authenticated archive timestamp; grants win same-epoch ties.
   */
  evaluateRemoteBookEnvelope(header: RemoteBookEnvelopeHeader, currentUsername: string): EnvelopeAclEvaluation {
    const uuid = this.resolveBookUuid(header.book_uuid);
    if (!uuid) return { changed: false, skipDecrypt: false };

    const uname = currentUsername.trim().toLowerCase();
    const ownerU = String(header.owner_username || '').trim().toLowerCase();
    const aclTs = String(header.sharing_updated_at || '');
    const bookTs = String(header.book_updated_at || header.updated_at || '');
    let changed = false;

    const delMap = this.bookStore.getArchivedTimestamps();
    const loc = this.bookStore.findBookByUuid(uuid, true);
    const hasEnvelope = header.scope === 'shared' && Boolean(header.key_envelopes && header.key_envelopes[uname]);
    const canAttemptDecrypt = (header.scope === 'private' && ownerU === uname) || hasEnvelope;

    // 1. Archive guard (anti-forgery: if current user CAN decrypt, defer until authenticated payload decrypt)
    if (header.is_archived) {
      if (!canAttemptDecrypt) {
        if (!loc) return { changed, skipDecrypt: true };
      } else if (!loc) {
        return { changed, skipDecrypt: false };
      }
    } else if (delMap[uuid] && (!bookTs || bookTs <= delMap[uuid])) {
      if (!loc || loc.is_archived) {
        return { changed, skipDecrypt: true };
      }
    }

    // 2. Non-owner share revocation / private-switch enforcement
    if (ownerU && ownerU !== uname) {
      const aclMap = this.bookStore.getAclState(uname);
      const prev = aclMap[uuid];

      if (!hasEnvelope) {
        const locShareTs = loc?.sharing_updated_at || '';
        const cmpBase = prev?.ts && prev.ts > locShareTs ? prev.ts : locShareTs;
        if (aclTs && aclTs > cmpBase) {
          aclMap[uuid] = { ts: aclTs, revoked: true };
          this.bookStore.setAclState(uname, aclMap);

          if (loc) {
            const curAcc = this.accountStore.findAccountByUsername(uname);
            const ownerAcc = this.accountStore.findAccountByUsername(ownerU);
            const hadRole = curAcc ? getEffectiveBookRole(curAcc.id, loc, this.bookStore.listBookGrants(loc.id)) !== null : false;

            if (ownerAcc && loc.owner_account_id !== ownerAcc.id) {
              this.bookStore.updateBook(loc.id, { owner_account_id: ownerAcc.id });
              this.bookStore.upsertBookGrant({ book_id: loc.id, account_id: ownerAcc.id, role: 'owner', granted_at: aclTs });
            }
            if (curAcc && (loc.owner_account_id !== curAcc.id || ownerAcc)) {
              this.bookStore.removeBookGrant(loc.id, curAcc.id);
            } else {
              // Remote owner account not synced locally yet: archive locally so revoked member cannot view it
              this.bookStore.updateBook(loc.id, { is_archived: true });
            }
            if (header.scope === 'private') {
              this.bookStore.updateBook(loc.id, { visibility: 'private' });
            }
            if (hadRole) changed = true;
          }
        }
        return {
          changed,
          skipDecrypt: true,
          revokedBookUuid: aclMap[uuid]?.revoked ? uuid : undefined,
        };
      }

      // User HAS an envelope: reject only if strictly older than recorded revocation (grant wins ties)
      if (prev?.revoked && (!aclTs || aclTs < prev.ts)) {
        return { changed, skipDecrypt: true, revokedBookUuid: uuid };
      }
      if (aclTs && (!prev || aclTs >= prev.ts) && (!prev || prev.revoked || aclTs > prev.ts)) {
        aclMap[uuid] = { ts: aclTs, revoked: false };
        this.bookStore.setAclState(uname, aclMap);
      }
    }

    return {
      changed,
      skipDecrypt: false,
      unwrappedForUsername: hasEnvelope ? uname : undefined,
    };
  }

  /** Adopt a newer rotated shared book key unwrapped from a remote shard envelope. */
  adoptSharedKeyIfNewer(bookIdOrUuid: string, sharedKeyB64: string, remoteSharingTs: string): boolean {
    if (!sharedKeyB64) return false;
    const book = this.bookStore.findBookById(bookIdOrUuid) ?? this.bookStore.findBookByUuid(bookIdOrUuid, true);
    if (!book) return false;
    if (remoteSharingTs && book.sharing_updated_at && remoteSharingTs < book.sharing_updated_at) {
      return false;
    }
    if (book.book_key_b64 === sharedKeyB64 && (!remoteSharingTs || remoteSharingTs <= book.sharing_updated_at)) {
      return false;
    }
    this.bookStore.updateBook(book.id, {
      book_key_b64: sharedKeyB64,
      sharing_updated_at: remoteSharingTs && remoteSharingTs > book.sharing_updated_at ? remoteSharingTs : book.sharing_updated_at,
    });
    return true;
  }

  /** Authoritatively apply owner's synced membership list for a shared book. */
  syncSharedBookMembership(
    bookId: string,
    ownerUsername: string | undefined,
    sharedMembers: Array<{ username?: string; display_name?: string; role?: string }>,
  ): void {
    const book = this.bookStore.findBookById(bookId);
    if (!book) return;
    const owner = ownerUsername ? this.accountStore.findAccountByUsername(ownerUsername) : null;
    const effectiveOwnerId = owner?.id ?? book.owner_account_id;
    const ts = nextMonotonicTimestamp(book.sharing_updated_at);
    const grants: BookMemberGrant[] = [
      { book_id: book.id, account_id: effectiveOwnerId, role: 'owner', granted_at: ts },
    ];
    const seen = new Set<string>([effectiveOwnerId]);

    for (const sm of sharedMembers || []) {
      const acc = sm.username
        ? this.accountStore.findAccountByUsername(sm.username)
        : sm.display_name
          ? this.accountStore.listAccounts().find((a) => a.display_name === sm.display_name) ?? null
          : null;
      if (!acc || seen.has(acc.id)) continue;
      seen.add(acc.id);
      const role: BookRole = sm.role === 'viewer' ? 'viewer' : 'editor';
      grants.push({ book_id: book.id, account_id: acc.id, role, granted_at: ts });
    }

    if (owner) {
      this.bookStore.updateBook(book.id, { owner_account_id: owner.id, visibility: 'shared' });
    }
    this.bookStore.replaceBookGrants(book.id, grants);
  }

  // ============================================================
  // Book Identity Reconciliation & Dedup
  // ============================================================

  resolveBookUuid(uuid: string): string {
    const clean = String(uuid || '').trim();
    if (!clean) return '';
    const aliases = this.bookStore.getUuidAliases();
    let cur = clean;
    const seen = new Set<string>();
    while (aliases[cur] && !seen.has(cur)) {
      seen.add(cur);
      cur = aliases[cur];
    }
    return cur;
  }

  registerBookUuidAlias(fromUuid: string, toCanonicalUuid: string): void {
    const src = String(fromUuid || '').trim();
    const dst = this.resolveBookUuid(toCanonicalUuid);
    if (!src || !dst || src === dst) return;
    const aliases = this.bookStore.getUuidAliases();
    aliases[src] = dst;
    this.bookStore.setUuidAliases(aliases);
  }

  /** Match an incoming synced book by UUID first, then reconcile same-name + same-owner books created offline on two devices. */
  reconcileIncomingBook(incomingUuid: string, name: string, ownerUsername: string): BookRecord | null {
    const resolved = this.resolveBookUuid(incomingUuid);
    const byUuid = this.bookStore.findBookByUuid(resolved, true);
    if (byUuid) return byUuid;

    const owner = this.accountStore.findAccountByUsername(ownerUsername);
    if (!owner) return null;
    const cleanName = name.trim();
    const match = this.bookStore
      .listBooks({ includeArchived: false })
      .find((b) => b.owner_account_id === owner.id && b.name.trim() === cleanName);
    if (!match) return null;

    // Converge on lexicographically smaller UUID so both devices agree deterministically
    if (resolved < match.book_uuid) {
      this.registerBookUuidAlias(match.book_uuid, resolved);
      this.bookStore.updateBook(match.id, { book_uuid: resolved });
    } else {
      this.registerBookUuidAlias(resolved, match.book_uuid);
    }
    return this.bookStore.findBookById(match.id);
  }

  planBookDeduplication(): BookIdentityMergeCandidate[] {
    const active = this.bookStore.listBooks({ includeArchived: false });
    const byOwnerAndName = new Map<string, BookRecord[]>();
    for (const b of active) {
      const k = `${b.owner_account_id}::${b.name.trim().toLowerCase()}`;
      const list = byOwnerAndName.get(k) ?? [];
      list.push(b);
      byOwnerAndName.set(k, list);
    }
    const candidates: BookIdentityMergeCandidate[] = [];
    for (const group of byOwnerAndName.values()) {
      if (group.length < 2) continue;
      group.sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.book_uuid.localeCompare(b.book_uuid));
      const keep = group[0];
      for (let i = 1; i < group.length; i++) {
        candidates.push({
          keep_book_id: keep.id,
          duplicate_book_id: group[i].id,
          keep_uuid: keep.book_uuid,
          duplicate_uuid: group[i].book_uuid,
          reason: 'same_name_and_owner',
        });
      }
    }
    return candidates;
  }

  /**
   * Execute all deduplication candidates deterministically & idempotently:
   * - Calls host `onMergeDuplicate` so domain records (transactions / visits / exams) move into `keep_book_id`.
   * - Merges member grants & anti-resurrection record tombstones into `keep_book_id`.
   * - Archives `duplicate_book_id` with monotonic timestamp + `pending_push: true` and registers `duplicate_uuid -> keep_uuid` alias.
   * Re-running after completion is guaranteed to be a 0-op (`merged_count: 0`).
   */
  async executeBookDeduplication(
    onMergeDuplicate?: (candidate: BookIdentityMergeCandidate) => void | Promise<void>,
  ): Promise<BookDedupExecutionResult> {
    const candidates = this.planBookDeduplication();
    if (candidates.length === 0) {
      return { merged_count: 0, merged: [] };
    }

    const merged: BookDedupExecutionItem[] = [];
    for (const candidate of candidates) {
      const keep = this.bookStore.findBookById(candidate.keep_book_id);
      const dup = this.bookStore.findBookById(candidate.duplicate_book_id);
      if (!keep || keep.is_archived || !dup || dup.is_archived) continue;

      await onMergeDuplicate?.(candidate);

      // Merge member grants (never downgrade owner or existing editor -> viewer)
      const keepGrants = this.bookStore.listBookGrants(keep.id);
      const keepByAcc = new Map(keepGrants.map((g) => [g.account_id, g]));
      let grantsChanged = false;
      for (const g of this.bookStore.listBookGrants(dup.id)) {
        if (g.account_id === keep.owner_account_id) continue;
        const existing = keepByAcc.get(g.account_id);
        const normalizedRole: BookRole = g.role === 'viewer' ? 'viewer' : 'editor';
        if (!existing) {
          keepByAcc.set(g.account_id, {
            book_id: keep.id,
            account_id: g.account_id,
            role: normalizedRole,
            granted_at: g.granted_at,
          });
          grantsChanged = true;
        } else if (existing.role === 'viewer' && normalizedRole === 'editor') {
          keepByAcc.set(g.account_id, { ...existing, role: 'editor' });
          grantsChanged = true;
        }
      }
      if (grantsChanged) {
        this.bookStore.replaceBookGrants(keep.id, [...keepByAcc.values()]);
      }

      // Preserve anti-resurrection record tombstones from duplicate into canonical book
      for (const tomb of this.bookStore.listRecordTombstones(dup.id)) {
        this.bookStore.upsertRecordTombstone({
          book_id: keep.id,
          record_key: tomb.record_key,
          deleted_at: tomb.deleted_at,
        });
      }

      const dupBase = dup.updated_at > dup.sharing_updated_at ? dup.updated_at : dup.sharing_updated_at;
      const archivedAt = nextMonotonicTimestamp(dupBase);
      this.bookStore.updateBook(dup.id, {
        is_archived: true,
        updated_at: archivedAt,
        pending_push: true,
      });
      this.recordBookArchivedTs(dup.book_uuid, archivedAt);
      this.registerBookUuidAlias(dup.book_uuid, keep.book_uuid);

      const keepNextTs = nextMonotonicTimestamp(keep.updated_at > archivedAt ? keep.updated_at : archivedAt);
      this.bookStore.updateBook(keep.id, {
        visibility: keep.visibility === 'shared' || dup.visibility === 'shared' ? 'shared' : 'private',
        updated_at: keepNextTs,
        pending_push: true,
      });

      merged.push({
        ...candidate,
        archived_at: archivedAt,
      });
    }

    if (merged.length > 0) {
      await this.bookStore.persist?.();
    }
    return { merged_count: merged.length, merged };
  }

  // ============================================================
  // Private Helpers
  // ============================================================

  private assertUniqueBookName(name: string, ownerAccountId: string, excludeBookId?: string): void {
    const clean = name.trim().toLowerCase();
    const dup = this.bookStore
      .listBooks({ includeArchived: false })
      .find((b) => b.owner_account_id === ownerAccountId && b.id !== excludeBookId && b.name.trim().toLowerCase() === clean);
    if (dup) {
      throw new AccountError({ code: 'CONFLICT', message: `已存在同名账本「${name.trim()}」` });
    }
  }

  private hydrateBook(
    book: BookRecord,
    actor: AccountRecord,
    role: BookRole,
    grants: readonly BookMemberGrant[],
    accounts: Map<string, AccountRecord>,
    allowAdminOverrideTransfer: boolean,
  ): BookWithAccess {
    const owner = accounts.get(book.owner_account_id);
    const sharedMembers: BookMemberGrantView[] = [];
    for (const g of grants) {
      const acc = accounts.get(g.account_id);
      if (!acc) continue;
      sharedMembers.push({
        account_id: acc.id,
        username: acc.username,
        display_name: acc.display_name,
        avatar_color: acc.avatar_color,
        role: g.account_id === book.owner_account_id ? 'owner' : g.role,
      });
    }
    return {
      ...book,
      owner_username: owner?.username ?? '',
      owner_display_name: owner?.display_name ?? '',
      current_role: role,
      can_edit: canEditBook(actor.id, book, grants),
      can_manage_sharing: canManageBookSharing(actor.id, book, grants),
      can_transfer: canTransferBookOwnership(actor, book, grants, { allowAdminOverride: allowAdminOverrideTransfer }),
      can_delete: canDeleteBook(actor.id, book, grants),
      shared_members: sharedMembers,
    };
  }
}

// ============================================================
// Cross-Book Anti-Resurrection Record Migration Coordinator
// ============================================================

export class RecordMigrationCoordinator {
  constructor(
    private readonly accountStore: IAccountStore,
    private readonly bookStore: IBookStore,
  ) {}

  /**
   * Move one or more domain records from their source book(s) to `target_book_id` with full RBAC checks
   * and anti-resurrection tombstone hygiene so multi-device sync never duplicates migrated records back
   * into the old book!
   */
  async migrateRecords(plan: RecordMigrationPlan): Promise<RecordMigrationResult> {
    const actor = assertAuthenticated(this.accountStore.findAccountById(plan.actor_account_id));
    const targetBook = this.bookStore.findBookById(plan.target_book_id);
    if (!targetBook || targetBook.is_archived) {
      throw new AccountError({ code: 'NOT_FOUND', message: '目标账本不存在或已归档' });
    }
    const targetGrants = this.bookStore.listBookGrants(targetBook.id);
    if (!(plan.allow_admin_override && isSystemAdmin(actor))) {
      assertCanEditBook(actor.id, targetBook, targetGrants);
    }

    const toMove = [];
    let skippedSame = 0;
    const sourceBooks = new Map<string, BookRecord>();

    for (const item of plan.items || []) {
      if (item.source_book_id === targetBook.id) {
        skippedSame++;
        continue;
      }
      let src = sourceBooks.get(item.source_book_id);
      if (!src) {
        const found = this.bookStore.findBookById(item.source_book_id);
        if (!found || found.is_archived) {
          throw new AccountError({ code: 'NOT_FOUND', message: `源账本不存在：${item.source_book_id}` });
        }
        const srcGrants = this.bookStore.listBookGrants(found.id);
        const allowed = canMigrateRecords({
          actor,
          sourceBook: found,
          sourceGrants: srcGrants,
          targetBook,
          targetGrants,
          allowAdminOverride: plan.allow_admin_override,
        });
        if (!allowed) {
          throw new AccountError({
            code: 'FORBIDDEN',
            message: `无权将记录从「${found.name}」迁移到「${targetBook.name}」`,
          });
        }
        sourceBooks.set(found.id, found);
        src = found;
      }
      toMove.push(item);
    }

    const ts = nextMonotonicTimestamp(targetBook.updated_at);
    if (toMove.length === 0) {
      return {
        moved_count: 0,
        skipped_same_book: skippedSame,
        affected_source_book_ids: [],
        target_book_id: targetBook.id,
        source_tombstones_written: 0,
        target_tombstones_cleared: 0,
        timestamp: ts,
      };
    }

    // 1. Execute host domain mutation first (DB update + attachment relocation)
    await plan.onMoveRecords({ movedItems: toMove, targetBook, timestamp: ts });

    // 2. Write anti-resurrection tombstones in source book(s) & clear stale tombstones in target book
    let writtenTombstones = 0;
    let clearedTombstones = 0;
    for (const item of toMove) {
      const key = String(item.record_key || '').trim();
      if (!key) continue;
      const itemTs = nextMonotonicTimestamp(item.previous_updated_at || ts);
      this.bookStore.upsertRecordTombstone({
        book_id: item.source_book_id,
        record_key: key,
        deleted_at: itemTs,
      });
      writtenTombstones++;
      this.bookStore.removeRecordTombstone(targetBook.id, key);
      clearedTombstones++;
    }

    // 3. Advance monotonic `updated_at` on all touched books so sync engines detect changes cleanly
    for (const src of sourceBooks.values()) {
      this.bookStore.updateBook(src.id, { updated_at: nextMonotonicTimestamp(src.updated_at) });
    }
    this.bookStore.updateBook(targetBook.id, { updated_at: nextMonotonicTimestamp(ts) });
    await this.bookStore.persist?.();

    return {
      moved_count: toMove.length,
      skipped_same_book: skippedSame,
      affected_source_book_ids: [...sourceBooks.keys()],
      target_book_id: targetBook.id,
      source_tombstones_written: writtenTombstones,
      target_tombstones_cleared: clearedTombstones,
      timestamp: ts,
    };
  }
}

// ============================================================
// Offline Collaborative Share Package (simple_share_pkg_v1 + legacy compat)
// ============================================================

export function createSharePackage<T = Record<string, unknown>>(params: {
  appId: string;
  book: Pick<BookRecord, 'book_uuid' | 'name'>;
  ownerUsername?: string;
  items: T[];
}): SharePackageEnvelope<T> {
  return {
    format: 'simple_share_pkg_v1',
    app_id: params.appId,
    exported_at: new Date().toISOString(),
    book_uuid: params.book.book_uuid,
    book_name: params.book.name,
    owner_username: params.ownerUsername,
    items: params.items,
  };
}

export function parseSharePackage<T = Record<string, unknown>>(rawJson: string): SharePackageEnvelope<T> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    throw new AccountError({ code: 'VALIDATION_ERROR', message: '协同分享包 JSON 格式无效' });
  }
  if (parsed && parsed.format === 'simple_share_pkg_v1' && Array.isArray(parsed.items)) {
    return parsed as unknown as SharePackageEnvelope<T>;
  }
  // Backward compatibility with legacy SimpleLedger `.jzshare.json` packages
  if (parsed && parsed.format === 'jianzhang_shared_ledger_v1' && Array.isArray(parsed.transactions)) {
    return {
      format: 'simple_share_pkg_v1',
      app_id: 'SimpleLedger',
      exported_at: String(parsed.exported_at || new Date().toISOString()),
      book_uuid: String(parsed.ledger_uuid || ''),
      book_name: String(parsed.ledger_name || ''),
      items: parsed.transactions as T[],
    };
  }
  throw new AccountError({ code: 'VALIDATION_ERROR', message: '不支持的共享协同包格式' });
}
