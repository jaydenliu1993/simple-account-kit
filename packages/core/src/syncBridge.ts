/**
 * simple-account-kit — Zero-Coupling Bridge to `simple-sync-kit`.
 * Produces exact `AuthSnapshot`, `UnlockedUserKeys`, `SyncScopeDescriptor[]`,
 * outer-envelope ACL callbacks, and pending-push cleanup hooks with ZERO runtime dependency on `simple-sync-kit`.
 */
import type { AccountManager } from './accountManager';
import type { BookAccessManager } from './bookManager';
import type {
  AccountAuthSnapshot,
  EnvelopeAclEvaluation,
  RemoteBookEnvelopeHeader,
  SyncBridgeScopeDescriptor,
  SyncBridgeUnlockedKeys,
} from './types';

export interface SyncAccountBridge {
  getCurrentUsername(): string | null;
  getUnlockedKeys(): SyncBridgeUnlockedKeys | null;
  exportAuthSnapshot(): AccountAuthSnapshot;
  mergeAuthSnapshot(remote: {
    members?: Array<Record<string, unknown>>;
    deleted_members?: Array<Record<string, unknown>>;
  }): Promise<number>;
  listSyncScopes(): Promise<SyncBridgeScopeDescriptor[]>;
  onRemoteScopeEnvelope(header: RemoteBookEnvelopeHeader): EnvelopeAclEvaluation;
  onScopeSharedKeyUnwrapped(scopeUuid: string, sharedKeyB64: string, sharingUpdatedAt?: string): boolean;
  clearScopePendingPush(scopeUuid: string): void;
}

export function createSyncAccountBridge(
  accounts: AccountManager,
  books: BookAccessManager,
): SyncAccountBridge {
  return {
    getCurrentUsername(): string | null {
      return accounts.getCurrentUsername();
    },

    getUnlockedKeys(): SyncBridgeUnlockedKeys | null {
      const kr = accounts.getUnlockedKeyring();
      if (!kr) return null;
      return {
        umkB64: kr.umkB64,
        umkKey: kr.umkKey,
        privateKey: kr.privateKey,
        publicKeyB64: kr.publicKeyB64,
      };
    },

    exportAuthSnapshot(): AccountAuthSnapshot {
      return accounts.exportAuthSnapshot();
    },

    async mergeAuthSnapshot(remote): Promise<number> {
      const r = await accounts.mergeAuthSnapshot(remote);
      return r.merged;
    },

    async listSyncScopes(): Promise<SyncBridgeScopeDescriptor[]> {
      const curId = accounts.getCurrentAccountId();
      if (!curId) return [];
      const syncable = books.listSyncableBooks(curId);
      const accountMap = new Map(accounts.listAccountRecords().map((a) => [a.id, a]));
      const out: SyncBridgeScopeDescriptor[] = [];

      for (const b of syncable) {
        const owner = accountMap.get(b.owner_account_id);
        const memberPublicKeys = b.visibility === 'shared' ? books.getMemberPublicKeysForBook(b.id) : undefined;
        const keyEnvelopes = b.visibility === 'shared' ? await books.buildKeyEnvelopesForBook(b.id) : undefined;
        out.push({
          scopeId: b.book_uuid,
          name: b.name,
          visibility: b.visibility,
          ownerUsername: owner?.username,
          sharingUpdatedAt: b.sharing_updated_at,
          updatedAt: b.updated_at,
          isArchived: b.is_archived ? 1 : 0,
          sharedKeyB64: b.visibility === 'shared' ? b.book_key_b64 : undefined,
          memberPublicKeys,
          keyEnvelopes,
          pendingPush: Boolean(b.pending_push),
        });
      }
      return out;
    },

    onRemoteScopeEnvelope(header: RemoteBookEnvelopeHeader): EnvelopeAclEvaluation {
      const uname = accounts.getCurrentUsername();
      if (!uname) return { changed: false, skipDecrypt: true };
      return books.evaluateRemoteBookEnvelope(header, uname);
    },

    onScopeSharedKeyUnwrapped(scopeUuid: string, sharedKeyB64: string, sharingUpdatedAt?: string): boolean {
      return books.adoptSharedKeyIfNewer(scopeUuid, sharedKeyB64, sharingUpdatedAt || '');
    },

    clearScopePendingPush(scopeUuid: string): void {
      books.clearBookPendingPush(scopeUuid);
    },
  };
}
