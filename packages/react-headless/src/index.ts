/**
 * simple-account-kit/react-headless — Framework-Agnostic React Hooks
 * for Multi-Account Session, Admin Console, Book Sharing & Ownership Transfer.
 */
import { useCallback, useMemo, useState } from 'react';
import type {
  AccountPublicProfile,
  BookSharingGrantInput,
  BookTransferOptions,
  BookVisibility,
  BookWithAccess,
  LocalPasswordResetInput,
  SystemRole,
} from '@simple-account-kit/core';

export interface AccountSessionActions {
  login(username: string, password: string): Promise<{ ok: boolean; message?: string }>;
  register?(input: { username: string; password: string; display_name?: string }): Promise<{ ok: boolean; message?: string }>;
  logout(): Promise<void> | void;
  pullCloudAccounts?(): Promise<{ ok: boolean; message?: string; merged?: number }>;
  resetLocalPassword?(input: LocalPasswordResetInput): Promise<{ ok: boolean; message?: string }>;
  resetLocalState?(confirmPhrase: string): Promise<{ ok: boolean; message?: string }>;
}

export function useAccountSession(actions: AccountSessionActions) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const login = useCallback(
    async (username: string, password: string) => {
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const res = await actions.login(username, password);
        if (!res.ok) setError(res.message || '登录失败');
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions],
  );

  const register = useCallback(
    async (input: { username: string; password: string; display_name?: string }) => {
      if (!actions.register) return { ok: false, message: '未启用注册功能' };
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const res = await actions.register(input);
        if (!res.ok) setError(res.message || '注册失败');
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions],
  );

  const pullCloudAccounts = useCallback(async () => {
    if (!actions.pullCloudAccounts) return { ok: false, message: '未配置云端拉取' };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await actions.pullCloudAccounts();
      if (res.ok) setNotice(res.message || `已同步云端账号（更新 ${res.merged ?? 0} 个）`);
      else setError(res.message || '拉取云端账号失败');
      return res;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      return { ok: false, message: msg };
    } finally {
      setBusy(false);
    }
  }, [actions]);

  const resetLocalPassword = useCallback(
    async (input: LocalPasswordResetInput) => {
      if (!actions.resetLocalPassword) return { ok: false, message: '未启用本机密码重置' };
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const res = await actions.resetLocalPassword(input);
        if (res.ok) setNotice(res.message || '密码已重置');
        else setError(res.message || '重置失败');
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions],
  );

  const resetLocalState = useCallback(
    async (confirmPhrase: string) => {
      if (!actions.resetLocalState) return { ok: false, message: '未启用本机初始化' };
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const res = await actions.resetLocalState(confirmPhrase);
        if (res.ok) setNotice(res.message || '本机状态已初始化');
        else setError(res.message || '初始化失败');
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions],
  );

  return {
    busy,
    error,
    notice,
    setError,
    setNotice,
    login,
    register,
    logout: actions.logout,
    pullCloudAccounts,
    resetLocalPassword,
    resetLocalState,
  };
}

export interface BookSharingDraftOptions {
  book: BookWithAccess;
  accounts: readonly AccountPublicProfile[];
  onSave: (bookId: string, visibility: BookVisibility, grants: BookSharingGrantInput[]) => Promise<void> | void;
}

export function useBookSharingDraft({ book, accounts, onSave }: BookSharingDraftOptions) {
  const [visibility, setVisibility] = useState<BookVisibility>(book.visibility);
  const [roles, setRoles] = useState<Record<string, 'none' | 'editor' | 'viewer'>>(() => {
    const initial: Record<string, 'none' | 'editor' | 'viewer'> = {};
    for (const acc of accounts) {
      if (acc.id === book.owner_account_id) continue;
      const hit = book.shared_members.find((m) => m.account_id === acc.id);
      initial[acc.id] = hit && hit.role !== 'owner' ? hit.role : 'none';
    }
    return initial;
  });
  const [saving, setSaving] = useState(false);

  const candidates = useMemo(
    () => accounts.filter((a) => a.id !== book.owner_account_id),
    [accounts, book.owner_account_id],
  );

  const setMemberRole = useCallback((accountId: string, role: 'none' | 'editor' | 'viewer') => {
    setRoles((prev) => ({ ...prev, [accountId]: role }));
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const grants: BookSharingGrantInput[] = [];
      if (visibility === 'shared') {
        for (const [accountId, role] of Object.entries(roles)) {
          if (role === 'editor' || role === 'viewer') grants.push({ account_id: accountId, role });
        }
      }
      await onSave(book.id, visibility, grants);
    } finally {
      setSaving(false);
    }
  }, [book.id, onSave, roles, visibility]);

  return { visibility, setVisibility, roles, setMemberRole, candidates, saving, save };
}

export interface BookTransferDraftOptions {
  book: BookWithAccess;
  accounts: readonly AccountPublicProfile[];
  onTransfer: (bookId: string, newOwnerId: string, options: BookTransferOptions) => Promise<void> | void;
}

export function useBookTransferDraft({ book, accounts, onTransfer }: BookTransferDraftOptions) {
  const candidates = useMemo(
    () => accounts.filter((a) => a.id !== book.owner_account_id),
    [accounts, book.owner_account_id],
  );
  const [targetAccountId, setTargetAccountId] = useState<string>(candidates[0]?.id ?? '');
  const [keepOldOwnerRole, setKeepOldOwnerRole] = useState<'editor' | 'viewer' | 'none'>('editor');
  const [saving, setSaving] = useState(false);

  const submit = useCallback(async () => {
    if (!targetAccountId) return;
    setSaving(true);
    try {
      await onTransfer(book.id, targetAccountId, { keepOldOwnerRole });
    } finally {
      setSaving(false);
    }
  }, [book.id, keepOldOwnerRole, onTransfer, targetAccountId]);

  return { candidates, targetAccountId, setTargetAccountId, keepOldOwnerRole, setKeepOldOwnerRole, saving, submit };
}

export interface AccountAdminActions {
  createAccount(input: { username: string; password: string; display_name?: string; avatar_color?: string; system_role?: SystemRole }): Promise<{ ok: boolean; message?: string }>;
  updateAccount(input: { account_id: string; username?: string; display_name?: string; avatar_color?: string; system_role?: SystemRole; new_password?: string }): Promise<{ ok: boolean; message?: string }>;
  deleteAccount(accountId: string): Promise<{ ok: boolean; message?: string }>;
}

export interface AccountSecurityActions {
  changePassword(oldPassword: string, newPassword: string): Promise<{ ok: boolean; message?: string }>;
  deleteSelfAccount?(confirmPassword: string): Promise<{ ok: boolean; message?: string }>;
  resetLocalState?(confirmPhrase: string): Promise<{ ok: boolean; message?: string }>;
}

export function useAccountSecurity(actions: AccountSecurityActions) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const res = await actions.changePassword(oldPassword, newPassword);
        if (res.ok) setNotice(res.message || '密码修改成功');
        else setError(res.message || '密码修改失败');
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions],
  );

  const deleteSelfAccount = useCallback(
    async (confirmPassword: string) => {
      if (!actions.deleteSelfAccount) return { ok: false, message: '未启用账号注销功能' };
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const res = await actions.deleteSelfAccount(confirmPassword);
        if (res.ok) setNotice(res.message || '账号已注销');
        else setError(res.message || '账号注销失败');
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions],
  );

  const resetLocalState = useCallback(
    async (confirmPhrase: string) => {
      if (!actions.resetLocalState) return { ok: false, message: '未启用本机初始化' };
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const res = await actions.resetLocalState(confirmPhrase);
        if (res.ok) setNotice(res.message || '本机数据已初始化');
        else setError(res.message || '本机初始化失败');
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions],
  );

  return { busy, error, notice, setError, setNotice, changePassword, deleteSelfAccount, resetLocalState };
}
