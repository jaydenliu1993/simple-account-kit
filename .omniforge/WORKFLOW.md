---
project: simple-account-kit-monorepo
stack_adapter: generic-monorepo
hot_reload: true
cross_family_adversarial: true
---

# OmniForge 多角色研发执行铁律 (simple-account-kit SOP)

1. **国际化商业化第一原则**：遵循国际一流商业身份与权限底座规范（Clerk / Apple HIG / 1Password 零知识密钥架构），支持自助改密、自助注销、本机初始化、管理员全成员内联管控，不做冗余拼凑按钮。
2. **契约与边界红线**：严禁修改 `readonly_paths` 中的冻结契约（`packages/core/src/types.ts`、`packages/core/src/rbac.ts`）与独立验收测试（`tests/**`）；严禁越界改动非自身负责目录。
3. **跨端纯净性与零耦合**：`packages/core` 仅依赖标准 WebCrypto，绝不引入 `node:*`、`electron` 或对 `simple-sync-kit` 的运行时硬依赖；SQLite 适配严格收口在 `packages/sqlite`。
4. **密钥与防重铁律**：
   - `wrapped_umk` 使用 PBKDF2 `KEK` 加密，`wrapped_private_key` 使用 `UMK` 加密（与 `simple-sync-kit` 字节级兼容）。
   - 共享/权限变更与所有权转移必须轮换 256-bit `book_key_b64` 并标记 `pending_push: true`。
   - 跨账本迁移必须双端写入/清理防复活墓碑；账本去重与 `mergeAuthSnapshot` 必须严格幂等（重复执行 0 变更、0 重复行）。
5. **高质量退出纪律**：完成代码与测试后由 OmniForge 外层确定性门禁统一执行 `npm run typecheck && npm run build && npm run verify:dist && npm test` 与 GitHub Actions CI 验绿。
