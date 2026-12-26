import * as react from 'react';

declare const SIMPLE_ACCOUNT_BASE_CSS = "\n:where(:root), :where([data-sak-theme=\"light\"]) {\n  --sak-bg: #ffffff;\n  --sak-surface: #f8fafc;\n  --sak-border: #e2e8f0;\n  --sak-text: #0f172a;\n  --sak-muted: #64748b;\n  --sak-primary: #0d9488;\n  --sak-primary-fg: #ffffff;\n  --sak-success: #059669;\n  --sak-warning: #b45309;\n  --sak-danger: #dc2626;\n  --sak-radius: 14px;\n}\n@media (prefers-color-scheme: dark) {\n  :where(:root:not([data-sak-theme=\"light\"])) {\n    --sak-bg: #0f172a;\n    --sak-surface: #1e293b;\n    --sak-border: #334155;\n    --sak-text: #f8fafc;\n    --sak-muted: #94a3b8;\n    --sak-primary: #14b8a6;\n    --sak-primary-fg: #042f2e;\n    --sak-success: #34d399;\n    --sak-warning: #fbbf24;\n    --sak-danger: #f87171;\n  }\n}\n:where([data-sak-theme=\"dark\"]) {\n  --sak-bg: #0f172a;\n  --sak-surface: #1e293b;\n  --sak-border: #334155;\n  --sak-text: #f8fafc;\n  --sak-muted: #94a3b8;\n  --sak-primary: #14b8a6;\n  --sak-primary-fg: #042f2e;\n  --sak-success: #34d399;\n  --sak-warning: #fbbf24;\n  --sak-danger: #f87171;\n}\n.sak-root, .sak-root * { box-sizing: border-box; }\n.sak-root { font-family: system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"PingFang SC\", \"Microsoft YaHei\", sans-serif; color: var(--sak-text); max-width: 100%; }\n.sak-card { background: var(--sak-bg); border: 1px solid var(--sak-border); border-radius: var(--sak-radius); padding: 18px; display: flex; flex-direction: column; gap: 14px; }\n.sak-login-card { padding: 0; overflow: hidden; box-shadow: 0 12px 36px rgba(15,23,42,0.08); border-radius: 22px; }\n.sak-brand { padding: 26px 22px 18px; text-align: center; background: linear-gradient(180deg, color-mix(in srgb, var(--sak-primary) 9%, var(--sak-bg)) 0%, var(--sak-bg) 100%); display: flex; flex-direction: column; align-items: center; gap: 6px; }\n.sak-logo { width: 60px; height: 60px; border-radius: 16px; object-fit: cover; box-shadow: 0 8px 20px color-mix(in srgb, var(--sak-primary) 24%, transparent); margin-bottom: 4px; }\n.sak-login-body { padding: 4px 22px 24px; display: flex; flex-direction: column; gap: 14px; }\n.sak-title { margin: 0; font-size: 18px; font-weight: 700; color: var(--sak-text); line-height: 1.3; }\n.sak-muted { margin: 0; font-size: 12px; color: var(--sak-muted); line-height: 1.5; }\n.sak-tabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; border-radius: 12px; background: var(--sak-surface); border: 1px solid color-mix(in srgb, var(--sak-border) 70%, transparent); }\n.sak-tab { min-height: 36px; padding: 6px 8px; border: none; border-radius: 9px; background: transparent; color: var(--sak-muted); font-size: 12px; font-weight: 500; cursor: pointer; transition: background .15s, color .15s, box-shadow .15s; white-space: nowrap; }\n.sak-tab[aria-selected=\"true\"] { background: var(--sak-bg); color: var(--sak-primary); font-weight: 700; box-shadow: 0 1px 3px rgba(15,23,42,0.1); }\n.sak-chips { display: flex; flex-wrap: wrap; gap: 6px; }\n.sak-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 4px 12px; border-radius: 999px; border: 1px solid var(--sak-border); background: var(--sak-surface); color: var(--sak-text); font-size: 12px; font-weight: 500; cursor: pointer; max-width: 100%; transition: border-color .15s, background .15s; }\n.sak-chip[data-active=\"true\"] { border-color: var(--sak-primary); background: color-mix(in srgb, var(--sak-primary) 10%, var(--sak-bg)); color: var(--sak-primary); font-weight: 600; }\n.sak-field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 500; color: var(--sak-text); }\n.sak-input, .sak-select { width: 100%; min-width: 0; min-height: 40px; padding: 8px 12px; border: 1px solid var(--sak-border); border-radius: 10px; background: var(--sak-surface); color: var(--sak-text); font-size: 13px; outline: none; transition: border-color .15s, background .15s; }\n.sak-input:focus, .sak-select:focus { background: var(--sak-bg); border-color: var(--sak-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--sak-primary) 14%, transparent); }\n.sak-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }\n.sak-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 38px; padding: 7px 14px; border-radius: 10px; border: 1px solid var(--sak-border); background: var(--sak-bg); color: var(--sak-text); font-size: 13px; font-weight: 600; cursor: pointer; transition: background .15s, opacity .15s; }\n.sak-btn:hover:not(:disabled) { background: var(--sak-surface); }\n.sak-btn[data-variant=\"primary\"] { background: var(--sak-primary); border-color: var(--sak-primary); color: var(--sak-primary-fg); }\n.sak-btn[data-variant=\"primary\"]:hover:not(:disabled) { opacity: 0.92; }\n.sak-btn[data-variant=\"soft\"] { background: color-mix(in srgb, var(--sak-primary) 9%, var(--sak-bg)); border-color: color-mix(in srgb, var(--sak-primary) 28%, var(--sak-border)); color: var(--sak-primary); }\n.sak-btn[data-variant=\"soft\"]:hover:not(:disabled) { background: color-mix(in srgb, var(--sak-primary) 14%, var(--sak-bg)); }\n.sak-btn[data-variant=\"danger\"] { color: var(--sak-danger); border-color: color-mix(in srgb, var(--sak-danger) 40%, var(--sak-border)); }\n.sak-btn[data-variant=\"danger-solid\"] { background: var(--sak-danger); border-color: var(--sak-danger); color: #ffffff; }\n.sak-btn[data-full=\"true\"] { width: 100%; min-height: 44px; font-size: 14px; }\n.sak-btn:disabled { opacity: 0.5; cursor: not-allowed; }\n.sak-link-btn { border: none; background: transparent; padding: 2px 4px; color: var(--sak-primary); font-size: 12px; font-weight: 600; cursor: pointer; }\n.sak-link-btn:hover:not(:disabled) { text-decoration: underline; }\n.sak-link-btn:disabled { opacity: 0.5; cursor: not-allowed; }\n.sak-alert { padding: 9px 12px; border-radius: 10px; font-size: 12px; line-height: 1.5; background: var(--sak-surface); border: 1px solid var(--sak-border); }\n.sak-alert[data-tone=\"success\"] { color: var(--sak-success); background: color-mix(in srgb, var(--sak-success) 8%, var(--sak-bg)); border-color: color-mix(in srgb, var(--sak-success) 30%, var(--sak-border)); }\n.sak-alert[data-tone=\"warning\"] { color: var(--sak-warning); background: color-mix(in srgb, var(--sak-warning) 9%, var(--sak-bg)); border-color: color-mix(in srgb, var(--sak-warning) 32%, var(--sak-border)); }\n.sak-alert[data-tone=\"danger\"] { color: var(--sak-danger); background: color-mix(in srgb, var(--sak-danger) 7%, var(--sak-bg)); border-color: color-mix(in srgb, var(--sak-danger) 35%, var(--sak-border)); }\n.sak-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.45); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 60; }\n.sak-dialog { width: min(480px, 100%); max-height: 90vh; overflow: auto; }\n.sak-subpanel { padding: 12px; border-radius: 10px; background: var(--sak-surface); border: 1px solid var(--sak-border); display: flex; flex-direction: column; gap: 10px; }\n.sak-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }\n.sak-avatar-dot { width: 10px; height: 10px; border-radius: 999px; display: inline-block; flex-shrink: 0; }\n.sak-swatch { width: 22px; height: 22px; border-radius: 999px; border: 2px solid transparent; cursor: pointer; padding: 0; }\n.sak-swatch[data-active=\"true\"] { border-color: var(--sak-text); transform: scale(1.08); }\n.sak-footer { display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; text-align: center; font-size: 11px; color: var(--sak-muted); padding-top: 2px; }\n.sak-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: color-mix(in srgb, var(--sak-primary) 10%, var(--sak-bg)); color: var(--sak-primary); border: 1px solid color-mix(in srgb, var(--sak-primary) 24%, var(--sak-border)); }\n";
declare function injectSimpleAccountStyles(): void;

type SystemRole = 'admin' | 'member';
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
type BookRole = 'owner' | 'editor' | 'viewer';
type BookVisibility = 'private' | 'shared';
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
interface BookTransferOptions {
    /** Permission retained by the previous owner after transfer (default `'editor'`). */
    keepOldOwnerRole?: 'editor' | 'viewer' | 'none';
    /** Allow system `admin` to transfer books owned by other accounts (default `true`). */
    allowAdminOverride?: boolean;
}

interface LocalPasswordResetInput {
    username: string;
    new_password: string;
    mode: 'admin_auth' | 'local_emergency';
    admin_password?: string;
    confirm_phrase?: string;
}

interface AccountSessionActions {
    login(username: string, password: string): Promise<{
        ok: boolean;
        message?: string;
    }>;
    register?(input: {
        username: string;
        password: string;
        display_name?: string;
    }): Promise<{
        ok: boolean;
        message?: string;
    }>;
    logout(): Promise<void> | void;
    pullCloudAccounts?(): Promise<{
        ok: boolean;
        message?: string;
        merged?: number;
    }>;
    resetLocalPassword?(input: LocalPasswordResetInput): Promise<{
        ok: boolean;
        message?: string;
    }>;
    resetLocalState?(confirmPhrase: string): Promise<{
        ok: boolean;
        message?: string;
    }>;
}
interface AccountAdminActions {
    createAccount(input: {
        username: string;
        password: string;
        display_name?: string;
        avatar_color?: string;
        system_role?: SystemRole;
    }): Promise<{
        ok: boolean;
        message?: string;
    }>;
    updateAccount(input: {
        account_id: string;
        username?: string;
        display_name?: string;
        avatar_color?: string;
        system_role?: SystemRole;
        new_password?: string;
    }): Promise<{
        ok: boolean;
        message?: string;
    }>;
    deleteAccount(accountId: string): Promise<{
        ok: boolean;
        message?: string;
    }>;
}
interface AccountSecurityActions {
    changePassword(oldPassword: string, newPassword: string): Promise<{
        ok: boolean;
        message?: string;
    }>;
    deleteSelfAccount?(confirmPassword: string): Promise<{
        ok: boolean;
        message?: string;
    }>;
    resetLocalState?(confirmPhrase: string): Promise<{
        ok: boolean;
        message?: string;
    }>;
}

type AccountUiTheme = 'light' | 'dark' | 'auto';
declare const ACCOUNT_AVATAR_SWATCHES: readonly ["#0D9488", "#0EA5E9", "#6366F1", "#EC4899", "#F59E0B", "#10B981", "#EF4444", "#8B5CF6"];
interface LoginPanelProps extends AccountSessionActions {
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
declare function LoginPanel(props: LoginPanelProps): react.JSX.Element;
interface BookSharingModalProps {
    book: BookWithAccess;
    accounts: readonly AccountPublicProfile[];
    onSave: (bookId: string, visibility: BookVisibility, grants: BookSharingGrantInput[]) => Promise<void> | void;
    onClose: () => void;
    theme?: AccountUiTheme;
    disableAutoStyles?: boolean;
}
declare function BookSharingModal({ book, accounts, onSave, onClose, theme, disableAutoStyles }: BookSharingModalProps): react.JSX.Element;
interface BookTransferModalProps {
    book: BookWithAccess;
    accounts: readonly AccountPublicProfile[];
    onTransfer: (bookId: string, newOwnerId: string, options: BookTransferOptions) => Promise<void> | void;
    onClose: () => void;
    theme?: AccountUiTheme;
    disableAutoStyles?: boolean;
}
declare function BookTransferModal({ book, accounts, onTransfer, onClose, theme, disableAutoStyles }: BookTransferModalProps): react.JSX.Element;
interface AccountAdminPanelProps extends AccountAdminActions {
    accounts: readonly AccountPublicProfile[];
    currentAccountId: string;
    minPasswordLength?: number;
    theme?: AccountUiTheme;
    disableAutoStyles?: boolean;
}
declare function AccountAdminPanel({ accounts, currentAccountId, minPasswordLength, createAccount, updateAccount, deleteAccount, theme, disableAutoStyles, }: AccountAdminPanelProps): react.JSX.Element;
interface AccountSecurityPanelProps extends AccountSecurityActions {
    account: AccountPublicProfile;
    minPasswordLength?: number;
    theme?: AccountUiTheme;
    disableAutoStyles?: boolean;
}
declare function AccountSecurityPanel(props: AccountSecurityPanelProps): react.JSX.Element;
interface AccountCenterPanelProps extends AccountSecurityActions {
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
declare function AccountCenterPanel({ account, accounts, minPasswordLength, changePassword, deleteSelfAccount, resetLocalState, adminActions, onLogout, theme, disableAutoStyles, }: AccountCenterPanelProps): react.JSX.Element;

export { ACCOUNT_AVATAR_SWATCHES, AccountAdminPanel, AccountCenterPanel, AccountSecurityPanel, BookSharingModal, BookTransferModal, LoginPanel, SIMPLE_ACCOUNT_BASE_CSS, injectSimpleAccountStyles };
export type { AccountAdminPanelProps, AccountCenterPanelProps, AccountSecurityPanelProps, AccountUiTheme, BookSharingModalProps, BookTransferModalProps, LoginPanelProps };
