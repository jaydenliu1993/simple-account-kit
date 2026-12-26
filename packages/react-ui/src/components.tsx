/**
 * simple-account-kit/react-ui — Commercial-Grade Themeable Components:
 *   - LoginPanel (delete-safe username input, pre-login cloud pull, dual-mode local reset & factory reset)
 *   - BookSharingModal (private <-> shared conversion + per-member editor/viewer matrix)
 *   - BookTransferModal (ownership transfer + keepOldOwnerRole selector)
 *   - AccountAdminPanel (full inline member editor: username, display name, avatar color, role, password reset)
 *   - AccountSecurityPanel (self-service password change, commercial account deletion, optional local factory reset)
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
  useAccountSecurity,
  useAccountSession,
  useBookSharingDraft,
  useBookTransferDraft,
  type AccountAdminActions,
  type AccountSecurityActions,
  type AccountSessionActions,
} from '@simple-account-kit/react-headless';
import { injectSimpleAccountStyles } from './styles';

export type AccountUiTheme = 'light' | 'dark' | 'auto';

export const ACCOUNT_AVATAR_SWATCHES = [
  '#0D9488',
  '#0EA5E9',
  '#6366F1',
  '#EC4899',
  '#F59E0B',
  '#10B981',
  '#EF4444',
  '#8B5CF6',
] as const;

// ============================================================
// 1. LoginPanel (never bounces cleared username back to "admin"!)
// ============================================================

export interface LoginPanelProps extends AccountSessionActions {
  appName: string;
  subtitle?: string;
  logoSrc?: string;
  appVersion?: string;
  initialUsername?: string;
  /** Optional local accounts list rendered as one-click quick-select pills (delete-safe: never overwrites user edits). */
  accounts?: readonly AccountPublicProfile[];
  minPasswordLength?: number;
  passwordPlaceholder?: string;
  loginButtonLabel?: string;
  allowRegister?: boolean;
  /** When true (and `pullCloudAccounts` is provided), shows a compact inline refresh-from-cloud action. */
  hasCloudSyncTarget?: boolean;
  /** Single unified cross-device onboarding entry (QR scan / link / local sync folder bootstrap). */
  onOpenDevicePair?: () => void;
  devicePairLabel?: string;
  /** Optional external status message (e.g. set by host right after QR pairing imports accounts). */
  externalNotice?: string;
  footerNote?: string;
  theme?: AccountUiTheme;
  disableAutoStyles?: boolean;
}

export function LoginPanel(props: LoginPanelProps) {
  const {
    appName,
    subtitle,
    logoSrc,
    appVersion,
    initialUsername = '',
    accounts = [],
    minPasswordLength = 6,
    passwordPlaceholder = '请输入密码',
    loginButtonLabel = '登录',
    allowRegister = true,
    hasCloudSyncTarget,
    onOpenDevicePair,
    devicePairLabel = '新设备首次登录？扫码导入配置 / 拉取账号',
    externalNotice,
    footerNote,
    theme,
    disableAutoStyles,
  } = props;
  const session = useAccountSession(props);
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [username, setUsername] = useState(initialUsername);
  const [userTouchedUsername, setUserTouchedUsername] = useState(Boolean(initialUsername));
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [resetMode, setResetMode] = useState<'admin_auth' | 'local_emergency' | 'factory_reset'>('admin_auth');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');

  useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);

  // Populate initial username from accounts ONLY once if user has not manually edited the field
  useEffect(() => {
    if (mode !== 'login' || userTouchedUsername || accounts.length === 0) return;
    const preferred = accounts.find((a) => !a.is_default) || accounts[0];
    if (preferred) {
      setUsername((cur) => (!cur ? preferred.username : cur));
    }
  }, [accounts, mode, userTouchedUsername]);

  const themeAttr = theme && theme !== 'auto' ? theme : undefined;
  const hasRecovery = Boolean(props.resetLocalPassword || props.resetLocalState);
  const showCloudPullInline = Boolean(props.pullCloudAccounts && (hasCloudSyncTarget ?? !onOpenDevicePair));

  const switchMode = (next: 'login' | 'register' | 'reset') => {
    setMode(next);
    session.setError('');
    session.setNotice('');
    setPassword('');
    setConfirmPassword('');
    setAdminPassword('');
    setConfirmPhrase('');
    if (next === 'register') {
      setUserTouchedUsername(true);
      setUsername('');
      setDisplayName('');
    } else if (!username && accounts.length > 0) {
      setUserTouchedUsername(false);
      setUsername(accounts[0].username);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      await session.login(username, password);
    } else if (mode === 'register') {
      if (password.length < minPasswordLength) {
        session.setError(`登录密码至少需要 ${minPasswordLength} 位`);
        return;
      }
      if (password !== confirmPassword) {
        session.setError('两次输入的密码不一致，请核对');
        return;
      }
      await session.register({ username, password, display_name: displayName || undefined });
    } else if (resetMode === 'factory_reset') {
      const res = await session.resetLocalState(confirmPhrase);
      if (res.ok) {
        setPassword('');
        setConfirmPassword('');
        setConfirmPhrase('');
        setMode('login');
      }
    } else {
      if (password.length < minPasswordLength) {
        session.setError(`新密码至少需要 ${minPasswordLength} 位`);
        return;
      }
      if (password !== confirmPassword) {
        session.setError('两次输入的新密码不一致，请核对');
        return;
      }
      const res = await session.resetLocalPassword({
        username,
        new_password: password,
        mode: resetMode,
        admin_password: adminPassword || undefined,
        confirm_phrase: confirmPhrase || undefined,
      });
      if (res.ok) {
        setPassword('');
        setConfirmPassword('');
        setAdminPassword('');
        setConfirmPhrase('');
        setMode('login');
      }
    }
  };

  const noticeText = session.notice || externalNotice || '';

  return (
    <div className="sak-root" data-sak-theme={themeAttr}>
      <form className="sak-card sak-login-card" onSubmit={(e) => void handleSubmit(e)}>
        {/* Brand Header */}
        <div className="sak-brand">
          {logoSrc ? <img src={logoSrc} alt={appName} className="sak-logo" /> : null}
          <h2 className="sak-title">{appName}</h2>
          <p className="sak-muted">
            {subtitle ||
              (mode === 'login'
                ? '登录本地账号'
                : mode === 'register'
                  ? '注册新成员账号'
                  : resetMode === 'factory_reset'
                    ? '本机初始化（清空本机账号与缓存，以便重新配对拉取云端）'
                    : '本机密码重置（保留全部本地数据）')}
          </p>
        </div>

        <div className="sak-login-body">
          {/* Unified Segmented Mode Switcher */}
          {(allowRegister || hasRecovery) ? (
            <div className="sak-tabs" role="tablist" aria-label="账号操作模式">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className="sak-tab"
                onClick={() => switchMode('login')}
              >
                账号登录
              </button>
              {allowRegister ? (
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  className="sak-tab"
                  onClick={() => switchMode('register')}
                >
                  注册新账号
                </button>
              ) : null}
              {hasRecovery ? (
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'reset'}
                  className="sak-tab"
                  onClick={() => switchMode('reset')}
                >
                  忘记 / 重置
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Quick-Select Local Account Chips */}
          {accounts.length > 0 && (mode === 'login' || (mode === 'reset' && resetMode !== 'factory_reset')) ? (
            <div className="sak-field">
              <div className="sak-row">
                <span>{mode === 'login' ? '快速选择已有账号' : '选择要重置密码的账号'}</span>
                {mode === 'login' && showCloudPullInline ? (
                  <button
                    type="button"
                    className="sak-link-btn"
                    disabled={session.busy}
                    onClick={() => void session.pullCloudAccounts()}
                  >
                    从云端拉取账号
                  </button>
                ) : null}
              </div>
              <div className="sak-chips">
                {accounts.map((acc) => {
                  const active = username.trim().toLowerCase() === acc.username.trim().toLowerCase();
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      className="sak-chip"
                      data-active={active ? 'true' : 'false'}
                      onClick={() => {
                        setUserTouchedUsername(true);
                        setUsername(acc.username);
                        session.setError('');
                      }}
                    >
                      <span className="sak-avatar-dot" style={{ background: acc.avatar_color }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {acc.display_name} ({acc.username})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {session.error ? (
            <div className="sak-alert" data-tone="danger" role="alert">
              {session.error}
            </div>
          ) : null}
          {noticeText ? (
            <div className="sak-alert" data-tone="success" role="status">
              {noticeText}
            </div>
          ) : null}

          {mode === 'reset' ? (
            <label className="sak-field">
              重置方式
              <select
                className="sak-select"
                value={resetMode}
                onChange={(e) => {
                  setResetMode(e.target.value as 'admin_auth' | 'local_emergency' | 'factory_reset');
                  session.setError('');
                }}
              >
                <option value="admin_auth">管理员密码验证重置</option>
                <option value="local_emergency">本机紧急重置（自动备份）</option>
                {props.resetLocalState ? <option value="factory_reset">本机初始化（恢复出厂状态）</option> : null}
              </select>
            </label>
          ) : null}

          {!(mode === 'reset' && resetMode === 'factory_reset') ? (
            <label className="sak-field">
              登录账号
              <input
                className="sak-input"
                value={username}
                onChange={(e) => {
                  setUserTouchedUsername(true);
                  setUsername(e.target.value);
                }}
                placeholder="输入账号名"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </label>
          ) : null}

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

          {mode === 'reset' && resetMode === 'admin_auth' ? (
            <label className="sak-field">
              管理员密码
              <input
                className="sak-input"
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="输入管理员当前密码"
              />
            </label>
          ) : null}

          {!(mode === 'reset' && resetMode === 'factory_reset') ? (
            <label className="sak-field">
              {mode === 'reset' ? `新密码（至少 ${minPasswordLength} 位）` : '密码'}
              <div className="sak-row" style={{ flexWrap: 'nowrap' }}>
                <input
                  className="sak-input"
                  style={{ flex: 1 }}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? passwordPlaceholder : `请设置至少 ${minPasswordLength} 位密码`}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button type="button" className="sak-btn" onClick={() => setShowPassword((v) => !v)}>
                  {showPassword ? '隐藏' : '显示'}
                </button>
              </div>
            </label>
          ) : null}

          {mode === 'register' || (mode === 'reset' && resetMode !== 'factory_reset') ? (
            <label className="sak-field">
              {mode === 'reset' ? '确认新密码' : '确认密码'}
              <input
                className="sak-input"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="请再次输入密码以防误输"
                autoComplete="new-password"
              />
            </label>
          ) : null}

          {mode === 'reset' && resetMode !== 'admin_auth' ? (
            <>
              <div className="sak-alert" data-tone={resetMode === 'factory_reset' ? 'danger' : 'warning'}>
                {resetMode === 'factory_reset'
                  ? '本机初始化将清空本机全部账号、账本与缓存（桌面端会自动备份 .db），不会影响已同步至云端网盘的数据。'
                  : '本机紧急重置前会自动备份本地数据库；重置后将生成新密钥并继续保留本地数据。'}
              </div>
              <label className="sak-field">
                {resetMode === 'factory_reset'
                  ? '确认口令（输入 RESET 或 初始化）'
                  : '确认口令（输入 RESET 或目标账号名）'}
                <input
                  className="sak-input"
                  value={confirmPhrase}
                  onChange={(e) => setConfirmPhrase(e.target.value)}
                  placeholder="RESET"
                />
              </label>
            </>
          ) : null}

          {/* Primary Submit CTA */}
          <button
            type="submit"
            className="sak-btn"
            data-full="true"
            data-variant={mode === 'reset' && resetMode === 'factory_reset' ? 'danger-solid' : 'primary'}
            disabled={session.busy}
          >
            {session.busy
              ? '处理中…'
              : mode === 'login'
                ? loginButtonLabel
                : mode === 'register'
                  ? '注册并登录'
                  : resetMode === 'factory_reset'
                    ? '确认本机初始化'
                    : '确认重置密码'}
          </button>

          {/* Converged Single New-Device Onboarding CTA (QR / Paste / Desktop Folder inside one unified modal) */}
          {mode === 'login' && onOpenDevicePair ? (
            <button
              type="button"
              className="sak-btn"
              data-full="true"
              data-variant="soft"
              disabled={session.busy}
              onClick={onOpenDevicePair}
            >
              {devicePairLabel}
            </button>
          ) : mode === 'login' && showCloudPullInline && accounts.length === 0 ? (
            <button
              type="button"
              className="sak-btn"
              data-full="true"
              disabled={session.busy}
              onClick={() => void session.pullCloudAccounts()}
            >
              从云端拉取账号
            </button>
          ) : null}

          {(footerNote || appVersion) ? (
            <div className="sak-footer">
              {footerNote ? <span>{footerNote}</span> : null}
              {appVersion ? <span>· v{appVersion}</span> : null}
            </div>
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
// 4. AccountAdminPanel (Full Admin All-Accounts Console)
// ============================================================

export interface AccountAdminPanelProps extends AccountAdminActions {
  accounts: readonly AccountPublicProfile[];
  currentAccountId: string;
  minPasswordLength?: number;
  theme?: AccountUiTheme;
  disableAutoStyles?: boolean;
}

export function AccountAdminPanel({
  accounts,
  currentAccountId,
  minPasswordLength = 6,
  createAccount,
  updateAccount,
  deleteAccount,
  theme,
  disableAutoStyles,
}: AccountAdminPanelProps) {
  // Inline member editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editDisplay, setEditDisplay] = useState('');
  const [editColor, setEditColor] = useState<string>(ACCOUNT_AVATAR_SWATCHES[0]);
  const [editRole, setEditRole] = useState<SystemRole>('member');
  const [editPassword, setEditPassword] = useState('');
  const [editConfirmPassword, setEditConfirmPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);

  // Create member state
  const [newUsername, setNewUsername] = useState('');
  const [newDisplay, setNewDisplay] = useState('');
  const [newColor, setNewColor] = useState<string>(ACCOUNT_AVATAR_SWATCHES[1]);
  const [newPassword, setNewPassword] = useState('');
  const [newConfirmPassword, setNewConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<SystemRole>('member');

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);

  const themeAttr = theme && theme !== 'auto' ? theme : undefined;

  const startEdit = (acc: AccountPublicProfile) => {
    setEditingId(acc.id);
    setEditUsername(acc.username);
    setEditDisplay(acc.display_name);
    setEditColor(acc.avatar_color || ACCOUNT_AVATAR_SWATCHES[0]);
    setEditRole(acc.system_role);
    setEditPassword('');
    setEditConfirmPassword('');
    setShowEditPassword(false);
    setError('');
    setStatus('');
  };

  const handleSaveEdit = async (acc: AccountPublicProfile) => {
    setError('');
    setStatus('');
    if (editPassword.length > 0) {
      if (editPassword.length < minPasswordLength) {
        setError(`新密码长度不能少于 ${minPasswordLength} 位`);
        return;
      }
      if (editPassword !== editConfirmPassword) {
        setError('两次输入的新密码不一致');
        return;
      }
    }
    setBusy(true);
    try {
      const res = await updateAccount({
        account_id: acc.id,
        username: acc.is_default ? acc.username : editUsername.trim(),
        display_name: editDisplay.trim() || editUsername.trim(),
        avatar_color: editColor,
        system_role: acc.is_default ? 'admin' : editRole,
        new_password: editPassword.length > 0 ? editPassword : undefined,
      });
      if (res.ok) {
        setStatus(res.message || `已更新账号「${editDisplay.trim() || acc.username}」`);
        setEditingId(null);
      } else {
        setError(res.message || '更新账号失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    setError('');
    setStatus('');
    if (newUsername.trim().length < 2) {
      setError('登录账号至少需要 2 个字符');
      return;
    }
    if (newPassword.length < minPasswordLength) {
      setError(`初始密码长度不能少于 ${minPasswordLength} 位`);
      return;
    }
    if (newConfirmPassword.length > 0 && newPassword !== newConfirmPassword) {
      setError('两次输入的初始密码不一致');
      return;
    }
    setBusy(true);
    try {
      const res = await createAccount({
        username: newUsername.trim(),
        password: newPassword,
        display_name: newDisplay.trim() || undefined,
        avatar_color: newColor,
        system_role: newRole,
      });
      if (res.ok) {
        setStatus(res.message || '已创建新账号');
        setNewUsername('');
        setNewDisplay('');
        setNewPassword('');
        setNewConfirmPassword('');
      } else {
        setError(res.message || '创建失败');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sak-root sak-card" data-sak-theme={themeAttr}>
      <h3 className="sak-title">管理员账号总控</h3>
      {error ? (
        <div className="sak-alert" data-tone="danger" role="alert">
          {error}
        </div>
      ) : null}
      {status ? (
        <div className="sak-alert" role="status">
          {status}
        </div>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {accounts.map((acc) => {
          const isEditing = editingId === acc.id;
          return (
            <div key={acc.id} style={{ borderBottom: '1px solid var(--sak-border)', paddingBottom: 10 }}>
              <div className="sak-row">
                <div className="sak-row" style={{ gap: 8 }}>
                  <span className="sak-avatar-dot" style={{ background: acc.avatar_color }} />
                  <strong>{acc.display_name}</strong>
                  <span className="sak-muted">
                    @{acc.username} · {acc.system_role === 'admin' ? '管理员' : '成员'}
                    {acc.is_default ? '（默认）' : ''}
                  </span>
                </div>
                <div className="sak-row">
                  <button
                    type="button"
                    className="sak-btn"
                    onClick={() => (isEditing ? setEditingId(null) : startEdit(acc))}
                  >
                    {isEditing ? '收起编辑' : '编辑 / 改密'}
                  </button>
                  {!acc.is_default && acc.id !== currentAccountId ? (
                    <button
                      type="button"
                      className="sak-btn"
                      data-variant="danger"
                      disabled={busy}
                      onClick={async () => {
                        setError('');
                        const res = await deleteAccount(acc.id);
                        if (res.ok) setStatus(res.message || '已删除账号');
                        else setError(res.message || '删除失败');
                      }}
                    >
                      删除
                    </button>
                  ) : null}
                </div>
              </div>

              {isEditing ? (
                <div className="sak-subpanel" style={{ marginTop: 10 }}>
                  <div className="sak-grid-2">
                    <label className="sak-field">
                      登录账号
                      <input
                        className="sak-input"
                        aria-label="编辑登录账号"
                        value={editUsername}
                        disabled={acc.is_default}
                        onChange={(e) => setEditUsername(e.target.value)}
                      />
                    </label>
                    <label className="sak-field">
                      显示昵称
                      <input
                        className="sak-input"
                        aria-label="编辑显示昵称"
                        value={editDisplay}
                        onChange={(e) => setEditDisplay(e.target.value)}
                      />
                    </label>
                    <label className="sak-field">
                      系统角色
                      <select
                        className="sak-select"
                        aria-label="编辑系统角色"
                        value={editRole}
                        disabled={acc.is_default}
                        onChange={(e) => setEditRole(e.target.value as SystemRole)}
                      >
                        <option value="member">普通成员</option>
                        <option value="admin">管理员</option>
                      </select>
                    </label>
                    <div className="sak-field">
                      <span>头像配色</span>
                      <div className="sak-row" style={{ justifyContent: 'flex-start', gap: 6 }}>
                        {ACCOUNT_AVATAR_SWATCHES.map((swatch) => (
                          <button
                            key={swatch}
                            type="button"
                            className="sak-swatch"
                            aria-label={`选择颜色 ${swatch}`}
                            data-active={editColor === swatch ? 'true' : 'false'}
                            style={{ background: swatch }}
                            onClick={() => setEditColor(swatch)}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="sak-grid-2">
                    <label className="sak-field">
                      重置新密码（留空则不改密）
                      <input
                        className="sak-input"
                        type={showEditPassword ? 'text' : 'password'}
                        placeholder="留空则不修改密码"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                      />
                    </label>
                    <label className="sak-field">
                      确认新密码
                      <input
                        className="sak-input"
                        type={showEditPassword ? 'text' : 'password'}
                        placeholder="再次输入新密码"
                        value={editConfirmPassword}
                        onChange={(e) => setEditConfirmPassword(e.target.value)}
                      />
                    </label>
                  </div>

                  <div className="sak-row">
                    <button type="button" className="sak-btn" onClick={() => setShowEditPassword((v) => !v)}>
                      {showEditPassword ? '隐藏密码' : '显示密码'}
                    </button>
                    <div className="sak-row">
                      <button type="button" className="sak-btn" onClick={() => setEditingId(null)}>
                        取消
                      </button>
                      <button
                        type="button"
                        className="sak-btn"
                        data-variant="primary"
                        disabled={busy}
                        onClick={() => void handleSaveEdit(acc)}
                      >
                        {busy ? '保存中…' : '保存修改'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="sak-subpanel">
        <strong style={{ fontSize: 13 }}>新增成员账号</strong>
        <div className="sak-grid-2">
          <input className="sak-input" placeholder="新账号名" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} />
          <input className="sak-input" placeholder="显示名称" value={newDisplay} onChange={(e) => setNewDisplay(e.target.value)} />
          <input
            className="sak-input"
            type={showNewPassword ? 'text' : 'password'}
            placeholder="初始密码(>=6位)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <input
            className="sak-input"
            type={showNewPassword ? 'text' : 'password'}
            placeholder="确认初始密码（可选校验）"
            value={newConfirmPassword}
            onChange={(e) => setNewConfirmPassword(e.target.value)}
          />
          <select className="sak-select" value={newRole} onChange={(e) => setNewRole(e.target.value as SystemRole)}>
            <option value="member">普通成员</option>
            <option value="admin">管理员</option>
          </select>
          <div className="sak-row" style={{ justifyContent: 'flex-start', gap: 6 }}>
            {ACCOUNT_AVATAR_SWATCHES.slice(0, 6).map((swatch) => (
              <button
                key={swatch}
                type="button"
                className="sak-swatch"
                aria-label={`新账号配色 ${swatch}`}
                data-active={newColor === swatch ? 'true' : 'false'}
                style={{ background: swatch }}
                onClick={() => setNewColor(swatch)}
              />
            ))}
          </div>
        </div>
        <div className="sak-row">
          <button type="button" className="sak-btn" onClick={() => setShowNewPassword((v) => !v)}>
            {showNewPassword ? '隐藏初始密码' : '显示初始密码'}
          </button>
          <button type="button" className="sak-btn" data-variant="primary" disabled={busy} onClick={() => void handleCreate()}>
            新增账号
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 5. AccountSecurityPanel (Self-Service Password, Deletion & Local Reset)
// ============================================================

export interface AccountSecurityPanelProps extends AccountSecurityActions {
  account: AccountPublicProfile;
  minPasswordLength?: number;
  theme?: AccountUiTheme;
  disableAutoStyles?: boolean;
}

export function AccountSecurityPanel(props: AccountSecurityPanelProps) {
  const { account, minPasswordLength = 6, theme, disableAutoStyles } = props;
  const sec = useAccountSecurity(props);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [deletePassword, setDeletePassword] = useState('');
  const [resetPhrase, setResetPhrase] = useState('');

  useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);

  const themeAttr = theme && theme !== 'auto' ? theme : undefined;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    sec.setError('');
    sec.setNotice('');
    if (newPassword.length < minPasswordLength) {
      sec.setError(`新密码长度不能少于 ${minPasswordLength} 位`);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      sec.setError('两次输入的新密码不一致');
      return;
    }
    const res = await sec.changePassword(oldPassword, newPassword);
    if (res.ok) {
      setOldPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
  };

  return (
    <div className="sak-root sak-card" data-sak-theme={themeAttr}>
      <div>
        <h3 className="sak-title">账号安全中心</h3>
        <p className="sak-muted">
          当前账号：{account.display_name} (@{account.username})
        </p>
      </div>

      {sec.error ? (
        <div className="sak-alert" data-tone="danger" role="alert">
          {sec.error}
        </div>
      ) : null}
      {sec.notice ? (
        <div className="sak-alert" role="status">
          {sec.notice}
        </div>
      ) : null}

      <form className="sak-subpanel" onSubmit={(e) => void handleChangePassword(e)}>
        <strong style={{ fontSize: 13 }}>修改登录密码（无损重包 UMK 与 RSA 密钥）</strong>
        <label className="sak-field">
          当前密码
          <input
            className="sak-input"
            type={showPwd ? 'text' : 'password'}
            placeholder="输入当前密码"
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
          />
        </label>
        <div className="sak-grid-2">
          <label className="sak-field">
            新密码（至少 {minPasswordLength} 位）
            <input
              className="sak-input"
              type={showPwd ? 'text' : 'password'}
              placeholder="输入新密码"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
          <label className="sak-field">
            确认新密码
            <input
              className="sak-input"
              type={showPwd ? 'text' : 'password'}
              placeholder="再次输入新密码"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
            />
          </label>
        </div>
        <div className="sak-row">
          <button type="button" className="sak-btn" onClick={() => setShowPwd((v) => !v)}>
            {showPwd ? '隐藏密码' : '显示密码'}
          </button>
          <button type="submit" className="sak-btn" data-variant="primary" disabled={sec.busy}>
            {sec.busy ? '处理中…' : '确认修改密码'}
          </button>
        </div>
      </form>

      {props.deleteSelfAccount ? (
        <div className="sak-subpanel">
          <strong style={{ fontSize: 13 }}>自助注销账号</strong>
          {account.is_default ? (
            <p className="sak-muted">默认管理员账号受系统保护，不可自助注销。</p>
          ) : (
            <>
              <p className="sak-muted">注销后将归档私有账本、撤销共享授权并向其他同步设备传播删除墓碑。</p>
              <div className="sak-row">
                <input
                  className="sak-input"
                  style={{ flex: 1 }}
                  type="password"
                  placeholder="输入当前密码以确认注销"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                />
                <button
                  type="button"
                  className="sak-btn"
                  data-variant="danger"
                  disabled={sec.busy || !deletePassword}
                  onClick={() => void sec.deleteSelfAccount(deletePassword)}
                >
                  确认注销账号
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}

      {props.resetLocalState ? (
        <div className="sak-subpanel">
          <strong style={{ fontSize: 13 }}>本机初始化（恢复出厂状态）</strong>
          <p className="sak-muted">清空本机所有账号与缓存数据，不会删除云端已同步的历史备份。</p>
          <div className="sak-row">
            <input
              className="sak-input"
              style={{ flex: 1 }}
              placeholder="输入 RESET 或 初始化 以确认"
              value={resetPhrase}
              onChange={(e) => setResetPhrase(e.target.value)}
            />
            <button
              type="button"
              className="sak-btn"
              data-variant="danger"
              disabled={sec.busy || !resetPhrase.trim()}
              onClick={() => void sec.resetLocalState(resetPhrase)}
            >
              执行本机初始化
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ============================================================
// 6. AccountCenterPanel (Unified Self-Security + Admin Member Console)
// ============================================================

export interface AccountCenterPanelProps extends AccountSecurityActions {
  account: AccountPublicProfile;
  accounts: readonly AccountPublicProfile[];
  minPasswordLength?: number;
  adminActions?: AccountAdminActions;
  onLogout?: () => void | Promise<void>;
  theme?: AccountUiTheme;
  disableAutoStyles?: boolean;
}

/**
 * Single unified account module combining:
 * - Current user identity bar + role badge + optional logout
 * - Self-service security (`AccountSecurityPanel`: lossless password change, self-deletion, local reset)
 * - Admin-only collaborator management (`AccountAdminPanel`) via clean built-in tab switch
 */
export function AccountCenterPanel({
  account,
  accounts,
  minPasswordLength = 6,
  changePassword,
  deleteSelfAccount,
  resetLocalState,
  adminActions,
  onLogout,
  theme,
  disableAutoStyles,
}: AccountCenterPanelProps) {
  const isAdmin = account.system_role === 'admin' || account.is_default;
  const canAdmin = isAdmin && Boolean(adminActions);
  const [tab, setTab] = useState<'security' | 'members'>('security');

  useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);

  const themeAttr = theme && theme !== 'auto' ? theme : undefined;

  return (
    <div className="sak-root" data-sak-theme={themeAttr} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="sak-row">
        <div className="sak-row" style={{ gap: 8 }}>
          <span className="sak-avatar-dot" style={{ background: account.avatar_color, width: 12, height: 12 }} />
          <strong style={{ fontSize: 14 }}>{account.display_name}</strong>
          <span className="sak-muted">@{account.username}</span>
          <span className="sak-badge">{isAdmin ? '系统管理员' : '普通成员'}</span>
        </div>
        {onLogout ? (
          <button type="button" className="sak-btn" data-variant="danger" onClick={() => void onLogout()}>
            退出 / 切换账号
          </button>
        ) : null}
      </div>

      {canAdmin ? (
        <div className="sak-tabs" role="tablist" aria-label="账号中心视图">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'security'}
            className="sak-tab"
            onClick={() => setTab('security')}
          >
            我的账号安全
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'members'}
            className="sak-tab"
            onClick={() => setTab('members')}
          >
            协作成员管理 ({accounts.length})
          </button>
        </div>
      ) : (
        <div className="sak-alert">
          权限隔离保护：当前为普通协作成员，仅可管理本人密码与安全设置；新增或管理其他成员请使用管理员账号登录。
        </div>
      )}

      {tab === 'security' || !canAdmin ? (
        <AccountSecurityPanel
          account={account}
          minPasswordLength={minPasswordLength}
          changePassword={changePassword}
          deleteSelfAccount={deleteSelfAccount}
          resetLocalState={resetLocalState}
          theme={theme}
          disableAutoStyles={true}
        />
      ) : (
        <AccountAdminPanel
          accounts={accounts}
          currentAccountId={account.id}
          minPasswordLength={minPasswordLength}
          createAccount={adminActions!.createAccount}
          updateAccount={adminActions!.updateAccount}
          deleteAccount={adminActions!.deleteAccount}
          theme={theme}
          disableAutoStyles={true}
        />
      )}
    </div>
  );
}
