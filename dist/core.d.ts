/**
 * simple-account-kit — Frozen SSOT Cross-Platform Account, Keyring, RBAC,
 * Book Sharing, Ownership Transfer & Cross-Book Record Migration Contracts.
 * Zero Node.js or DOM dependencies.
 */
declare const SIMPLE_ACCOUNT_KIT_VERSION = "1.1.0";
type AccountErrorCode = 'UNAUTHENTICATED' | 'INVALID_CREDENTIALS' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'VALIDATION_ERROR' | 'KEYRING_LOCKED' | 'CRYPTO_ERROR' | 'CANNOT_DELETE_DEFAULT' | 'LAST_BOOK_PROTECTED';
declare class AccountError extends Error {
    readonly code: AccountErrorCode;
    readonly detail?: string;
    constructor(params: {
        code: AccountErrorCode;
        message: string;
        detail?: string;
    });
}
type SystemRole = 'admin' | 'member';
interface AesGcmEnvelope {
    v: 1;
    alg: 'AES-256-GCM';
    iv: string;
    ct: string;
}
interface AccountKeyBundle {
    kdf_salt: string;
    wrapped_umk: string;
    public_key: string;
    wrapped_private_key: string;
    kdf_iterations?: number;
}
interface UnlockedKeyring {
    accountId: string;
    username: string;
    umkB64: string;
    umkKey: CryptoKey;
    privateKey?: CryptoKey;
    privateKeyPkcs8B64?: string;
    publicKeyB64?: string;
}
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
interface AccountPublicProfile {
    id: string;
    member_uuid: string;
    username: string;
    display_name: string;
    avatar_color: string;
    system_role: SystemRole;
    is_default: boolean;
    public_key: string;
    auth_updated_at: string;
    created_at: string;
}
interface DeletedAccountTombstone {
    username: string;
    member_uuid?: string;
    deleted_at: string;
}
/** Wire-compatible with `simple-sync-kit`'s `AuthSnapshot`. */
interface AccountAuthSnapshot {
    schema: 'simple_sync_auth_v2';
    updated_at: string;
    members: Array<Record<string, unknown>>;
    deleted_members: Array<Record<string, unknown>>;
}
interface AccountAuthMergeResult {
    merged: number;
    added: number;
    updated: number;
    deleted: number;
    /** True if the currently logged-in account's `wrapped_umk` changed remotely (e.g. password reset on another device). */
    activeKeyBundleChanged: boolean;
    /** True if the currently logged-in account was deleted remotely via tombstone. */
    activeAccountDeleted: boolean;
}
type BookRole = 'owner' | 'editor' | 'viewer';
type BookVisibility = 'private' | 'shared';
interface BookMemberGrant {
    book_id: string;
    account_id: string;
    role: BookRole;
    granted_at?: string;
}
interface BookMemberGrantView {
    account_id: string;
    username: string;
    display_name: string;
    avatar_color: string;
    role: BookRole;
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
interface BookWithAccess extends BookRecord {
    owner_username: string;
    owner_display_name: string;
    current_role: BookRole;
    can_edit: boolean;
    can_manage_sharing: boolean;
    can_transfer: boolean;
    can_delete: boolean;
    shared_members: BookMemberGrantView[];
}
interface BookSharingGrantInput {
    account_id: string;
    role: 'editor' | 'viewer';
}
interface BookSharingResult {
    book: BookWithAccess;
    rotated_key_b64: string;
    key_envelopes: Record<string, string>;
    sharing_updated_at: string;
}
interface BookTransferOptions {
    /** Permission retained by the previous owner after transfer (default `'editor'`). */
    keepOldOwnerRole?: 'editor' | 'viewer' | 'none';
    /** Allow system `admin` to transfer books owned by other accounts (default `true`). */
    allowAdminOverride?: boolean;
}
interface BookTransferResult {
    book: BookRecord;
    previous_owner_id: string;
    new_owner_id: string;
    keep_old_owner_role: 'editor' | 'viewer' | 'none';
    rotated_key_b64: string;
    key_envelopes: Record<string, string>;
    sharing_updated_at: string;
    pending_push: boolean;
}
interface RemoteBookEnvelopeHeader {
    book_uuid: string;
    book_name?: string;
    scope: BookVisibility;
    owner_username: string;
    updated_at?: string;
    sharing_updated_at?: string;
    book_updated_at?: string;
    is_archived?: boolean;
    key_envelopes?: Record<string, string>;
}
interface BookAclEpochEntry {
    ts: string;
    revoked: boolean;
}
interface EnvelopeAclEvaluation {
    changed: boolean;
    skipDecrypt: boolean;
    revokedBookUuid?: string;
    unwrappedForUsername?: string;
}
interface RecordTombstone {
    book_id: string;
    record_key: string;
    deleted_at: string;
}
interface RecordMigrationItem {
    record_id: string;
    /** Stable cross-device UUID or dedup hash used for anti-resurrection tombstones. */
    record_key: string;
    source_book_id: string;
    previous_updated_at?: string;
}
interface RecordMigrationPlan {
    actor_account_id: string;
    target_book_id: string;
    items: RecordMigrationItem[];
    allow_admin_override?: boolean;
    /**
     * Host-provided atomic mutation hook (e.g. update `ledger_id`/`profile_id`,
     * relocate attachments in vault, clear source-only links).
     */
    onMoveRecords: (params: {
        movedItems: RecordMigrationItem[];
        targetBook: BookRecord;
        timestamp: string;
    }) => void | Promise<void>;
}
interface RecordMigrationResult {
    moved_count: number;
    skipped_same_book: number;
    affected_source_book_ids: string[];
    target_book_id: string;
    source_tombstones_written: number;
    target_tombstones_cleared: number;
    timestamp: string;
}
interface BookIdentityMergeCandidate {
    keep_book_id: string;
    duplicate_book_id: string;
    keep_uuid: string;
    duplicate_uuid: string;
    reason: 'same_name_and_owner' | 'same_shared_name';
}
interface BookDedupExecutionItem extends BookIdentityMergeCandidate {
    archived_at: string;
}
interface BookDedupExecutionResult {
    merged_count: number;
    merged: BookDedupExecutionItem[];
}
interface FactoryResetOptions {
    confirmPhrase: string;
    /** Optional hook invoked BEFORE local account/book stores are cleared (e.g. export pre-reset backup). */
    onBeforeReset?: () => void | Promise<void>;
    /** Optional hook invoked AFTER local account/book stores are cleared (e.g. wipe domain tables & sync targets). */
    onAfterReset?: () => void | Promise<void>;
}
interface FactoryResetResult {
    cleared_accounts: number;
    cleared_books: number;
    reset_at: string;
}
interface SharePackageEnvelope<T = Record<string, unknown>> {
    format: 'simple_share_pkg_v1';
    app_id: string;
    exported_at: string;
    book_uuid: string;
    book_name: string;
    owner_username?: string;
    items: T[];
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
interface SyncBridgeUnlockedKeys {
    umkB64: string;
    umkKey: CryptoKey;
    privateKey?: CryptoKey;
    publicKeyB64?: string;
}
interface SyncBridgeScopeDescriptor {
    scopeId: string;
    name?: string;
    visibility?: BookVisibility;
    ownerUsername?: string;
    sharingUpdatedAt?: string;
    updatedAt?: string;
    isArchived?: number;
    sharedKeyB64?: string;
    memberPublicKeys?: Record<string, string>;
    keyEnvelopes?: Record<string, string>;
    pendingPush?: boolean;
}

/**
 * simple-account-kit — Pure WebCrypto Identity, Password KDF, UMK & RSA-OAEP Keyring Layer.
 * Zero Node.js dependencies; works identically in Electron, iOS Safari PWA, Capacitor, and Node 20+.
 */

declare const DEFAULT_KDF_ITERATIONS = 100000;
declare function nextMonotonicTimestamp(previousTs?: string): string;
declare function bytesToBase64(bytes: Uint8Array): string;
declare function base64ToBytes(b64: string): Uint8Array;
declare function randomBytes(length: number): Uint8Array;
declare function randomBase64(length?: number): string;
declare function generateUuid(): string;
declare function sha256Hex(data: string | Uint8Array): Promise<string>;
declare function deriveKeyBytesFromPassword(password: string, saltB64: string, iterations?: number): Promise<Uint8Array>;
/** Format: `pbkdf2_sha256$<iterations>$<salt_b64>$<hash_b64>`. */
declare function hashPassword(password: string, existingSaltB64?: string, iterations?: number): Promise<string>;
/** Legacy SimpleLedger weak mobile hash (read-only verification so old accounts auto-upgrade on login). */
declare function legacyJianzhangMobileHash(password: string): string;
declare function isLegacyPasswordHash(storedHash: string): boolean;
declare function verifyPassword(password: string, storedHash: string): Promise<boolean>;
/**
 * Deterministic canonical hash of an AuthSnapshot (100% wire-aligned with `simple-sync-kit`).
 */
declare function canonicalAuthSnapshotHash(snapshot: {
    members?: Array<Record<string, unknown>>;
    deleted_members?: Array<Record<string, unknown>>;
}): Promise<string>;
declare function importAesKeyFromRaw(rawKeyBytes: Uint8Array, usages?: KeyUsage[]): Promise<CryptoKey>;
declare function encryptBytesAesGcm(plain: Uint8Array, rawKeyBytes: Uint8Array, aad?: Uint8Array): Promise<AesGcmEnvelope>;
declare function decryptBytesAesGcm(env: AesGcmEnvelope, rawKeyBytes: Uint8Array, aad?: Uint8Array): Promise<Uint8Array>;
declare function createAccountKeyBundle(password: string, iterations?: number): Promise<{
    bundle: AccountKeyBundle;
    umkB64: string;
    privateKey: CryptoKey;
    privateKeyPkcs8B64: string;
}>;
declare function unlockAccountKeyring(params: {
    accountId: string;
    username: string;
    password: string;
    bundle: AccountKeyBundle;
}): Promise<UnlockedKeyring>;
/**
 * Lossless password change: re-wraps BOTH existing UMK AND RSA private key under a new PBKDF2 KEK.
 * Zero business data or shared envelopes need to be re-encrypted!
 */
declare function rewrapKeyringWithNewPassword(keyring: UnlockedKeyring, newPassword: string, iterations?: number): Promise<AccountKeyBundle>;
declare function generateSharedBookKeyB64(): string;
declare function wrapKeyWithRsaPublic(rawKeyB64: string, publicKeySpkiB64: string): Promise<string>;
declare function unwrapKeyWithRsaPrivate(wrappedB64: string, privateKey: CryptoKey): Promise<string>;
declare function wrapSharedBookKeyForMembers(sharedKeyB64: string, memberPublicKeys: Record<string, string>): Promise<Record<string, string>>;

/**
 * simple-account-kit — Unified System & Book-Level RBAC Permission Engine.
 */

declare function isSystemAdmin(account: Pick<AccountRecord, 'system_role' | 'is_default' | 'username'> | null | undefined): boolean;
declare function getEffectiveBookRole(actorAccountId: string | null | undefined, book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined, grants: readonly BookMemberGrant[]): BookRole | null;
declare function canViewBook(actorAccountId: string | null | undefined, book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined, grants: readonly BookMemberGrant[]): boolean;
declare function canEditBook(actorAccountId: string | null | undefined, book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined, grants: readonly BookMemberGrant[]): boolean;
declare function canManageBookMetadata(actorAccountId: string | null | undefined, book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined, grants: readonly BookMemberGrant[]): boolean;
declare function canManageBookSharing(actorAccountId: string | null | undefined, book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined, grants: readonly BookMemberGrant[]): boolean;
declare function canTransferBookOwnership(actor: Pick<AccountRecord, 'id' | 'system_role' | 'is_default' | 'username'> | null | undefined, book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined, grants: readonly BookMemberGrant[], options?: {
    allowAdminOverride?: boolean;
}): boolean;
declare function canDeleteBook(actorAccountId: string | null | undefined, book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived' | 'is_default'> | null | undefined, grants: readonly BookMemberGrant[]): boolean;
declare function canMigrateRecords(params: {
    actor: Pick<AccountRecord, 'id' | 'system_role' | 'is_default' | 'username'> | null | undefined;
    sourceBook: BookRecord | null | undefined;
    sourceGrants: readonly BookMemberGrant[];
    targetBook: BookRecord | null | undefined;
    targetGrants: readonly BookMemberGrant[];
    allowAdminOverride?: boolean;
}): boolean;
declare function assertAuthenticated(account: AccountRecord | null | undefined): AccountRecord;
declare function assertSystemAdmin(account: AccountRecord | null | undefined): AccountRecord;
declare function assertCanEditBook(actorAccountId: string | null | undefined, book: BookRecord | null | undefined, grants: readonly BookMemberGrant[]): void;
declare function assertCanManageBookSharing(actorAccountId: string | null | undefined, book: BookRecord | null | undefined, grants: readonly BookMemberGrant[]): void;
declare function assertCanTransferBookOwnership(actor: AccountRecord | null | undefined, book: BookRecord | null | undefined, grants: readonly BookMemberGrant[], options?: {
    allowAdminOverride?: boolean;
}): void;

/**
 * simple-account-kit — Deterministic In-Memory Stores for testing & prototyping.
 */

declare class MemoryAccountStore implements IAccountStore {
    private readonly accounts;
    private readonly tombstones;
    private readonly kv;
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
    getKv(key: string): string | null;
    setKv(key: string, value: string): void;
    clearAll(): void;
}
declare class MemoryBookStore implements IBookStore {
    private readonly books;
    private readonly grants;
    private readonly recordTombstones;
    private readonly aclByUser;
    private archivedTs;
    private uuidAliases;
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
    clearAll(): void;
}

interface AccountManagerOptions {
    store: IAccountStore;
    /** Optional book store so account deletion automatically archives private books and clears sharing grants. */
    bookStore?: IBookStore;
    /** Optional hook called right before any destructive password reset (e.g. write gzipped SQLite pre-reset backup). */
    onPrePasswordResetBackup?: (username: string) => string | undefined | Promise<string | undefined>;
    /** Optional hook invoked whenever a brand-new account is created (e.g. create default book/profile). */
    onAccountCreated?: (account: AccountRecord) => void | Promise<void>;
    /** Minimum password length (default 6). */
    minPasswordLength?: number;
}
interface RegisterAccountInput {
    username: string;
    password: string;
    display_name?: string;
    avatar_color?: string;
    system_role?: SystemRole;
    is_default?: boolean;
    auto_login?: boolean;
}
interface AdminUpdateAccountInput {
    account_id: string;
    username?: string;
    display_name?: string;
    avatar_color?: string;
    system_role?: SystemRole;
    new_password?: string;
}
interface LocalPasswordResetInput {
    username: string;
    new_password: string;
    mode: 'admin_auth' | 'local_emergency';
    admin_password?: string;
    confirm_phrase?: string;
}
declare function toPublicAccountProfile(a: AccountRecord): AccountPublicProfile;
declare class AccountManager {
    private readonly store;
    private readonly bookStore?;
    private readonly onPrePasswordResetBackup?;
    private readonly onAccountCreated?;
    private readonly minPasswordLength;
    private currentAccountId;
    private unlockedKeyring;
    constructor(options: AccountManagerOptions);
    getCurrentAccount(): AccountRecord | null;
    getCurrentPublicProfile(): AccountPublicProfile | null;
    getCurrentAccountId(): string | null;
    getCurrentUsername(): string | null;
    getUnlockedKeyring(): UnlockedKeyring | null;
    isCurrentAccountAdmin(): boolean;
    listAccounts(): AccountPublicProfile[];
    listAccountRecords(): AccountRecord[];
    /** Idempotently bootstrap a default administrator account on a brand-new installation. */
    ensureDefaultAdmin(params?: {
        username?: string;
        password?: string;
        display_name?: string;
        avatar_color?: string;
    }): Promise<AccountRecord>;
    register(input: RegisterAccountInput): Promise<{
        account: AccountPublicProfile;
        keyring?: UnlockedKeyring;
    }>;
    login(usernameOrDisplayName: string, password: string): Promise<{
        account: AccountPublicProfile;
        keyring: UnlockedKeyring;
        upgradedLegacyHash: boolean;
    }>;
    logout(): void;
    /** Change own password with lossless UMK & RSA private key re-wrapping (zero data re-encryption). */
    changePassword(oldPassword: string, newPassword: string): Promise<AccountPublicProfile>;
    /** Commercial compliance: self-service in-app account deletion with tombstone propagation. */
    deleteSelfAccount(confirmPassword: string): Promise<{
        deleted_username: string;
        deleted_at: string;
    }>;
    adminCreateAccount(input: {
        username: string;
        password: string;
        display_name?: string;
        avatar_color?: string;
        system_role?: SystemRole;
    }): Promise<AccountPublicProfile>;
    adminUpdateAccount(input: AdminUpdateAccountInput): Promise<{
        account: AccountPublicProfile;
        backup_file?: string;
    }>;
    adminDeleteAccount(accountId: string): Promise<{
        deleted_username: string;
        deleted_at: string;
    }>;
    resetLocalPassword(input: LocalPasswordResetInput): Promise<{
        account: AccountPublicProfile;
        backup_file?: string;
    }>;
    /**
     * Clean cross-platform local factory reset ("本机初始化"):
     * Wipes local accounts, tombstones, books, grants, ACL state, and logs out cleanly so
     * desktop/mobile/PWA devices can re-pair or pull fresh cloud accounts after a broken setup or 401 loop.
     */
    resetLocalState(options: FactoryResetOptions): Promise<FactoryResetResult>;
    exportAuthSnapshot(): AccountAuthSnapshot;
    mergeAuthSnapshot(remote: {
        members?: Array<Record<string, unknown>>;
        deleted_members?: Array<Record<string, unknown>>;
    }): Promise<AccountAuthMergeResult>;
    private validatePassword;
    private createAccountInternal;
    private removeAccountWithTombstone;
}

interface CreateBookInput {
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
interface UpdateBookInput {
    name?: string;
    description?: string;
    icon?: string;
    color?: string;
    meta?: Record<string, unknown>;
}
declare class BookAccessManager {
    private readonly accountStore;
    private readonly bookStore;
    constructor(accountStore: IAccountStore, bookStore: IBookStore);
    listVisibleBooks(actorAccountId: string, options?: {
        allowAdminOverrideTransfer?: boolean;
    }): BookWithAccess[];
    /**
     * Books to export/sync for the current account: visible active books PLUS any book marked `pending_push`
     * (e.g. a newly archived book or a book whose ownership was just transferred away with `keepOldOwnerRole: 'none'`).
     */
    listSyncableBooks(actorAccountId: string): BookRecord[];
    getBookWithAccess(actorAccountId: string, bookId: string): BookWithAccess | null;
    getBookRole(actorAccountId: string, bookId: string): BookRole | null;
    createBook(actorAccountId: string, input: CreateBookInput): Promise<BookWithAccess>;
    updateBook(actorAccountId: string, bookId: string, input: UpdateBookInput): Promise<BookWithAccess>;
    archiveBook(actorAccountId: string, bookId: string, options?: {
        requireAtLeastOneRemaining?: boolean;
    }): Promise<{
        book_uuid: string;
        archived_at: string;
    }>;
    updateBookSharing(actorAccountId: string, bookId: string, visibility: BookVisibility, grantsInput: readonly BookSharingGrantInput[]): Promise<BookSharingResult>;
    /** Convenience helper for converting a book between private and shared modes cleanly. */
    convertBookVisibility(actorAccountId: string, bookId: string, targetVisibility: BookVisibility, grantsWhenShared?: readonly BookSharingGrantInput[]): Promise<BookSharingResult>;
    transferBookOwnership(actorAccountId: string, bookId: string, newOwnerAccountId: string, options?: BookTransferOptions): Promise<BookTransferResult>;
    clearBookPendingPush(bookIdOrUuid: string): void;
    getMemberPublicKeysForBook(bookId: string): Record<string, string>;
    buildKeyEnvelopesForBook(bookId: string): Promise<Record<string, string>>;
    recordBookArchivedTs(bookUuid: string, ts: string): void;
    /**
     * Evaluate non-sensitive outer shard envelope headers BEFORE/INSTEAD OF decryption:
     * - Propagates share revocation / private-switch immediately even when the revoked member cannot decrypt the rotated key.
     * - Defers `is_archived: true` until AFTER authenticated AES-GCM decryption when the member CAN decrypt (prevents header tampering!).
     * - Rejects stale shards older than a known revocation or authenticated archive timestamp; grants win same-epoch ties.
     */
    evaluateRemoteBookEnvelope(header: RemoteBookEnvelopeHeader, currentUsername: string): EnvelopeAclEvaluation;
    /** Adopt a newer rotated shared book key unwrapped from a remote shard envelope. */
    adoptSharedKeyIfNewer(bookIdOrUuid: string, sharedKeyB64: string, remoteSharingTs: string): boolean;
    /** Authoritatively apply owner's synced membership list for a shared book. */
    syncSharedBookMembership(bookId: string, ownerUsername: string | undefined, sharedMembers: Array<{
        username?: string;
        display_name?: string;
        role?: string;
    }>): void;
    resolveBookUuid(uuid: string): string;
    registerBookUuidAlias(fromUuid: string, toCanonicalUuid: string): void;
    /** Match an incoming synced book by UUID first, then reconcile same-name + same-owner books created offline on two devices. */
    reconcileIncomingBook(incomingUuid: string, name: string, ownerUsername: string): BookRecord | null;
    planBookDeduplication(): BookIdentityMergeCandidate[];
    /**
     * Execute all deduplication candidates deterministically & idempotently:
     * - Calls host `onMergeDuplicate` so domain records (transactions / visits / exams) move into `keep_book_id`.
     * - Merges member grants & anti-resurrection record tombstones into `keep_book_id`.
     * - Archives `duplicate_book_id` with monotonic timestamp + `pending_push: true` and registers `duplicate_uuid -> keep_uuid` alias.
     * Re-running after completion is guaranteed to be a 0-op (`merged_count: 0`).
     */
    executeBookDeduplication(onMergeDuplicate?: (candidate: BookIdentityMergeCandidate) => void | Promise<void>): Promise<BookDedupExecutionResult>;
    private assertUniqueBookName;
    private hydrateBook;
}
declare class RecordMigrationCoordinator {
    private readonly accountStore;
    private readonly bookStore;
    constructor(accountStore: IAccountStore, bookStore: IBookStore);
    /**
     * Move one or more domain records from their source book(s) to `target_book_id` with full RBAC checks
     * and anti-resurrection tombstone hygiene so multi-device sync never duplicates migrated records back
     * into the old book!
     */
    migrateRecords(plan: RecordMigrationPlan): Promise<RecordMigrationResult>;
}
declare function createSharePackage<T = Record<string, unknown>>(params: {
    appId: string;
    book: Pick<BookRecord, 'book_uuid' | 'name'>;
    ownerUsername?: string;
    items: T[];
}): SharePackageEnvelope<T>;
declare function parseSharePackage<T = Record<string, unknown>>(rawJson: string): SharePackageEnvelope<T>;

/**
 * simple-account-kit — Zero-Coupling Bridge to `simple-sync-kit`.
 * Produces exact `AuthSnapshot`, `UnlockedUserKeys`, `SyncScopeDescriptor[]`,
 * outer-envelope ACL callbacks, and pending-push cleanup hooks with ZERO runtime dependency on `simple-sync-kit`.
 */

interface SyncAccountBridge {
    getCurrentUsername(): string | null;
    getUnlockedKeys(): SyncBridgeUnlockedKeys | null;
    exportAuthSnapshot(): AccountAuthSnapshot;
    mergeAuthSnapshot(remote: {
        members?: Array<Record<string, unknown>>;
        deleted_members?: Array<Record<string, unknown>>;
    }): Promise<number>;
    listSyncScopes(): Promise<SyncBridgeScopeDescriptor[]>;
    onRemoteScopeEnvelope(header: RemoteBookEnvelopeHeader): EnvelopeAclEvaluation;
    onScopeSharedKeyUnwrapped(scopeUuid: string, sharedKeyB64: string, sharingUpdatedAt?: string): boolean;
    clearScopePendingPush(scopeUuid: string): void;
}
declare function createSyncAccountBridge(accounts: AccountManager, books: BookAccessManager): SyncAccountBridge;

export { AccountError, AccountManager, BookAccessManager, DEFAULT_KDF_ITERATIONS, MemoryAccountStore, MemoryBookStore, RecordMigrationCoordinator, SIMPLE_ACCOUNT_KIT_VERSION, assertAuthenticated, assertCanEditBook, assertCanManageBookSharing, assertCanTransferBookOwnership, assertSystemAdmin, base64ToBytes, bytesToBase64, canDeleteBook, canEditBook, canManageBookMetadata, canManageBookSharing, canMigrateRecords, canTransferBookOwnership, canViewBook, canonicalAuthSnapshotHash, createAccountKeyBundle, createSharePackage, createSyncAccountBridge, decryptBytesAesGcm, deriveKeyBytesFromPassword, encryptBytesAesGcm, generateSharedBookKeyB64, generateUuid, getEffectiveBookRole, hashPassword, importAesKeyFromRaw, isLegacyPasswordHash, isSystemAdmin, legacyJianzhangMobileHash, nextMonotonicTimestamp, parseSharePackage, randomBase64, randomBytes, rewrapKeyringWithNewPassword, sha256Hex, toPublicAccountProfile, unlockAccountKeyring, unwrapKeyWithRsaPrivate, verifyPassword, wrapKeyWithRsaPublic, wrapSharedBookKeyForMembers };
export type { AccountAuthMergeResult, AccountAuthSnapshot, AccountErrorCode, AccountKeyBundle, AccountManagerOptions, AccountPublicProfile, AccountRecord, AdminUpdateAccountInput, AesGcmEnvelope, BookAclEpochEntry, BookDedupExecutionItem, BookDedupExecutionResult, BookIdentityMergeCandidate, BookMemberGrant, BookMemberGrantView, BookRecord, BookRole, BookSharingGrantInput, BookSharingResult, BookTransferOptions, BookTransferResult, BookVisibility, BookWithAccess, CreateBookInput, DeletedAccountTombstone, EnvelopeAclEvaluation, FactoryResetOptions, FactoryResetResult, IAccountStore, IBookStore, LocalPasswordResetInput, RecordMigrationItem, RecordMigrationPlan, RecordMigrationResult, RecordTombstone, RegisterAccountInput, RemoteBookEnvelopeHeader, SharePackageEnvelope, SyncAccountBridge, SyncBridgeScopeDescriptor, SyncBridgeUnlockedKeys, SystemRole, UnlockedKeyring, UpdateBookInput };
