/**
 * simple-account-kit — Unified System & Book-Level RBAC Permission Engine.
 */
import {
  AccountError,
  type AccountRecord,
  type BookMemberGrant,
  type BookRecord,
  type BookRole,
} from './types';

export function isSystemAdmin(account: Pick<AccountRecord, 'system_role' | 'is_default' | 'username'> | null | undefined): boolean {
  if (!account) return false;
  return (
    account.system_role === 'admin' ||
    account.is_default === true ||
    account.username.trim().toLowerCase() === 'admin'
  );
}

export function getEffectiveBookRole(
  actorAccountId: string | null | undefined,
  book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined,
  grants: readonly BookMemberGrant[],
): BookRole | null {
  if (!actorAccountId || !book || book.is_archived) return null;
  if (book.owner_account_id === actorAccountId) return 'owner';
  if (book.visibility !== 'shared') return null;
  const hit = grants.find((g) => g.book_id === book.id && g.account_id === actorAccountId);
  if (!hit) return null;
  return hit.role === 'owner' ? 'editor' : hit.role;
}

export function canViewBook(
  actorAccountId: string | null | undefined,
  book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined,
  grants: readonly BookMemberGrant[],
): boolean {
  return getEffectiveBookRole(actorAccountId, book, grants) !== null;
}

export function canEditBook(
  actorAccountId: string | null | undefined,
  book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined,
  grants: readonly BookMemberGrant[],
): boolean {
  const role = getEffectiveBookRole(actorAccountId, book, grants);
  return role === 'owner' || role === 'editor';
}

export function canManageBookMetadata(
  actorAccountId: string | null | undefined,
  book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined,
  grants: readonly BookMemberGrant[],
): boolean {
  return getEffectiveBookRole(actorAccountId, book, grants) === 'owner';
}

export function canManageBookSharing(
  actorAccountId: string | null | undefined,
  book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined,
  grants: readonly BookMemberGrant[],
): boolean {
  return getEffectiveBookRole(actorAccountId, book, grants) === 'owner';
}

export function canTransferBookOwnership(
  actor: Pick<AccountRecord, 'id' | 'system_role' | 'is_default' | 'username'> | null | undefined,
  book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived'> | null | undefined,
  grants: readonly BookMemberGrant[],
  options: { allowAdminOverride?: boolean } = {},
): boolean {
  if (!actor || !book || book.is_archived) return false;
  if (getEffectiveBookRole(actor.id, book, grants) === 'owner') return true;
  if (options.allowAdminOverride && isSystemAdmin(actor)) return true;
  return false;
}

export function canDeleteBook(
  actorAccountId: string | null | undefined,
  book: Pick<BookRecord, 'id' | 'owner_account_id' | 'visibility' | 'is_archived' | 'is_default'> | null | undefined,
  grants: readonly BookMemberGrant[],
): boolean {
  if (!book || book.is_default) return false;
  return getEffectiveBookRole(actorAccountId, book, grants) === 'owner';
}

export function canMigrateRecords(params: {
  actor: Pick<AccountRecord, 'id' | 'system_role' | 'is_default' | 'username'> | null | undefined;
  sourceBook: BookRecord | null | undefined;
  sourceGrants: readonly BookMemberGrant[];
  targetBook: BookRecord | null | undefined;
  targetGrants: readonly BookMemberGrant[];
  allowAdminOverride?: boolean;
}): boolean {
  const { actor, sourceBook, sourceGrants, targetBook, targetGrants, allowAdminOverride } = params;
  if (!actor || !sourceBook || !targetBook || sourceBook.is_archived || targetBook.is_archived) return false;
  if (allowAdminOverride && isSystemAdmin(actor)) return true;
  return canEditBook(actor.id, sourceBook, sourceGrants) && canEditBook(actor.id, targetBook, targetGrants);
}

// ============================================================
// Assertions
// ============================================================

export function assertAuthenticated(account: AccountRecord | null | undefined): AccountRecord {
  if (!account) {
    throw new AccountError({ code: 'UNAUTHENTICATED', message: '请先登录账号后再执行此操作' });
  }
  return account;
}

export function assertSystemAdmin(account: AccountRecord | null | undefined): AccountRecord {
  const authed = assertAuthenticated(account);
  if (!isSystemAdmin(authed)) {
    throw new AccountError({ code: 'FORBIDDEN', message: '仅管理员（admin）账号可执行此操作' });
  }
  return authed;
}

export function assertCanEditBook(
  actorAccountId: string | null | undefined,
  book: BookRecord | null | undefined,
  grants: readonly BookMemberGrant[],
): void {
  if (!actorAccountId) {
    throw new AccountError({ code: 'UNAUTHENTICATED', message: '请先登录' });
  }
  if (!book || book.is_archived) {
    throw new AccountError({ code: 'NOT_FOUND', message: '目标账本不存在或已归档' });
  }
  if (!canEditBook(actorAccountId, book, grants)) {
    throw new AccountError({ code: 'FORBIDDEN', message: `您对账本「${book.name}」没有编辑权限` });
  }
}

export function assertCanManageBookSharing(
  actorAccountId: string | null | undefined,
  book: BookRecord | null | undefined,
  grants: readonly BookMemberGrant[],
): void {
  if (!actorAccountId) {
    throw new AccountError({ code: 'UNAUTHENTICATED', message: '请先登录' });
  }
  if (!book || book.is_archived) {
    throw new AccountError({ code: 'NOT_FOUND', message: '账本不存在或已归档' });
  }
  if (!canManageBookSharing(actorAccountId, book, grants)) {
    throw new AccountError({ code: 'FORBIDDEN', message: '仅账本所有者可以设置分享与成员权限' });
  }
}

export function assertCanTransferBookOwnership(
  actor: AccountRecord | null | undefined,
  book: BookRecord | null | undefined,
  grants: readonly BookMemberGrant[],
  options: { allowAdminOverride?: boolean } = {},
): void {
  const authed = assertAuthenticated(actor);
  if (!book || book.is_archived) {
    throw new AccountError({ code: 'NOT_FOUND', message: '账本不存在或已归档' });
  }
  if (!canTransferBookOwnership(authed, book, grants, options)) {
    throw new AccountError({
      code: 'FORBIDDEN',
      message: options.allowAdminOverride
        ? '仅账本所有者或管理员可以转移账本所有权'
        : '仅当前账本所有者可以转移账本所有权',
    });
  }
}
