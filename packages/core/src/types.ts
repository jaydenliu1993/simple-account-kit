/**
 * simple-account-kit — Frozen SSOT Cross-Platform Account, Keyring, RBAC,
 * Book Sharing, Ownership Transfer & Cross-Book Record Migration Contracts.
 * Zero Node.js or DOM dependencies.
 */

export const SIMPLE_ACCOUNT_KIT_VERSION = '1.2.0';

// ============================================================
// 1. Error Diagnostics
// ============================================================

export type AccountErrorCode =
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION_ERROR'
  | 'KEYRING_LOCKED'
  | 'CRYPTO_ERROR'
  | 'CANNOT_DELETE_DEFAULT'
  | 'LAST_BOOK_PROTECTED';

export class AccountError extends Error {
  public readonly code: AccountErrorCode;
  public readonly detail?: string;

  constructor(params: { code: AccountErrorCode; message: string; detail?: string }) {
    super(params.message);
    this.name = 'AccountError';
    this.code = params.code;
    this.detail = params.detail;
  }
}

// ============================================================
// 2. Accounts, Roles & Keyring
// ============================================================

export type SystemRole = 'admin' | 'member';

export interface AesGcmEnvelope {
  v: 1;
  alg: 'AES-256-GCM';
  iv: string;
  ct: string;
}

export interface AccountKeyBundle {
  kdf_salt: string;
  wrapped_umk: string;
  public_key: string;
  wrapped_private_key: string;
  kdf_iterations?: number;
}

export interface UnlockedKeyring {
  accountId: string;
  username: string;
  umkB64: string;
  umkKey: CryptoKey;
  privateKey?: CryptoKey;
  privateKeyPkcs8B64?: string;
  publicKeyB64?: string;
}

export interface AccountRecord {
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

export interface AccountPublicProfile {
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

export interface DeletedAccountTombstone {
  username: string;
  member_uuid?: string;
  deleted_at: string;
}

/** Wire-compatible with `simple-sync-kit`'s `AuthSnapshot`. */
export interface AccountAuthSnapshot {
  schema: 'simple_sync_auth_v2';
  updated_at: string;
  members: Array<Record<string, unknown>>;
  deleted_members: Array<Record<string, unknown>>;
}

export interface AccountAuthMergeResult {
  merged: number;
  added: number;
  updated: number;
  deleted: number;
  /** True if the currently logged-in account's `wrapped_umk` changed remotely (e.g. password reset on another device). */
  activeKeyBundleChanged: boolean;
  /** True if the currently logged-in account was deleted remotely via tombstone. */
  activeAccountDeleted: boolean;
}

// ============================================================
// 3. Books / Spaces, RBAC & Sharing
// ============================================================

export type BookRole = 'owner' | 'editor' | 'viewer';
export type BookVisibility = 'private' | 'shared';

export interface BookMemberGrant {
  book_id: string;
  account_id: string;
  role: BookRole;
  granted_at?: string;
}

export interface BookMemberGrantView {
  account_id: string;
  username: string;
  display_name: string;
  avatar_color: string;
  role: BookRole;
}

export interface BookRecord {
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

export interface BookWithAccess extends BookRecord {
  owner_username: string;
  owner_display_name: string;
  current_role: BookRole;
  can_edit: boolean;
  can_manage_sharing: boolean;
  can_transfer: boolean;
  can_delete: boolean;
  shared_members: BookMemberGrantView[];
}

export interface BookSharingGrantInput {
  account_id: string;
  role: 'editor' | 'viewer';
}

export interface BookSharingResult {
  book: BookWithAccess;
  rotated_key_b64: string;
  key_envelopes: Record<string, string>;
  sharing_updated_at: string;
}

export interface BookTransferOptions {
  /** Permission retained by the previous owner after transfer (default `'editor'`). */
  keepOldOwnerRole?: 'editor' | 'viewer' | 'none';
  /** Allow system `admin` to transfer books owned by other accounts (default `true`). */
  allowAdminOverride?: boolean;
}

export interface BookTransferResult {
  book: BookRecord;
  previous_owner_id: string;
  new_owner_id: string;
  keep_old_owner_role: 'editor' | 'viewer' | 'none';
  rotated_key_b64: string;
  key_envelopes: Record<string, string>;
  sharing_updated_at: string;
  pending_push: boolean;
}

// ============================================================
// 4. Anti-Tamper Remote Envelope ACL State Machine
// ============================================================

export interface RemoteBookEnvelopeHeader {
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

export interface BookAclEpochEntry {
  ts: string;
  revoked: boolean;
}

export interface EnvelopeAclEvaluation {
  changed: boolean;
  skipDecrypt: boolean;
  revokedBookUuid?: string;
  unwrappedForUsername?: string;
}

// ============================================================
// 5. Cross-Book Record Migration & Identity Reconciliation
// ============================================================

export interface RecordTombstone {
  book_id: string;
  record_key: string;
  deleted_at: string;
}

export interface RecordMigrationItem {
  record_id: string;
  /** Stable cross-device UUID or dedup hash used for anti-resurrection tombstones. */
  record_key: string;
  source_book_id: string;
  previous_updated_at?: string;
}

export interface RecordMigrationPlan {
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

export interface RecordMigrationResult {
  moved_count: number;
  skipped_same_book: number;
  affected_source_book_ids: string[];
  target_book_id: string;
  source_tombstones_written: number;
  target_tombstones_cleared: number;
  timestamp: string;
}

export interface BookIdentityMergeCandidate {
  keep_book_id: string;
  duplicate_book_id: string;
  keep_uuid: string;
  duplicate_uuid: string;
  reason: 'same_name_and_owner' | 'same_shared_name';
}

export interface BookDedupExecutionItem extends BookIdentityMergeCandidate {
  archived_at: string;
}

export interface BookDedupExecutionResult {
  merged_count: number;
  merged: BookDedupExecutionItem[];
}

export interface FactoryResetOptions {
  confirmPhrase: string;
  /** Optional hook invoked BEFORE local account/book stores are cleared (e.g. export pre-reset backup). */
  onBeforeReset?: () => void | Promise<void>;
  /** Optional hook invoked AFTER local account/book stores are cleared (e.g. wipe domain tables & sync targets). */
  onAfterReset?: () => void | Promise<void>;
}

export interface FactoryResetResult {
  cleared_accounts: number;
  cleared_books: number;
  reset_at: string;
}

// ============================================================
// 6. Offline Share Package
// ============================================================

export interface SharePackageEnvelope<T = Record<string, unknown>> {
  format: 'simple_share_pkg_v1';
  app_id: string;
  exported_at: string;
  book_uuid: string;
  book_name: string;
  owner_username?: string;
  items: T[];
}

// ============================================================
// 7. Storage Interfaces (Host-Agnostic: Memory / SQLite / IndexedDB)
// ============================================================

export interface IAccountStore {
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

export interface IBookStore {
  listBooks(options?: { includeArchived?: boolean }): BookRecord[];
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

  // Anti-resurrection record tombstones
  upsertRecordTombstone(tombstone: RecordTombstone): void;
  removeRecordTombstone(bookId: string, recordKey: string): void;
  listRecordTombstones(bookId: string): RecordTombstone[];

  // ACL & identity state KV
  getAclState(username: string): Record<string, BookAclEpochEntry>;
  setAclState(username: string, state: Record<string, BookAclEpochEntry>): void;
  getArchivedTimestamps(): Record<string, string>;
  setArchivedTimestamps(map: Record<string, string>): void;
  getUuidAliases(): Record<string, string>;
  setUuidAliases(map: Record<string, string>): void;

  clearAll?(): void;
  persist?(): void | Promise<void>;
}

// ============================================================
// 8. Zero-Coupling Sync Bridge Contract (matches simple-sync-kit)
// ============================================================

export interface SyncBridgeUnlockedKeys {
  umkB64: string;
  umkKey: CryptoKey;
  privateKey?: CryptoKey;
  publicKeyB64?: string;
}

export interface SyncBridgeScopeDescriptor {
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
