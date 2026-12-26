import * as react from 'react';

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
declare function useAccountSession(actions: AccountSessionActions): {
    busy: boolean;
    error: string;
    notice: string;
    setError: react.Dispatch<react.SetStateAction<string>>;
    setNotice: react.Dispatch<react.SetStateAction<string>>;
    login: (username: string, password: string) => Promise<{
        ok: boolean;
        message?: string;
    }>;
    register: (input: {
        username: string;
        password: string;
        display_name?: string;
    }) => Promise<{
        ok: boolean;
        message?: string;
    }>;
    logout: () => Promise<void> | void;
    pullCloudAccounts: () => Promise<{
        ok: boolean;
        message?: string;
        merged?: number;
    }>;
    resetLocalPassword: (input: LocalPasswordResetInput) => Promise<{
        ok: boolean;
        message?: string;
    }>;
    resetLocalState: (confirmPhrase: string) => Promise<{
        ok: boolean;
        message?: string;
    }>;
};
interface BookSharingDraftOptions {
    book: BookWithAccess;
    accounts: readonly AccountPublicProfile[];
    onSave: (bookId: string, visibility: BookVisibility, grants: BookSharingGrantInput[]) => Promise<void> | void;
}
declare function useBookSharingDraft({ book, accounts, onSave }: BookSharingDraftOptions): {
    visibility: BookVisibility;
    setVisibility: react.Dispatch<react.SetStateAction<BookVisibility>>;
    roles: Record<string, "none" | "editor" | "viewer">;
    setMemberRole: (accountId: string, role: "none" | "editor" | "viewer") => void;
    candidates: AccountPublicProfile[];
    saving: boolean;
    save: () => Promise<void>;
};
interface BookTransferDraftOptions {
    book: BookWithAccess;
    accounts: readonly AccountPublicProfile[];
    onTransfer: (bookId: string, newOwnerId: string, options: BookTransferOptions) => Promise<void> | void;
}
declare function useBookTransferDraft({ book, accounts, onTransfer }: BookTransferDraftOptions): {
    candidates: AccountPublicProfile[];
    targetAccountId: string;
    setTargetAccountId: react.Dispatch<react.SetStateAction<string>>;
    keepOldOwnerRole: "none" | "editor" | "viewer";
    setKeepOldOwnerRole: react.Dispatch<react.SetStateAction<"none" | "editor" | "viewer">>;
    saving: boolean;
    submit: () => Promise<void>;
};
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
declare function useAccountSecurity(actions: AccountSecurityActions): {
    busy: boolean;
    error: string;
    notice: string;
    setError: react.Dispatch<react.SetStateAction<string>>;
    setNotice: react.Dispatch<react.SetStateAction<string>>;
    changePassword: (oldPassword: string, newPassword: string) => Promise<{
        ok: boolean;
        message?: string;
    }>;
    deleteSelfAccount: (confirmPassword: string) => Promise<{
        ok: boolean;
        message?: string;
    }>;
    resetLocalState: (confirmPhrase: string) => Promise<{
        ok: boolean;
        message?: string;
    }>;
};

export { useAccountSecurity, useAccountSession, useBookSharingDraft, useBookTransferDraft };
export type { AccountAdminActions, AccountSecurityActions, AccountSessionActions, BookSharingDraftOptions, BookTransferDraftOptions };
