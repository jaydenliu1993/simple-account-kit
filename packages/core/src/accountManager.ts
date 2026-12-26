/**
 * simple-account-kit — Multi-Account Authentication, Admin Console,
 * Local Emergency Reset, Self-Service Deletion & Cross-Device Auth Convergence.
 */
import {
  createAccountKeyBundle,
  generateUuid,
  hashPassword,
  isLegacyPasswordHash,
  nextMonotonicTimestamp,
  rewrapKeyringWithNewPassword,
  unlockAccountKeyring,
  verifyPassword,
} from './crypto';
import { assertAuthenticated, assertSystemAdmin, isSystemAdmin } from './rbac';
import {
  AccountError,
  type AccountAuthMergeResult,
  type AccountAuthSnapshot,
  type AccountPublicProfile,
  type AccountRecord,
  type FactoryResetOptions,
  type FactoryResetResult,
  type IAccountStore,
  type IBookStore,
  type SystemRole,
  type UnlockedKeyring,
} from './types';

export interface AccountManagerOptions {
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

export interface RegisterAccountInput {
  username: string;
  password: string;
  display_name?: string;
  avatar_color?: string;
  system_role?: SystemRole;
  is_default?: boolean;
  auto_login?: boolean;
}

export interface AdminUpdateAccountInput {
  account_id: string;
  username?: string;
  display_name?: string;
  avatar_color?: string;
  system_role?: SystemRole;
  new_password?: string;
}

export interface LocalPasswordResetInput {
  username: string;
  new_password: string;
  mode: 'admin_auth' | 'local_emergency';
  admin_password?: string;
  confirm_phrase?: string;
}

export function toPublicAccountProfile(a: AccountRecord): AccountPublicProfile {
  return {
    id: a.id,
    member_uuid: a.member_uuid,
    username: a.username,
    display_name: a.display_name,
    avatar_color: a.avatar_color,
    system_role: a.system_role,
    is_default: a.is_default,
    public_key: a.public_key,
    auth_updated_at: a.auth_updated_at,
    created_at: a.created_at,
  };
}

export class AccountManager {
  private readonly store: IAccountStore;
  private readonly bookStore?: IBookStore;
  private readonly onPrePasswordResetBackup?: AccountManagerOptions['onPrePasswordResetBackup'];
  private readonly onAccountCreated?: AccountManagerOptions['onAccountCreated'];
  private readonly minPasswordLength: number;

  private currentAccountId: string | null = null;
  private unlockedKeyring: UnlockedKeyring | null = null;

  constructor(options: AccountManagerOptions) {
    this.store = options.store;
    this.bookStore = options.bookStore;
    this.onPrePasswordResetBackup = options.onPrePasswordResetBackup;
    this.onAccountCreated = options.onAccountCreated;
    this.minPasswordLength = options.minPasswordLength ?? 6;
  }

  // ============================================================
  // Session & Inspection
  // ============================================================

  getCurrentAccount(): AccountRecord | null {
    if (!this.currentAccountId) return null;
    return this.store.findAccountById(this.currentAccountId);
  }

  getCurrentPublicProfile(): AccountPublicProfile | null {
    const cur = this.getCurrentAccount();
    return cur ? toPublicAccountProfile(cur) : null;
  }

  getCurrentAccountId(): string | null {
    return this.currentAccountId;
  }

  getCurrentUsername(): string | null {
    return this.getCurrentAccount()?.username ?? null;
  }

  getUnlockedKeyring(): UnlockedKeyring | null {
    return this.unlockedKeyring;
  }

  isCurrentAccountAdmin(): boolean {
    return isSystemAdmin(this.getCurrentAccount());
  }

  listAccounts(): AccountPublicProfile[] {
    return this.store.listAccounts().map(toPublicAccountProfile);
  }

  listAccountRecords(): AccountRecord[] {
    return this.store.listAccounts();
  }

  /** Idempotently bootstrap a default administrator account on a brand-new installation. */
  async ensureDefaultAdmin(params: {
    username?: string;
    password?: string;
    display_name?: string;
    avatar_color?: string;
  } = {}): Promise<AccountRecord> {
    const existing = this.store.listAccounts();
    const found = existing.find((a) => isSystemAdmin(a));
    if (found) return found;
    return this.createAccountInternal({
      username: params.username ?? 'admin',
      password: params.password ?? '123456',
      display_name: params.display_name ?? '管理员',
      avatar_color: params.avatar_color ?? '#0D9488',
      system_role: 'admin',
      is_default: true,
    });
  }

  // ============================================================
  // Authentication (Register / Login / Logout / Change Password)
  // ============================================================

  async register(input: RegisterAccountInput): Promise<{ account: AccountPublicProfile; keyring?: UnlockedKeyring }> {
    const created = await this.createAccountInternal(input);
    if (input.auto_login !== false) {
      const keyring = await unlockAccountKeyring({
        accountId: created.id,
        username: created.username,
        password: input.password,
        bundle: {
          kdf_salt: created.kdf_salt,
          wrapped_umk: created.wrapped_umk,
          public_key: created.public_key,
          wrapped_private_key: created.wrapped_private_key,
        },
      });
      this.currentAccountId = created.id;
      this.unlockedKeyring = keyring;
      return { account: toPublicAccountProfile(created), keyring };
    }
    return { account: toPublicAccountProfile(created) };
  }

  async login(
    usernameOrDisplayName: string,
    password: string,
  ): Promise<{ account: AccountPublicProfile; keyring: UnlockedKeyring; upgradedLegacyHash: boolean }> {
    const needle = String(usernameOrDisplayName || '').trim();
    if (!needle) {
      throw new AccountError({ code: 'VALIDATION_ERROR', message: '请输入登录账号' });
    }
    let record = this.store.findAccountByUsername(needle);
    if (!record) {
      record =
        this.store.listAccounts().find((a) => a.display_name.trim().toLowerCase() === needle.toLowerCase()) ?? null;
    }
    if (!record) {
      throw new AccountError({
        code: 'INVALID_CREDENTIALS',
        message: `账号「${needle}」不存在（如在其他设备新建，请先从云端拉取账号）`,
      });
    }

    const ok = await verifyPassword(password, record.password_hash);
    if (!ok) {
      throw new AccountError({ code: 'INVALID_CREDENTIALS', message: '密码错误，请重新输入' });
    }

    let upgradedLegacyHash = false;
    let effectiveRecord = record;

    // Auto-upgrade legacy weak hash or missing key bundle seamlessly on login
    const needsHashUpgrade = isLegacyPasswordHash(record.password_hash);
    const needsKeyBundle = !record.kdf_salt || !record.wrapped_umk;
    if (needsHashUpgrade || needsKeyBundle) {
      const ts = nextMonotonicTimestamp(record.auth_updated_at);
      const nextHash = needsHashUpgrade ? await hashPassword(password) : record.password_hash;
      const patch: Partial<AccountRecord> = {
        password_hash: nextHash,
        auth_updated_at: ts,
      };
      if (needsKeyBundle) {
        const created = await createAccountKeyBundle(password);
        patch.kdf_salt = created.bundle.kdf_salt;
        patch.wrapped_umk = created.bundle.wrapped_umk;
        patch.public_key = created.bundle.public_key;
        patch.wrapped_private_key = created.bundle.wrapped_private_key;
      }
      this.store.updateAccount(record.id, patch);
      effectiveRecord = this.store.findAccountById(record.id) ?? { ...record, ...patch };
      upgradedLegacyHash = needsHashUpgrade;
      await this.store.persist?.();
    }

    const keyring = await unlockAccountKeyring({
      accountId: effectiveRecord.id,
      username: effectiveRecord.username,
      password,
      bundle: {
        kdf_salt: effectiveRecord.kdf_salt,
        wrapped_umk: effectiveRecord.wrapped_umk,
        public_key: effectiveRecord.public_key,
        wrapped_private_key: effectiveRecord.wrapped_private_key,
      },
    });

    this.currentAccountId = effectiveRecord.id;
    this.unlockedKeyring = keyring;
    return {
      account: toPublicAccountProfile(effectiveRecord),
      keyring,
      upgradedLegacyHash,
    };
  }

  logout(): void {
    this.currentAccountId = null;
    this.unlockedKeyring = null;
  }

  /** Change own password with lossless UMK & RSA private key re-wrapping (zero data re-encryption). */
  async changePassword(oldPassword: string, newPassword: string): Promise<AccountPublicProfile> {
    const cur = assertAuthenticated(this.getCurrentAccount());
    this.validatePassword(newPassword);
    const ok = await verifyPassword(oldPassword, cur.password_hash);
    if (!ok) {
      throw new AccountError({ code: 'INVALID_CREDENTIALS', message: '原密码不正确' });
    }

    const keyring =
      this.unlockedKeyring && this.unlockedKeyring.accountId === cur.id
        ? this.unlockedKeyring
        : await unlockAccountKeyring({
            accountId: cur.id,
            username: cur.username,
            password: oldPassword,
            bundle: {
              kdf_salt: cur.kdf_salt,
              wrapped_umk: cur.wrapped_umk,
              public_key: cur.public_key,
              wrapped_private_key: cur.wrapped_private_key,
            },
          });

    const nextHash = await hashPassword(newPassword);
    const rewrapped = await rewrapKeyringWithNewPassword(keyring, newPassword);
    const ts = nextMonotonicTimestamp(cur.auth_updated_at);
    this.store.updateAccount(cur.id, {
      password_hash: nextHash,
      kdf_salt: rewrapped.kdf_salt,
      wrapped_umk: rewrapped.wrapped_umk,
      public_key: rewrapped.public_key,
      wrapped_private_key: rewrapped.wrapped_private_key,
      auth_updated_at: ts,
    });
    await this.store.persist?.();
    const updated = this.store.findAccountById(cur.id)!;
    this.unlockedKeyring = {
      ...keyring,
      publicKeyB64: updated.public_key || keyring.publicKeyB64,
    };
    return toPublicAccountProfile(updated);
  }

  /** Commercial compliance: self-service in-app account deletion with tombstone propagation. */
  async deleteSelfAccount(confirmPassword: string): Promise<{ deleted_username: string; deleted_at: string }> {
    const cur = assertAuthenticated(this.getCurrentAccount());
    if (cur.is_default || cur.username.trim().toLowerCase() === 'admin') {
      throw new AccountError({ code: 'CANNOT_DELETE_DEFAULT', message: '默认管理员账号不可注销删除' });
    }
    const ok = await verifyPassword(confirmPassword, cur.password_hash);
    if (!ok) {
      throw new AccountError({ code: 'INVALID_CREDENTIALS', message: '密码验证失败，无法注销账号' });
    }
    const deletedAt = await this.removeAccountWithTombstone(cur);
    this.logout();
    return { deleted_username: cur.username, deleted_at: deletedAt };
  }

  // ============================================================
  // Admin All-Accounts Management Console
  // ============================================================

  async adminCreateAccount(input: {
    username: string;
    password: string;
    display_name?: string;
    avatar_color?: string;
    system_role?: SystemRole;
  }): Promise<AccountPublicProfile> {
    assertSystemAdmin(this.getCurrentAccount());
    const created = await this.createAccountInternal({
      username: input.username,
      password: input.password,
      display_name: input.display_name,
      avatar_color: input.avatar_color,
      system_role: input.system_role ?? 'member',
      is_default: false,
    });
    return toPublicAccountProfile(created);
  }

  async adminUpdateAccount(input: AdminUpdateAccountInput): Promise<{ account: AccountPublicProfile; backup_file?: string }> {
    const actor = assertSystemAdmin(this.getCurrentAccount());
    const target = this.store.findAccountById(input.account_id);
    if (!target) {
      throw new AccountError({ code: 'NOT_FOUND', message: '目标账号不存在' });
    }

    const nextUsername = input.username != null ? input.username.trim() : target.username;
    if (nextUsername.length < 2) {
      throw new AccountError({ code: 'VALIDATION_ERROR', message: '登录账号至少需要 2 个字符' });
    }
    if (target.is_default && nextUsername.toLowerCase() !== target.username.toLowerCase()) {
      throw new AccountError({ code: 'FORBIDDEN', message: '默认管理员账号名不可修改' });
    }
    if (nextUsername.toLowerCase() !== target.username.toLowerCase()) {
      const dup = this.store.findAccountByUsername(nextUsername);
      if (dup && dup.id !== target.id) {
        throw new AccountError({ code: 'CONFLICT', message: `账号名「${nextUsername}」已被占用` });
      }
    }

    const nextDisplay = input.display_name != null ? input.display_name.trim() || nextUsername : target.display_name;
    const nextColor = input.avatar_color || target.avatar_color;
    const nextRole: SystemRole = target.is_default ? 'admin' : input.system_role ?? target.system_role;
    const ts = nextMonotonicTimestamp(target.auth_updated_at);
    const patch: Partial<AccountRecord> = {
      username: nextUsername,
      display_name: nextDisplay,
      avatar_color: nextColor,
      system_role: nextRole,
      auth_updated_at: ts,
    };

    let backupFile: string | undefined;
    if (input.new_password && input.new_password.length > 0) {
      this.validatePassword(input.new_password);
      backupFile = await this.onPrePasswordResetBackup?.(target.username);
      patch.password_hash = await hashPassword(input.new_password);

      if (target.id === actor.id && this.unlockedKeyring?.accountId === target.id) {
        // Admin changing own password while unlocked: lossless UMK + RSA re-wrap
        const rewrapped = await rewrapKeyringWithNewPassword(this.unlockedKeyring, input.new_password);
        patch.kdf_salt = rewrapped.kdf_salt;
        patch.wrapped_umk = rewrapped.wrapped_umk;
        patch.public_key = rewrapped.public_key;
        patch.wrapped_private_key = rewrapped.wrapped_private_key;
      } else {
        // Admin resetting another member's forgotten password: fresh key bundle while preserving all local data
        const fresh = await createAccountKeyBundle(input.new_password);
        patch.kdf_salt = fresh.bundle.kdf_salt;
        patch.wrapped_umk = fresh.bundle.wrapped_umk;
        patch.public_key = fresh.bundle.public_key;
        patch.wrapped_private_key = fresh.bundle.wrapped_private_key;
      }
    }

    this.store.updateAccount(target.id, patch);
    await this.store.persist?.();
    const updated = this.store.findAccountById(target.id)!;
    return { account: toPublicAccountProfile(updated), backup_file: backupFile };
  }

  async adminDeleteAccount(accountId: string): Promise<{ deleted_username: string; deleted_at: string }> {
    const actor = assertSystemAdmin(this.getCurrentAccount());
    const target = this.store.findAccountById(accountId);
    if (!target) {
      throw new AccountError({ code: 'NOT_FOUND', message: '目标账号不存在' });
    }
    if (target.is_default || target.username.trim().toLowerCase() === 'admin' || target.id === actor.id) {
      throw new AccountError({ code: 'CANNOT_DELETE_DEFAULT', message: '不可删除默认管理员账号或当前登录账号' });
    }
    const deletedAt = await this.removeAccountWithTombstone(target);
    return { deleted_username: target.username, deleted_at: deletedAt };
  }

  // ============================================================
  // Login-Screen Dual-Mode Local Password Reset
  // ============================================================

  async resetLocalPassword(
    input: LocalPasswordResetInput,
  ): Promise<{ account: AccountPublicProfile; backup_file?: string }> {
    const uname = String(input.username || '').trim();
    if (!uname) {
      throw new AccountError({ code: 'VALIDATION_ERROR', message: '请选择或输入要重置密码的账号' });
    }
    this.validatePassword(input.new_password);

    const target = this.store.findAccountByUsername(uname);
    if (!target) {
      throw new AccountError({ code: 'NOT_FOUND', message: `本机不存在账号「${uname}」` });
    }

    if (input.mode === 'admin_auth') {
      const admin = this.store.listAccounts().find((a) => isSystemAdmin(a));
      if (!admin) {
        throw new AccountError({ code: 'NOT_FOUND', message: '未找到本机管理员账号，请改用本机紧急重置' });
      }
      const ok = await verifyPassword(input.admin_password || '', admin.password_hash);
      if (!ok) {
        throw new AccountError({ code: 'INVALID_CREDENTIALS', message: '管理员密码不正确，请重试或改用本机紧急重置' });
      }
    } else {
      const phrase = String(input.confirm_phrase || '').trim();
      if (phrase.toUpperCase() !== 'RESET' && phrase.toLowerCase() !== target.username.toLowerCase()) {
        throw new AccountError({
          code: 'VALIDATION_ERROR',
          message: `本机紧急重置需输入确认口令 RESET 或账号名「${target.username}」`,
        });
      }
    }

    const backupFile = await this.onPrePasswordResetBackup?.(target.username);
    const ts = nextMonotonicTimestamp(target.auth_updated_at);
    const nextHash = await hashPassword(input.new_password);
    const fresh = await createAccountKeyBundle(input.new_password);

    this.store.updateAccount(target.id, {
      password_hash: nextHash,
      kdf_salt: fresh.bundle.kdf_salt,
      wrapped_umk: fresh.bundle.wrapped_umk,
      public_key: fresh.bundle.public_key,
      wrapped_private_key: fresh.bundle.wrapped_private_key,
      auth_updated_at: ts,
    });
    if (this.currentAccountId === target.id) {
      this.logout();
    }
    await this.store.persist?.();
    return {
      account: toPublicAccountProfile(this.store.findAccountById(target.id)!),
      backup_file: backupFile,
    };
  }

  /**
   * Clean cross-platform local factory reset ("本机初始化"):
   * Wipes local accounts, tombstones, books, grants, ACL state, and logs out cleanly so
   * desktop/mobile/PWA devices can re-pair or pull fresh cloud accounts after a broken setup or 401 loop.
   */
  async resetLocalState(options: FactoryResetOptions): Promise<FactoryResetResult> {
    const phrase = String(options?.confirmPhrase || '').trim();
    if (phrase.toUpperCase() !== 'RESET' && phrase !== '初始化') {
      throw new AccountError({
        code: 'VALIDATION_ERROR',
        message: '本机初始化需输入确认口令 RESET 或 初始化',
      });
    }

    await options.onBeforeReset?.();

    const clearedAccounts = this.store.listAccounts().length;
    const clearedBooks = this.bookStore ? this.bookStore.listBooks({ includeArchived: true }).length : 0;

    if (this.store.clearAll) {
      this.store.clearAll();
    } else {
      for (const acc of this.store.listAccounts()) {
        this.store.deleteAccount(acc.id);
      }
      for (const t of this.store.listDeletedTombstones()) {
        this.store.removeDeletedTombstone(t.username, t.member_uuid);
      }
    }

    if (this.bookStore) {
      if (this.bookStore.clearAll) {
        this.bookStore.clearAll();
      } else {
        for (const b of this.bookStore.listBooks({ includeArchived: true })) {
          this.bookStore.replaceBookGrants(b.id, []);
          this.bookStore.updateBook(b.id, { is_archived: true, pending_push: false });
        }
        this.bookStore.setArchivedTimestamps({});
        this.bookStore.setUuidAliases({});
      }
    }

    this.logout();
    await this.store.persist?.();
    await this.bookStore?.persist?.();
    await options.onAfterReset?.();

    return {
      cleared_accounts: clearedAccounts,
      cleared_books: clearedBooks,
      reset_at: nextMonotonicTimestamp(),
    };
  }

  // ============================================================
  // Cross-Device Auth Snapshot Export & Convergence (simple-sync-kit compatible)
  // ============================================================

  exportAuthSnapshot(): AccountAuthSnapshot {
    const accounts = this.store.listAccounts();
    const deleted = this.store.listDeletedTombstones();
    let latest = '';
    const members = accounts.map((a) => {
      if (a.auth_updated_at > latest) latest = a.auth_updated_at;
      return {
        member_uuid: a.member_uuid,
        username: a.username,
        display_name: a.display_name,
        name: a.display_name,
        avatar_color: a.avatar_color,
        system_role: a.system_role,
        is_default: a.is_default ? 1 : 0,
        password_hash: a.password_hash,
        kdf_salt: a.kdf_salt,
        wrapped_umk: a.wrapped_umk,
        public_key: a.public_key,
        wrapped_private_key: a.wrapped_private_key,
        auth_updated_at: a.auth_updated_at,
        created_at: a.created_at,
      };
    });
    const deletedMembers = deleted.map((d) => {
      if (d.deleted_at > latest) latest = d.deleted_at;
      return {
        username: d.username,
        member_uuid: d.member_uuid || '',
        entity_uuid: d.member_uuid || '',
        deleted_at: d.deleted_at,
      };
    });
    return {
      schema: 'simple_sync_auth_v2',
      updated_at: latest || new Date().toISOString(),
      members,
      deleted_members: deletedMembers,
    };
  }

  async mergeAuthSnapshot(remote: {
    members?: Array<Record<string, unknown>>;
    deleted_members?: Array<Record<string, unknown>>;
  }): Promise<AccountAuthMergeResult> {
    const res: AccountAuthMergeResult = {
      merged: 0,
      added: 0,
      updated: 0,
      deleted: 0,
      activeKeyBundleChanged: false,
      activeAccountDeleted: false,
    };
    if (!remote || typeof remote !== 'object') return res;

    // 1. Merge deleted tombstones first
    const deletedMap = new Map<string, string>();
    for (const d of this.store.listDeletedTombstones()) {
      if (d.username) deletedMap.set(d.username.trim().toLowerCase(), d.deleted_at);
      if (d.member_uuid) deletedMap.set(`uuid:${d.member_uuid}`, d.deleted_at);
    }
    for (const rd of remote.deleted_members || []) {
      const uname = String(rd?.username || '').trim().toLowerCase();
      const muuid = String(rd?.member_uuid ?? rd?.entity_uuid ?? '').trim();
      const delAt = String(rd?.deleted_at || '').trim();
      if (!delAt || (!uname && !muuid)) continue;

      this.store.upsertDeletedTombstone({ username: uname, member_uuid: muuid || undefined, deleted_at: delAt });
      if (uname && delAt > (deletedMap.get(uname) || '')) deletedMap.set(uname, delAt);
      if (muuid && delAt > (deletedMap.get(`uuid:${muuid}`) || '')) deletedMap.set(`uuid:${muuid}`, delAt);

      const local =
        (muuid ? this.store.findAccountByUuid(muuid) : null) ??
        (uname ? this.store.findAccountByUsername(uname) : null);
      if (local && !local.is_default && local.username.toLowerCase() !== 'admin' && delAt >= local.auth_updated_at) {
        this.store.deleteAccount(local.id);
        this.bookStore?.removeAllGrantsForAccount(local.id);
        if (this.currentAccountId === local.id) {
          this.logout();
          res.activeAccountDeleted = true;
        }
        res.deleted++;
        res.merged++;
      }
    }

    // 2. Merge member records with LWW on auth_updated_at
    for (const rm of remote.members || []) {
      const uname = String(rm?.username || '').trim();
      const unameLower = uname.toLowerCase();
      const muuid = String(rm?.member_uuid || '').trim();
      const rTs = String(rm?.auth_updated_at ?? rm?.updated_at ?? '').trim();
      if (!uname) continue;

      // Respect newer tombstone unless member was re-registered strictly after deletion
      const tombTs = Math.max(
        0,
        Date.parse((deletedMap.get(unameLower) || '').replace(' ', 'T')) || 0,
        Date.parse((muuid ? deletedMap.get(`uuid:${muuid}`) || '' : '').replace(' ', 'T')) || 0,
      );
      const rMs = Date.parse(rTs.replace(' ', 'T')) || 0;
      const tombStr =
        (deletedMap.get(unameLower) || '') > (muuid ? deletedMap.get(`uuid:${muuid}`) || '' : '')
          ? deletedMap.get(unameLower) || ''
          : muuid
            ? deletedMap.get(`uuid:${muuid}`) || ''
            : '';
      if (tombStr && (!rTs || rTs <= tombStr) && tombTs >= rMs) {
        continue;
      }
      if (tombStr && rTs > tombStr) {
        this.store.removeDeletedTombstone(unameLower, muuid || undefined);
      }

      const local = (muuid ? this.store.findAccountByUuid(muuid) : null) ?? this.store.findAccountByUsername(uname);
      const displayName = String(rm.display_name ?? rm.name ?? uname).trim() || uname;
      const avatarColor = String(rm.avatar_color || '#0EA5E9');
      const systemRole: SystemRole =
        rm.system_role === 'admin' || Number(rm.is_default) === 1 || unameLower === 'admin' ? 'admin' : 'member';
      const isDefault = Number(rm.is_default) === 1 || unameLower === 'admin';
      const passwordHash = String(rm.password_hash || '');
      const kdfSalt = String(rm.kdf_salt || '');
      const wrappedUmk = String(rm.wrapped_umk || '');
      const publicKey = String(rm.public_key || '');
      const wrappedPriv = String(rm.wrapped_private_key || '');

      if (!local) {
        const nowTs = rTs || nextMonotonicTimestamp();
        const rec: AccountRecord = {
          id: generateUuid(),
          member_uuid: muuid || generateUuid(),
          username: uname,
          display_name: displayName,
          avatar_color: avatarColor,
          system_role: systemRole,
          is_default: isDefault,
          password_hash: passwordHash,
          kdf_salt: kdfSalt,
          wrapped_umk: wrappedUmk,
          public_key: publicKey,
          wrapped_private_key: wrappedPriv,
          auth_updated_at: nowTs,
          created_at: String(rm.created_at || nowTs),
        };
        this.store.insertAccount(rec);
        res.added++;
        res.merged++;
      } else {
        const shouldUpgradeMissingKey = (!local.wrapped_umk && Boolean(wrappedUmk)) || (!local.public_key && Boolean(publicKey));
        const remoteNewer = Boolean(rTs && (!local.auth_updated_at || rTs > local.auth_updated_at));
        if (remoteNewer || shouldUpgradeMissingKey) {
          if (
            this.currentAccountId === local.id &&
            wrappedUmk &&
            local.wrapped_umk &&
            wrappedUmk !== local.wrapped_umk
          ) {
            res.activeKeyBundleChanged = true;
          }
          this.store.updateAccount(local.id, {
            member_uuid: muuid || local.member_uuid,
            username: uname,
            display_name: displayName,
            avatar_color: avatarColor,
            system_role: local.is_default ? 'admin' : systemRole,
            password_hash: passwordHash || local.password_hash,
            kdf_salt: kdfSalt || local.kdf_salt,
            wrapped_umk: wrappedUmk || local.wrapped_umk,
            public_key: publicKey || local.public_key,
            wrapped_private_key: wrappedPriv || local.wrapped_private_key,
            auth_updated_at: rTs || local.auth_updated_at,
          });
          res.updated++;
          res.merged++;
        }
      }
    }

    if (res.merged > 0) {
      await this.store.persist?.();
    }
    return res;
  }

  // ============================================================
  // Internal Helpers
  // ============================================================

  private validatePassword(password: string): void {
    if (!password || password.length < this.minPasswordLength) {
      throw new AccountError({
        code: 'VALIDATION_ERROR',
        message: `密码长度不能少于 ${this.minPasswordLength} 位`,
      });
    }
  }

  private async createAccountInternal(input: RegisterAccountInput): Promise<AccountRecord> {
    const uname = String(input.username || '').trim();
    if (uname.length < 2) {
      throw new AccountError({ code: 'VALIDATION_ERROR', message: '登录账号至少需要 2 个字符' });
    }
    this.validatePassword(input.password);
    if (this.store.findAccountByUsername(uname)) {
      throw new AccountError({ code: 'CONFLICT', message: `账号「${uname}」已存在` });
    }

    const ts = nextMonotonicTimestamp();
    const passwordHash = await hashPassword(input.password);
    const { bundle } = await createAccountKeyBundle(input.password);
    const isDefault = Boolean(input.is_default) || uname.toLowerCase() === 'admin';
    const record: AccountRecord = {
      id: generateUuid(),
      member_uuid: generateUuid(),
      username: uname,
      display_name: String(input.display_name || '').trim() || uname,
      avatar_color: input.avatar_color || '#0EA5E9',
      system_role: isDefault ? 'admin' : input.system_role ?? 'member',
      is_default: isDefault,
      password_hash: passwordHash,
      kdf_salt: bundle.kdf_salt,
      wrapped_umk: bundle.wrapped_umk,
      public_key: bundle.public_key,
      wrapped_private_key: bundle.wrapped_private_key,
      auth_updated_at: ts,
      created_at: ts,
    };

    this.store.removeDeletedTombstone(uname, record.member_uuid);
    this.store.insertAccount(record);
    await this.onAccountCreated?.(record);
    await this.store.persist?.();
    return record;
  }

  private async removeAccountWithTombstone(target: AccountRecord): Promise<string> {
    const ts = nextMonotonicTimestamp(target.auth_updated_at);
    this.store.upsertDeletedTombstone({
      username: target.username.trim().toLowerCase(),
      member_uuid: target.member_uuid,
      deleted_at: ts,
    });
    if (this.bookStore) {
      for (const b of this.bookStore.listBooks()) {
        if (b.owner_account_id === target.id && b.visibility === 'private') {
          this.bookStore.updateBook(b.id, { is_archived: true, updated_at: ts, pending_push: true });
        }
      }
      this.bookStore.removeAllGrantsForAccount(target.id);
      await this.bookStore.persist?.();
    }
    this.store.deleteAccount(target.id);
    await this.store.persist?.();
    return ts;
  }
}
