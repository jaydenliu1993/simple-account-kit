# simple-account-kit

Universal Local-First **Account, Keyring, RBAC, Book Sharing, Ownership Transfer & Cross-Book Record Migration SDK** for the Simple-series ecosystem (`SimpleWell`, `SimpleLedger`, and future `Simple*` apps).

Designed as a standalone pillar alongside **`simple-sync-kit`** (sync transport & storage) and **`simple-ai-kit`** (multi-provider AI vision/document recognition), with zero circular dependencies.

## Package Exports

- `simple-account-kit/core` — 100% platform-agnostic WebCrypto identity, PBKDF2 + legacy hash upgrade, UMK + RSA-OAEP-2048 keyring, lossless password change, admin console, dual-mode local password reset, RBAC guards, private ⇄ shared conversion with SMK rotation, ownership transfer (`pending_push` + forced shared envelope), anti-tamper outer-envelope ACL state machine, anti-resurrection cross-book record migration, book UUID reconciliation, offline share packages, and zero-coupling `createSyncAccountBridge`.
- `simple-account-kit/sqlite` — Reusable SQLite / `sql.js` DDL schema and `SqlAccountStore` / `SqlBookStore` adapters.
- `simple-account-kit/react-headless` — `useAccountSession`, `useBookSharingDraft`, `useBookTransferDraft`.
- `simple-account-kit/react-ui` — Themeable (`theme="light" | "dark" | "auto"`) `LoginPanel`, `AccountAdminPanel`, `BookSharingModal`, `BookTransferModal`.

## Scripts

```bash
npm run verify:all   # tsc -b + dual ESM/CJS/DTS dist build + dist verification + Vitest suite
```
