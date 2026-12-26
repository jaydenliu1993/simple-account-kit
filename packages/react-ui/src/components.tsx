/**
 * simple-account-kit/react-ui — Commercial-Grade Themeable Components:
 *   - LoginPanel (delete-safe username input, pre-login cloud pull, dual-mode local reset)
 *   - BookSharingModal (private <-> shared conversion + per-member editor/viewer matrix)
 *   - BookTransferModal (ownership transfer + keepOldOwnerRole selector)
 *   - AccountAdminPanel (admin all-accounts console)
 */
import { useEffect, useState } from 'react';
import type {
  AccountPublicProfile,
  BookSharingGrantInput,
  BookTransferOptions,
  BookVisibility,
  BookWithAccess,
  SystemRole,
} from '@simple-account-kit/core';
import {
  useAccountSession,
  useBookSharingDraft,
  useBookTransferDraft,
  type AccountAdminActions,
  type AccountSessionActions,
} from '@simple-account-kit/react-headless';
import { injectSimpleAccountStyles } from './styles';

export type AccountUiTheme = 'light' | 'dark' | 'auto';

// ============================================================
// 1. LoginPanel (never bounces cleared username back to "admin"!)
// ============================================================

export interface LoginPanelProps extends AccountSessionActions {
  appName: string;
  initialUsername?: string;
  allowRegister?: boolean;
  theme?: AccountUiTheme;
  disableAutoStyles?: boolean;
}

export function LoginPanel(props: LoginPanelProps) {
  const { appName, initialUsername = '', allowRegister = true, theme, disableAutoStyles } = props;
  const session = useAccountSession(props);
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [resetMode, setResetMode] = useState<'admin_auth' | 'local_emergency'>('admin_auth');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');

  useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);

  const themeAttr = theme && theme !== 'auto' ? theme : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      await session.login(username, password);
    } else if (mode === 'register') {
      await session.register({ username, password, display_name: displayName || undefined });
    } else {
      const res = await session.resetLocalPassword({
        username,
        new_password: password,
        mode: resetMode,
        admin_password: adminPassword || undefined,
        confirm_phrase: confirmPhrase || undefined,
      });
      if (res.ok) {
        setPassword('');
        setMode('login');
      }
    }
  };

  return (
    <div className="sak-root" data-sak-theme={themeAttr}>
      <form className="sak-card" onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <h2 className="sak-title">{appName}</h2>
          <p className="sak-muted">
            {mode === 'login' ? '登录本地账号' : mode === 'register' ? '注册新成员账号' : '本机密码重置（保留全部本地数据）'}
          </p>
        </div>

        {session.error ? (
          <div className="sak-alert" data-tone="danger" role="alert">
            {session.error}
          </div>
        ) : null}
        {session.notice ? (
          <div className="sak-alert" role="status">
            {session.notice}
          </div>
        ) : null}

        <label className="sak-field">
          登录账号
          <input
            className="sak-input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="输入账号名"
            autoComplete="username"
          />
        </label>

        {mode === 'register' ? (
          <label className="sak-field">
            显示昵称
            <input
              className="sak-input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="可选，默认同账号名"
            />
          </label>
        ) : null}

        <label className="sak-field">
          {mode === 'reset' ? '新密码（至少 6 位）' : '密码'}
          <input
            className="sak-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="请输入密码"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>

        {mode === 'reset' ? (
          <>
            <label className="sak-field">
              重置方式
              <select
                className="sak-select"
                value={resetMode}
                onChange={(e) => setResetMode(e.target.value as 'admin_auth' | 'local_emergency')}
              >
                <option value="admin_auth">管理员密码验证重置</option>
                <option value="local_emergency">本机紧急重置（自动备份）</option>
              </select>
            </label>
            {resetMode === 'admin_auth' ? (
              <label className="sak-field">
                管理员密码
                <input
                  className="sak-input"
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                />
              </label>
            ) : (
              <label className="sak-field">
                确认口令（输入 RESET 或目标账号名）
                <input
                  className="sak-input"
                  value={confirmPhrase}
                  onChange={(e) => setConfirmPhrase(e.target.value)}
                  placeholder="RESET"
                />
              </label>
            )}
          </>
        ) : null}

        <div className="sak-row">
          <button type="submit" className="sak-btn" data-variant="primary" disabled={session.busy}>
            {session.busy ? '处理中…' : mode === 'login' ? '登录' : mode === 'register' ? '注册并登录' : '确认重置密码'}
          </button>
          {props.pullCloudAccounts && mode === 'login' ? (
            <button type="button" className="sak-btn" disabled={session.busy} onClick={() => void session.pullCloudAccounts()}>
              从云端拉取账号
            </button>
          ) : null}
        </div>

        <div className="sak-row">
          {allowRegister && mode !== 'register' ? (
            <button type="button" className="sak-btn" onClick={() => setMode('register')}>
              注册新账号
            </button>
          ) : null}
          {props.resetLocalPassword && mode !== 'reset' ? (
            <button type="button" className="sak-btn" onClick={() => setMode('reset')}>
              忘记密码 / 本机重置
            </button>
          ) : null}
          {mode !== 'login' ? (
            <button type="button" className="sak-btn" onClick={() => setMode('login')}>
              返回登录
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}

// ============================================================
// 2. BookSharingModal (Private <-> Shared + RBAC Grants)
// ============================================================

export interface BookSharingModalProps {
  book: BookWithAccess;
  accounts: readonly AccountPublicProfile[];
  onSave: (bookId: string, visibility: BookVisibility, grants: BookSharingGrantInput[]) => Promise<void> | void;
  onClose: () => void;
  theme?: AccountUiTheme;
  disableAutoStyles?: boolean;
}

export function BookSharingModal({ book, accounts, onSave, onClose, theme, disableAutoStyles }: BookSharingModalProps) {
  const draft = useBookSharingDraft({ book, accounts, onSave });

  useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);

  const themeAttr = theme && theme !== 'auto' ? theme : undefined;

  return (
    <div className="sak-root sak-backdrop" data-sak-theme={themeAttr} role="dialog" aria-modal="true" aria-label="账本共享与权限">
      <div className="sak-card sak-dialog">
        <div className="sak-row">
          <h3 className="sak-title">共享与权限：{book.name}</h3>
          <button type="button" className="sak-btn" onClick={onClose}>
            关闭
          </button>
        </div>

        <label className="sak-field">
          可见范围
          <select
            className="sak-select"
            value={draft.visibility}
            onChange={(e) => draft.setVisibility(e.target.value as BookVisibility)}
          >
            <option value="private">仅所有者私有（自动轮换密钥并撤销共享）</option>
            <option value="shared">共享协作（按成员授权编辑或只读）</option>
          </select>
        </label>

        {draft.visibility === 'shared' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {draft.candidates.length === 0 ? (
              <p className="sak-muted">暂无其他家庭/团队账号可授权。</p>
            ) : (
              draft.candidates.map((acc) => (
                <div key={acc.id} className="sak-row">
                  <span>
                    {acc.display_name} (@{acc.username})
                  </span>
                  <select
                    className="sak-select"
                    aria-label={`${acc.username} 权限`}
                    value={draft.roles[acc.id] ?? 'none'}
                    onChange={(e) => draft.setMemberRole(acc.id, e.target.value as 'none' | 'editor' | 'viewer')}
                  >
                    <option value="none">不共享</option>
                    <option value="editor">可编辑</option>
                    <option value="viewer">仅查看</option>
                  </select>
                </div>
              ))
            )}
          </div>
        ) : null}

        <p className="sak-muted">保存后将自动轮换账本共享加密密钥，被移除成员无法解密后续新增分片。</p>

        <div className="sak-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="sak-btn" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="sak-btn"
            data-variant="primary"
            disabled={draft.saving}
            onClick={() => void draft.save().then(onClose)}
          >
            {draft.saving ? '保存中…' : '保存权限'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 3. BookTransferModal (Ownership Transfer)
// ============================================================

export interface BookTransferModalProps {
  book: BookWithAccess;
  accounts: readonly AccountPublicProfile[];
  onTransfer: (bookId: string, newOwnerId: string, options: BookTransferOptions) => Promise<void> | void;
  onClose: () => void;
  theme?: AccountUiTheme;
  disableAutoStyles?: boolean;
}

export function BookTransferModal({ book, accounts, onTransfer, onClose, theme, disableAutoStyles }: BookTransferModalProps) {
  const draft = useBookTransferDraft({ book, accounts, onTransfer });

  useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);

  const themeAttr = theme && theme !== 'auto' ? theme : undefined;

  return (
    <div className="sak-root sak-backdrop" data-sak-theme={themeAttr} role="dialog" aria-modal="true" aria-label="转移账本所有权">
      <div className="sak-card sak-dialog">
        <div className="sak-row">
          <h3 className="sak-title">转移所有权：{book.name}</h3>
          <button type="button" className="sak-btn" onClick={onClose}>
            关闭
          </button>
        </div>

        <label className="sak-field">
          新所有者账号
          <select
            className="sak-select"
            value={draft.targetAccountId}
            onChange={(e) => draft.setTargetAccountId(e.target.value)}
          >
            {draft.candidates.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.display_name} (@{acc.username})
              </option>
            ))}
          </select>
        </label>

        <label className="sak-field">
          转移后原所有者保留权限
          <select
            className="sak-select"
            value={draft.keepOldOwnerRole}
            onChange={(e) => draft.setKeepOldOwnerRole(e.target.value as 'editor' | 'viewer' | 'none')}
          >
            <option value="editor">保留为协作者（可编辑）</option>
            <option value="viewer">保留为只读成员</option>
            <option value="none">完全移交（不再保留访问权）</option>
          </select>
        </label>

        <p className="sak-muted">转移将自动轮换共享密钥并用新所有者公钥封装信封，确保新所有者多端同步可直接解密。</p>

        <div className="sak-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="sak-btn" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="sak-btn"
            data-variant="primary"
            disabled={draft.saving || !draft.targetAccountId}
            onClick={() => void draft.submit().then(onClose)}
          >
            {draft.saving ? '转移中…' : '确认转移'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 4. AccountAdminPanel (Admin All-Accounts Console)
// ============================================================

export interface AccountAdminPanelProps extends AccountAdminActions {
  accounts: readonly AccountPublicProfile[];
  currentAccountId: string;
  theme?: AccountUiTheme;
  disableAutoStyles?: boolean;
}

export function AccountAdminPanel({
  accounts,
  currentAccountId,
  createAccount,
  updateAccount,
  deleteAccount,
  theme,
  disableAutoStyles,
}: AccountAdminPanelProps) {
  const [newUsername, setNewUsername] = useState('');
  const [newDisplay, setNewDisplay] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<SystemRole>('member');
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);

  const themeAttr = theme && theme !== 'auto' ? theme : undefined;

  return (
    <div className="sak-root sak-card" data-sak-theme={themeAttr}>
      <h3 className="sak-title">管理员账号总控</h3>
      {status ? (
        <div className="sak-alert" role="status">
          {status}
        </div>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {accounts.map((acc) => (
          <div key={acc.id} className="sak-row" style={{ borderBottom: '1px solid var(--sak-border)', paddingBottom: 8 }}>
            <div>
              <strong>{acc.display_name}</strong> <span className="sak-muted">@{acc.username} · {acc.system_role}</span>
            </div>
            <div className="sak-row">
              <button
                type="button"
                className="sak-btn"
                onClick={async () => {
                  const res = await updateAccount({ account_id: acc.id, display_name: acc.display_name });
                  setStatus(res.message || '已刷新账号');
                }}
              >
                刷新
              </button>
              {!acc.is_default && acc.id !== currentAccountId ? (
                <button
                  type="button"
                  className="sak-btn"
                  data-variant="danger"
                  onClick={async () => {
                    const res = await deleteAccount(acc.id);
                    setStatus(res.message || '已删除账号');
                  }}
                >
                  删除
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <div className="sak-row">
        <input className="sak-input" placeholder="新账号名" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} />
        <input className="sak-input" placeholder="显示名称" value={newDisplay} onChange={(e) => setNewDisplay(e.target.value)} />
        <input className="sak-input" type="password" placeholder="初始密码(>=6位)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        <select className="sak-select" value={newRole} onChange={(e) => setNewRole(e.target.value as SystemRole)}>
          <option value="member">普通成员</option>
          <option value="admin">管理员</option>
        </select>
        <button
          type="button"
          className="sak-btn"
          data-variant="primary"
          onClick={async () => {
            const res = await createAccount({
              username: newUsername,
              password: newPassword,
              display_name: newDisplay || undefined,
              system_role: newRole,
            });
            setStatus(res.message || (res.ok ? '已创建' : '创建失败'));
            if (res.ok) {
              setNewUsername('');
              setNewDisplay('');
              setNewPassword('');
            }
          }}
        >
          新增账号
        </button>
      </div>
    </div>
  );
}
