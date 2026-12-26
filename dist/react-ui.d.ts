import * as react from 'react';

declare const SIMPLE_ACCOUNT_BASE_CSS = "\n:where(:root), :where([data-sak-theme=\"light\"]) {\n  --sak-bg: #ffffff;\n  --sak-surface: #f8fafc;\n  --sak-border: #e2e8f0;\n  --sak-text: #0f172a;\n  --sak-muted: #64748b;\n  --sak-primary: #0d9488;\n  --sak-primary-fg: #ffffff;\n  --sak-danger: #dc2626;\n  --sak-radius: 12px;\n}\n@media (prefers-color-scheme: dark) {\n  :where(:root:not([data-sak-theme=\"light\"])) {\n    --sak-bg: #0f172a;\n    --sak-surface: #1e293b;\n    --sak-border: #334155;\n    --sak-text: #f8fafc;\n    --sak-muted: #94a3b8;\n    --sak-primary: #14b8a6;\n    --sak-primary-fg: #042f2e;\n    --sak-danger: #f87171;\n  }\n}\n:where([data-sak-theme=\"dark\"]) {\n  --sak-bg: #0f172a;\n  --sak-surface: #1e293b;\n  --sak-border: #334155;\n  --sak-text: #f8fafc;\n  --sak-muted: #94a3b8;\n  --sak-primary: #14b8a6;\n  --sak-primary-fg: #042f2e;\n  --sak-danger: #f87171;\n}\n.sak-root { font-family: system-ui, -apple-system, sans-serif; color: var(--sak-text); }\n.sak-card { background: var(--sak-bg); border: 1px solid var(--sak-border); border-radius: var(--sak-radius); padding: 16px; display: flex; flex-direction: column; gap: 12px; }\n.sak-title { margin: 0; font-size: 16px; font-weight: 700; color: var(--sak-text); }\n.sak-muted { margin: 0; font-size: 12px; color: var(--sak-muted); }\n.sak-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 500; color: var(--sak-text); }\n.sak-input, .sak-select { padding: 8px 10px; border: 1px solid var(--sak-border); border-radius: 8px; background: var(--sak-bg); color: var(--sak-text); font-size: 13px; }\n.sak-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }\n.sak-btn { padding: 7px 14px; border-radius: 8px; border: 1px solid var(--sak-border); background: var(--sak-bg); color: var(--sak-text); font-size: 13px; font-weight: 600; cursor: pointer; }\n.sak-btn[data-variant=\"primary\"] { background: var(--sak-primary); border-color: var(--sak-primary); color: var(--sak-primary-fg); }\n.sak-btn[data-variant=\"danger\"] { color: var(--sak-danger); border-color: color-mix(in srgb, var(--sak-danger) 40%, var(--sak-border)); }\n.sak-btn:disabled { opacity: 0.5; cursor: not-allowed; }\n.sak-alert { padding: 8px 12px; border-radius: 8px; font-size: 12px; background: var(--sak-surface); border: 1px solid var(--sak-border); }\n.sak-alert[data-tone=\"danger\"] { color: var(--sak-danger); border-color: color-mix(in srgb, var(--sak-danger) 40%, var(--sak-border)); }\n.sak-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.45); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 60; }\n.sak-dialog { width: min(480px, 100%); max-height: 90vh; overflow: auto; }\n.sak-subpanel { padding: 12px; border-radius: 10px; background: var(--sak-surface); border: 1px solid var(--sak-border); display: flex; flex-direction: column; gap: 10px; }\n.sak-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }\n.sak-avatar-dot { width: 12px; height: 12px; border-radius: 999px; display: inline-block; flex-shrink: 0; }\n.sak-swatch { width: 22px; height: 22px; border-radius: 999px; border: 2px solid transparent; cursor: pointer; padding: 0; }\n.sak-swatch[data-active=\"true\"] { border-color: var(--sak-text); transform: scale(1.08); }\n";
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
    initialUsername?: string;
    allowRegister?: boolean;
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

export { ACCOUNT_AVATAR_SWATCHES, AccountAdminPanel, AccountSecurityPanel, BookSharingModal, BookTransferModal, LoginPanel, SIMPLE_ACCOUNT_BASE_CSS, injectSimpleAccountStyles };
export type { AccountAdminPanelProps, AccountSecurityPanelProps, AccountUiTheme, BookSharingModalProps, BookTransferModalProps, LoginPanelProps };
