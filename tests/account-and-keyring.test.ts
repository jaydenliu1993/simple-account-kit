import { describe, expect, it, vi } from 'vitest';
import {
  AccountError,
  AccountManager,
  MemoryAccountStore,
  MemoryBookStore,
  canonicalAuthSnapshotHash,
  legacyJianzhangMobileHash,
  unlockAccountKeyring,
  verifyPassword,
} from '@simple-account-kit/core';

describe('AccountManager & Keyring lifecycle', () => {
  it('bootstraps admin, registers/logs in members, and performs lossless password change preserving UMK & RSA key', async () => {
    const store = new MemoryAccountStore();
    const bookStore = new MemoryBookStore();
    const mgr = new AccountManager({ store, bookStore });

    const admin = await mgr.ensureDefaultAdmin({ password: 'AdminPass#1' });
    expect(admin.username).toBe('admin');
    expect(admin.system_role).toBe('admin');

    const { account: alice, keyring: kr1 } = await mgr.register({
      username: 'alice',
      password: 'AlicePass#1',
      display_name: 'Alice',
    });
    expect(alice.username).toBe('alice');
    expect(kr1?.umkB64).toBeTruthy();
    expect(kr1?.privateKey).toBeDefined();
    expect(kr1?.publicKeyB64).toBeTruthy();

    // Lossless password change MUST preserve the exact same UMK and RSA public/private keypair
    await mgr.changePassword('AlicePass#1', 'AliceNew#2');
    const updatedRec = store.findAccountByUsername('alice')!;
    const kr2 = await unlockAccountKeyring({
      accountId: updatedRec.id,
      username: updatedRec.username,
      password: 'AliceNew#2',
      bundle: {
        kdf_salt: updatedRec.kdf_salt,
        wrapped_umk: updatedRec.wrapped_umk,
        public_key: updatedRec.public_key,
        wrapped_private_key: updatedRec.wrapped_private_key,
      },
    });
    expect(kr2.umkB64).toBe(kr1!.umkB64);
    expect(kr2.publicKeyB64).toBe(kr1!.publicKeyB64);
    expect(kr2.privateKeyPkcs8B64).toBe(kr1!.privateKeyPkcs8B64);

    // Old password rejected, new password accepted
    mgr.logout();
    await expect(mgr.login('alice', 'AlicePass#1')).rejects.toThrow(AccountError);
    const relog = await mgr.login('alice', 'AliceNew#2');
    expect(relog.keyring.umkB64).toBe(kr1!.umkB64);
  });

  it('transparently authenticates and auto-upgrades legacy SimpleLedger msha: weak password hashes on login', async () => {
    const store = new MemoryAccountStore();
    store.insertAccount({
      id: 'legacy-1',
      member_uuid: 'uuid-legacy-1',
      username: 'liuzhe',
      display_name: '刘喆',
      avatar_color: '#0EA5E9',
      system_role: 'member',
      is_default: false,
      password_hash: legacyJianzhangMobileHash('123456'),
      kdf_salt: '',
      wrapped_umk: '',
      public_key: '',
      wrapped_private_key: '',
      auth_updated_at: '2025-01-01 00:00:00.000',
      created_at: '2025-01-01 00:00:00.000',
    });

    const mgr = new AccountManager({ store });
    const res = await mgr.login('liuzhe', '123456');
    expect(res.upgradedLegacyHash).toBe(true);
    expect(res.keyring.umkB64).toBeTruthy();

    const upgraded = store.findAccountByUsername('liuzhe')!;
    expect(upgraded.password_hash.startsWith('pbkdf2_sha256$')).toBe(true);
    expect(await verifyPassword('123456', upgraded.password_hash)).toBe(true);
  });

  it('supports admin console (create/update/reset/delete), RBAC blocking for non-admins, and dual-mode login-screen local reset', async () => {
    const store = new MemoryAccountStore();
    const backups: string[] = [];
    const mgr = new AccountManager({
      store,
      onPrePasswordResetBackup: (u) => {
        backups.push(u);
        return `/backups/pre_${u}.sqlite.gz`;
      },
    });
    await mgr.ensureDefaultAdmin({ password: 'AdminPass#1' });
    await mgr.login('admin', 'AdminPass#1');

    const bob = await mgr.adminCreateAccount({ username: 'bob', password: 'BobPass#1', display_name: 'Bob' });
    expect(bob.system_role).toBe('member');

    // Admin resets bob's password with pre-reset backup hook
    const upd = await mgr.adminUpdateAccount({ account_id: bob.id, display_name: 'Bob Updated', new_password: 'BobReset#2' });
    expect(upd.account.display_name).toBe('Bob Updated');
    expect(upd.backup_file).toBe('/backups/pre_bob.sqlite.gz');

    // Non-admin CANNOT invoke admin console operations
    await mgr.login('bob', 'BobReset#2');
    await expect(mgr.adminCreateAccount({ username: 'charlie', password: 'CharPass#1' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    // Dual-mode login-screen reset: admin_auth + local_emergency
    mgr.logout();
    const r1 = await mgr.resetLocalPassword({
      username: 'bob',
      new_password: 'BobAdminAuth#3',
      mode: 'admin_auth',
      admin_password: 'AdminPass#1',
    });
    expect(r1.account.username).toBe('bob');

    const r2 = await mgr.resetLocalPassword({
      username: 'bob',
      new_password: 'BobEmergency#4',
      mode: 'local_emergency',
      confirm_phrase: 'RESET',
    });
    expect(r2.account.username).toBe('bob');
    expect(backups.length).toBe(3);

    const loginBob = await mgr.login('bob', 'BobEmergency#4');
    expect(loginBob.account.username).toBe('bob');

    // Self-service account deletion writes tombstone and blocks deleting admin
    const del = await mgr.deleteSelfAccount('BobEmergency#4');
    expect(del.deleted_username).toBe('bob');
    expect(store.findAccountByUsername('bob')).toBeNull();
    expect(store.listDeletedTombstones().some((t) => t.username === 'bob')).toBe(true);

    await mgr.login('admin', 'AdminPass#1');
    await expect(mgr.deleteSelfAccount('AdminPass#1')).rejects.toMatchObject({ code: 'CANNOT_DELETE_DEFAULT' });
  });

  it('converges AuthSnapshots across devices with LWW, tombstones, re-registration, and wrapped_umk change detection', async () => {
    const devA = new AccountManager({ store: new MemoryAccountStore() });
    const devB = new AccountManager({ store: new MemoryAccountStore() });

    await devA.ensureDefaultAdmin({ password: 'AdminPass#1' });
    await devA.login('admin', 'AdminPass#1');
    const wife = await devA.adminCreateAccount({ username: 'wife', password: 'WifePass#1', display_name: 'Wife' });

    // Device B pulls snapshot before login & logs in as wife
    const snap1 = devA.exportAuthSnapshot();
    const m1 = await devB.mergeAuthSnapshot(snap1);
    expect(m1.added).toBe(2);
    expect(await canonicalAuthSnapshotHash(snap1)).toBe(await canonicalAuthSnapshotHash(devB.exportAuthSnapshot()));
    await devB.login('wife', 'WifePass#1');

    // Device A resets wife's password -> Device B detects activeKeyBundleChanged
    await devA.adminUpdateAccount({ account_id: wife.id, new_password: 'WifeNewPass#2' });
    const m2 = await devB.mergeAuthSnapshot(devA.exportAuthSnapshot());
    expect(m2.updated).toBe(1);
    expect(m2.activeKeyBundleChanged).toBe(true);

    // Device A deletes wife -> Device B detects activeAccountDeleted and logs wife out
    await devA.adminDeleteAccount(wife.id);
    const m3 = await devB.mergeAuthSnapshot(devA.exportAuthSnapshot());
    expect(m3.deleted).toBe(1);
    expect(m3.activeAccountDeleted).toBe(true);
    expect(devB.getCurrentUsername()).toBeNull();

    // Device A re-registers wife strictly after deletion -> tombstone cleared on Device B
    await devA.adminCreateAccount({ username: 'wife', password: 'WifeReborn#3', display_name: 'Wife Reborn' });
    const m4 = await devB.mergeAuthSnapshot(devA.exportAuthSnapshot());
    expect(m4.added).toBe(1);
    const relog = await devB.login('wife', 'WifeReborn#3');
    expect(relog.account.display_name).toBe('Wife Reborn');
  });

  it('guarantees idempotent AuthSnapshot merges with zero case-variant duplicates and supports clean resetLocalState', async () => {
    const store = new MemoryAccountStore();
    const bookStore = new MemoryBookStore();
    const mgr = new AccountManager({ store, bookStore });
    await mgr.ensureDefaultAdmin({ password: 'AdminPass#1' });
    await mgr.login('admin', 'AdminPass#1');
    await mgr.adminCreateAccount({ username: 'liuzhe', password: 'Pass#123' });

    // Case-insensitive duplicate registration MUST be rejected
    await expect(mgr.register({ username: 'LIUZHE', password: 'Pass#456' })).rejects.toMatchObject({ code: 'CONFLICT' });

    // Snapshot with duplicate case-variant entries collapses cleanly into ONE account (latest timestamp wins)
    const messySnapshot = {
      members: [
        {
          member_uuid: 'uuid-c1',
          username: 'carol',
          display_name: 'Carol Old',
          password_hash: 'h1',
          auth_updated_at: '2026-01-01 10:00:00.000',
        },
        {
          member_uuid: 'uuid-c1',
          username: 'CAROL',
          display_name: 'Carol New',
          password_hash: 'h2',
          auth_updated_at: '2026-01-02 10:00:00.000',
        },
      ],
      deleted_members: [],
    };
    const m1 = await mgr.mergeAuthSnapshot(messySnapshot);
    expect(m1.added).toBe(1);
    expect(m1.updated).toBe(1);
    expect(store.listAccounts().filter((a) => a.username.toLowerCase() === 'carol')).toHaveLength(1);
    expect(store.findAccountByUsername('carol')?.display_name).toBe('Carol New');

    // Re-applying exact same snapshot is strictly 0-op idempotent
    const m2 = await mgr.mergeAuthSnapshot(messySnapshot);
    expect(m2.merged).toBe(0);
    expect(m2.added).toBe(0);
    expect(m2.updated).toBe(0);

    // resetLocalState rejects wrong confirmation phrase
    await expect(mgr.resetLocalState({ confirmPhrase: 'nope' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    // resetLocalState executes hooks, wipes stores, and logs out cleanly
    const order: string[] = [];
    const resetRes = await mgr.resetLocalState({
      confirmPhrase: '初始化',
      onBeforeReset: () => {
        order.push('before');
      },
      onAfterReset: () => {
        order.push('after');
      },
    });
    expect(order).toEqual(['before', 'after']);
    expect(resetRes.cleared_accounts).toBe(3);
    expect(store.listAccounts()).toHaveLength(0);
    expect(mgr.getCurrentAccountId()).toBeNull();
  });
});
