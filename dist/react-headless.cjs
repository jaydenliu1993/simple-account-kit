'use strict';

var react = require('react');

// packages/react-headless/src/index.ts
function useAccountSession(actions) {
  const [busy, setBusy] = react.useState(false);
  const [error, setError] = react.useState("");
  const [notice, setNotice] = react.useState("");
  const login = react.useCallback(
    async (username, password) => {
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await actions.login(username, password);
        if (!res.ok) setError(res.message || "\u767B\u5F55\u5931\u8D25");
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions]
  );
  const register = react.useCallback(
    async (input) => {
      if (!actions.register) return { ok: false, message: "\u672A\u542F\u7528\u6CE8\u518C\u529F\u80FD" };
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await actions.register(input);
        if (!res.ok) setError(res.message || "\u6CE8\u518C\u5931\u8D25");
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions]
  );
  const pullCloudAccounts = react.useCallback(async () => {
    if (!actions.pullCloudAccounts) return { ok: false, message: "\u672A\u914D\u7F6E\u4E91\u7AEF\u62C9\u53D6" };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await actions.pullCloudAccounts();
      if (res.ok) setNotice(res.message || `\u5DF2\u540C\u6B65\u4E91\u7AEF\u8D26\u53F7\uFF08\u66F4\u65B0 ${res.merged ?? 0} \u4E2A\uFF09`);
      else setError(res.message || "\u62C9\u53D6\u4E91\u7AEF\u8D26\u53F7\u5931\u8D25");
      return res;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      return { ok: false, message: msg };
    } finally {
      setBusy(false);
    }
  }, [actions]);
  const resetLocalPassword = react.useCallback(
    async (input) => {
      if (!actions.resetLocalPassword) return { ok: false, message: "\u672A\u542F\u7528\u672C\u673A\u5BC6\u7801\u91CD\u7F6E" };
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await actions.resetLocalPassword(input);
        if (res.ok) setNotice(res.message || "\u5BC6\u7801\u5DF2\u91CD\u7F6E");
        else setError(res.message || "\u91CD\u7F6E\u5931\u8D25");
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions]
  );
  const resetLocalState = react.useCallback(
    async (confirmPhrase) => {
      if (!actions.resetLocalState) return { ok: false, message: "\u672A\u542F\u7528\u672C\u673A\u521D\u59CB\u5316" };
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await actions.resetLocalState(confirmPhrase);
        if (res.ok) setNotice(res.message || "\u672C\u673A\u72B6\u6001\u5DF2\u521D\u59CB\u5316");
        else setError(res.message || "\u521D\u59CB\u5316\u5931\u8D25");
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions]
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
    resetLocalState
  };
}
function useBookSharingDraft({ book, accounts, onSave }) {
  const [visibility, setVisibility] = react.useState(book.visibility);
  const [roles, setRoles] = react.useState(() => {
    const initial = {};
    for (const acc of accounts) {
      if (acc.id === book.owner_account_id) continue;
      const hit = book.shared_members.find((m) => m.account_id === acc.id);
      initial[acc.id] = hit && hit.role !== "owner" ? hit.role : "none";
    }
    return initial;
  });
  const [saving, setSaving] = react.useState(false);
  const candidates = react.useMemo(
    () => accounts.filter((a) => a.id !== book.owner_account_id),
    [accounts, book.owner_account_id]
  );
  const setMemberRole = react.useCallback((accountId, role) => {
    setRoles((prev) => ({ ...prev, [accountId]: role }));
  }, []);
  const save = react.useCallback(async () => {
    setSaving(true);
    try {
      const grants = [];
      if (visibility === "shared") {
        for (const [accountId, role] of Object.entries(roles)) {
          if (role === "editor" || role === "viewer") grants.push({ account_id: accountId, role });
        }
      }
      await onSave(book.id, visibility, grants);
    } finally {
      setSaving(false);
    }
  }, [book.id, onSave, roles, visibility]);
  return { visibility, setVisibility, roles, setMemberRole, candidates, saving, save };
}
function useBookTransferDraft({ book, accounts, onTransfer }) {
  const candidates = react.useMemo(
    () => accounts.filter((a) => a.id !== book.owner_account_id),
    [accounts, book.owner_account_id]
  );
  const [targetAccountId, setTargetAccountId] = react.useState(candidates[0]?.id ?? "");
  const [keepOldOwnerRole, setKeepOldOwnerRole] = react.useState("editor");
  const [saving, setSaving] = react.useState(false);
  const submit = react.useCallback(async () => {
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
function useAccountSecurity(actions) {
  const [busy, setBusy] = react.useState(false);
  const [error, setError] = react.useState("");
  const [notice, setNotice] = react.useState("");
  const changePassword = react.useCallback(
    async (oldPassword, newPassword) => {
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await actions.changePassword(oldPassword, newPassword);
        if (res.ok) setNotice(res.message || "\u5BC6\u7801\u4FEE\u6539\u6210\u529F");
        else setError(res.message || "\u5BC6\u7801\u4FEE\u6539\u5931\u8D25");
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions]
  );
  const deleteSelfAccount = react.useCallback(
    async (confirmPassword) => {
      if (!actions.deleteSelfAccount) return { ok: false, message: "\u672A\u542F\u7528\u8D26\u53F7\u6CE8\u9500\u529F\u80FD" };
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await actions.deleteSelfAccount(confirmPassword);
        if (res.ok) setNotice(res.message || "\u8D26\u53F7\u5DF2\u6CE8\u9500");
        else setError(res.message || "\u8D26\u53F7\u6CE8\u9500\u5931\u8D25");
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions]
  );
  const resetLocalState = react.useCallback(
    async (confirmPhrase) => {
      if (!actions.resetLocalState) return { ok: false, message: "\u672A\u542F\u7528\u672C\u673A\u521D\u59CB\u5316" };
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await actions.resetLocalState(confirmPhrase);
        if (res.ok) setNotice(res.message || "\u672C\u673A\u6570\u636E\u5DF2\u521D\u59CB\u5316");
        else setError(res.message || "\u672C\u673A\u521D\u59CB\u5316\u5931\u8D25");
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        return { ok: false, message: msg };
      } finally {
        setBusy(false);
      }
    },
    [actions]
  );
  return { busy, error, notice, setError, setNotice, changePassword, deleteSelfAccount, resetLocalState };
}

exports.useAccountSecurity = useAccountSecurity;
exports.useAccountSession = useAccountSession;
exports.useBookSharingDraft = useBookSharingDraft;
exports.useBookTransferDraft = useBookTransferDraft;
