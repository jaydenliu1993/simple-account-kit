'use strict';

var react = require('react');
var reactHeadless_cjs = require('./react-headless.cjs');
var jsxRuntime = require('react/jsx-runtime');

// packages/react-ui/src/styles.ts
var STYLE_ID = "sak-react-ui-styles";
var SIMPLE_ACCOUNT_BASE_CSS = `
:where(:root), :where([data-sak-theme="light"]) {
  --sak-bg: #ffffff;
  --sak-surface: #f8fafc;
  --sak-border: #e2e8f0;
  --sak-text: #0f172a;
  --sak-muted: #64748b;
  --sak-primary: #0d9488;
  --sak-primary-fg: #ffffff;
  --sak-danger: #dc2626;
  --sak-radius: 12px;
}
@media (prefers-color-scheme: dark) {
  :where(:root:not([data-sak-theme="light"])) {
    --sak-bg: #0f172a;
    --sak-surface: #1e293b;
    --sak-border: #334155;
    --sak-text: #f8fafc;
    --sak-muted: #94a3b8;
    --sak-primary: #14b8a6;
    --sak-primary-fg: #042f2e;
    --sak-danger: #f87171;
  }
}
:where([data-sak-theme="dark"]) {
  --sak-bg: #0f172a;
  --sak-surface: #1e293b;
  --sak-border: #334155;
  --sak-text: #f8fafc;
  --sak-muted: #94a3b8;
  --sak-primary: #14b8a6;
  --sak-primary-fg: #042f2e;
  --sak-danger: #f87171;
}
.sak-root { font-family: system-ui, -apple-system, sans-serif; color: var(--sak-text); }
.sak-card { background: var(--sak-bg); border: 1px solid var(--sak-border); border-radius: var(--sak-radius); padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.sak-title { margin: 0; font-size: 16px; font-weight: 700; color: var(--sak-text); }
.sak-muted { margin: 0; font-size: 12px; color: var(--sak-muted); }
.sak-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 500; color: var(--sak-text); }
.sak-input, .sak-select { padding: 8px 10px; border: 1px solid var(--sak-border); border-radius: 8px; background: var(--sak-bg); color: var(--sak-text); font-size: 13px; }
.sak-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.sak-btn { padding: 7px 14px; border-radius: 8px; border: 1px solid var(--sak-border); background: var(--sak-bg); color: var(--sak-text); font-size: 13px; font-weight: 600; cursor: pointer; }
.sak-btn[data-variant="primary"] { background: var(--sak-primary); border-color: var(--sak-primary); color: var(--sak-primary-fg); }
.sak-btn[data-variant="danger"] { color: var(--sak-danger); border-color: color-mix(in srgb, var(--sak-danger) 40%, var(--sak-border)); }
.sak-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.sak-alert { padding: 8px 12px; border-radius: 8px; font-size: 12px; background: var(--sak-surface); border: 1px solid var(--sak-border); }
.sak-alert[data-tone="danger"] { color: var(--sak-danger); border-color: color-mix(in srgb, var(--sak-danger) 40%, var(--sak-border)); }
.sak-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.45); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 60; }
.sak-dialog { width: min(480px, 100%); max-height: 90vh; overflow: auto; }
`;
function injectSimpleAccountStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = SIMPLE_ACCOUNT_BASE_CSS;
  document.head.insertBefore(el, document.head.firstChild);
}
function LoginPanel(props) {
  const { appName, initialUsername = "", allowRegister = true, theme, disableAutoStyles } = props;
  const session = reactHeadless_cjs.useAccountSession(props);
  const [mode, setMode] = react.useState("login");
  const [username, setUsername] = react.useState(initialUsername);
  const [password, setPassword] = react.useState("");
  const [displayName, setDisplayName] = react.useState("");
  const [resetMode, setResetMode] = react.useState("admin_auth");
  const [adminPassword, setAdminPassword] = react.useState("");
  const [confirmPhrase, setConfirmPhrase] = react.useState("");
  react.useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);
  const themeAttr = theme && theme !== "auto" ? theme : void 0;
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === "login") {
      await session.login(username, password);
    } else if (mode === "register") {
      await session.register({ username, password, display_name: displayName || void 0 });
    } else {
      const res = await session.resetLocalPassword({
        username,
        new_password: password,
        mode: resetMode,
        admin_password: adminPassword || void 0,
        confirm_phrase: confirmPhrase || void 0
      });
      if (res.ok) {
        setPassword("");
        setMode("login");
      }
    }
  };
  return /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-root", "data-sak-theme": themeAttr, children: /* @__PURE__ */ jsxRuntime.jsxs("form", { className: "sak-card", onSubmit: (e) => void handleSubmit(e), children: [
    /* @__PURE__ */ jsxRuntime.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntime.jsx("h2", { className: "sak-title", children: appName }),
      /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sak-muted", children: mode === "login" ? "\u767B\u5F55\u672C\u5730\u8D26\u53F7" : mode === "register" ? "\u6CE8\u518C\u65B0\u6210\u5458\u8D26\u53F7" : "\u672C\u673A\u5BC6\u7801\u91CD\u7F6E\uFF08\u4FDD\u7559\u5168\u90E8\u672C\u5730\u6570\u636E\uFF09" })
    ] }),
    session.error ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", "data-tone": "danger", role: "alert", children: session.error }) : null,
    session.notice ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", role: "status", children: session.notice }) : null,
    /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
      "\u767B\u5F55\u8D26\u53F7",
      /* @__PURE__ */ jsxRuntime.jsx(
        "input",
        {
          className: "sak-input",
          value: username,
          onChange: (e) => setUsername(e.target.value),
          placeholder: "\u8F93\u5165\u8D26\u53F7\u540D",
          autoComplete: "username"
        }
      )
    ] }),
    mode === "register" ? /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
      "\u663E\u793A\u6635\u79F0",
      /* @__PURE__ */ jsxRuntime.jsx(
        "input",
        {
          className: "sak-input",
          value: displayName,
          onChange: (e) => setDisplayName(e.target.value),
          placeholder: "\u53EF\u9009\uFF0C\u9ED8\u8BA4\u540C\u8D26\u53F7\u540D"
        }
      )
    ] }) : null,
    /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
      mode === "reset" ? "\u65B0\u5BC6\u7801\uFF08\u81F3\u5C11 6 \u4F4D\uFF09" : "\u5BC6\u7801",
      /* @__PURE__ */ jsxRuntime.jsx(
        "input",
        {
          className: "sak-input",
          type: "password",
          value: password,
          onChange: (e) => setPassword(e.target.value),
          placeholder: "\u8BF7\u8F93\u5165\u5BC6\u7801",
          autoComplete: mode === "login" ? "current-password" : "new-password"
        }
      )
    ] }),
    mode === "reset" ? /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
      /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
        "\u91CD\u7F6E\u65B9\u5F0F",
        /* @__PURE__ */ jsxRuntime.jsxs(
          "select",
          {
            className: "sak-select",
            value: resetMode,
            onChange: (e) => setResetMode(e.target.value),
            children: [
              /* @__PURE__ */ jsxRuntime.jsx("option", { value: "admin_auth", children: "\u7BA1\u7406\u5458\u5BC6\u7801\u9A8C\u8BC1\u91CD\u7F6E" }),
              /* @__PURE__ */ jsxRuntime.jsx("option", { value: "local_emergency", children: "\u672C\u673A\u7D27\u6025\u91CD\u7F6E\uFF08\u81EA\u52A8\u5907\u4EFD\uFF09" })
            ]
          }
        )
      ] }),
      resetMode === "admin_auth" ? /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
        "\u7BA1\u7406\u5458\u5BC6\u7801",
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            className: "sak-input",
            type: "password",
            value: adminPassword,
            onChange: (e) => setAdminPassword(e.target.value)
          }
        )
      ] }) : /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
        "\u786E\u8BA4\u53E3\u4EE4\uFF08\u8F93\u5165 RESET \u6216\u76EE\u6807\u8D26\u53F7\u540D\uFF09",
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            className: "sak-input",
            value: confirmPhrase,
            onChange: (e) => setConfirmPhrase(e.target.value),
            placeholder: "RESET"
          }
        )
      ] })
    ] }) : null,
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
      /* @__PURE__ */ jsxRuntime.jsx("button", { type: "submit", className: "sak-btn", "data-variant": "primary", disabled: session.busy, children: session.busy ? "\u5904\u7406\u4E2D\u2026" : mode === "login" ? "\u767B\u5F55" : mode === "register" ? "\u6CE8\u518C\u5E76\u767B\u5F55" : "\u786E\u8BA4\u91CD\u7F6E\u5BC6\u7801" }),
      props.pullCloudAccounts && mode === "login" ? /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", disabled: session.busy, onClick: () => void session.pullCloudAccounts(), children: "\u4ECE\u4E91\u7AEF\u62C9\u53D6\u8D26\u53F7" }) : null
    ] }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
      allowRegister && mode !== "register" ? /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setMode("register"), children: "\u6CE8\u518C\u65B0\u8D26\u53F7" }) : null,
      props.resetLocalPassword && mode !== "reset" ? /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setMode("reset"), children: "\u5FD8\u8BB0\u5BC6\u7801 / \u672C\u673A\u91CD\u7F6E" }) : null,
      mode !== "login" ? /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setMode("login"), children: "\u8FD4\u56DE\u767B\u5F55" }) : null
    ] })
  ] }) });
}
function BookSharingModal({ book, accounts, onSave, onClose, theme, disableAutoStyles }) {
  const draft = reactHeadless_cjs.useBookSharingDraft({ book, accounts, onSave });
  react.useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);
  const themeAttr = theme && theme !== "auto" ? theme : void 0;
  return /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-root sak-backdrop", "data-sak-theme": themeAttr, role: "dialog", "aria-modal": "true", "aria-label": "\u8D26\u672C\u5171\u4EAB\u4E0E\u6743\u9650", children: /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-card sak-dialog", children: [
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
      /* @__PURE__ */ jsxRuntime.jsxs("h3", { className: "sak-title", children: [
        "\u5171\u4EAB\u4E0E\u6743\u9650\uFF1A",
        book.name
      ] }),
      /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: onClose, children: "\u5173\u95ED" })
    ] }),
    /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
      "\u53EF\u89C1\u8303\u56F4",
      /* @__PURE__ */ jsxRuntime.jsxs(
        "select",
        {
          className: "sak-select",
          value: draft.visibility,
          onChange: (e) => draft.setVisibility(e.target.value),
          children: [
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "private", children: "\u4EC5\u6240\u6709\u8005\u79C1\u6709\uFF08\u81EA\u52A8\u8F6E\u6362\u5BC6\u94A5\u5E76\u64A4\u9500\u5171\u4EAB\uFF09" }),
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "shared", children: "\u5171\u4EAB\u534F\u4F5C\uFF08\u6309\u6210\u5458\u6388\u6743\u7F16\u8F91\u6216\u53EA\u8BFB\uFF09" })
          ]
        }
      )
    ] }),
    draft.visibility === "shared" ? /* @__PURE__ */ jsxRuntime.jsx("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: draft.candidates.length === 0 ? /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sak-muted", children: "\u6682\u65E0\u5176\u4ED6\u5BB6\u5EAD/\u56E2\u961F\u8D26\u53F7\u53EF\u6388\u6743\u3002" }) : draft.candidates.map((acc) => /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
      /* @__PURE__ */ jsxRuntime.jsxs("span", { children: [
        acc.display_name,
        " (@",
        acc.username,
        ")"
      ] }),
      /* @__PURE__ */ jsxRuntime.jsxs(
        "select",
        {
          className: "sak-select",
          "aria-label": `${acc.username} \u6743\u9650`,
          value: draft.roles[acc.id] ?? "none",
          onChange: (e) => draft.setMemberRole(acc.id, e.target.value),
          children: [
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "none", children: "\u4E0D\u5171\u4EAB" }),
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "editor", children: "\u53EF\u7F16\u8F91" }),
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "viewer", children: "\u4EC5\u67E5\u770B" })
          ]
        }
      )
    ] }, acc.id)) }) : null,
    /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sak-muted", children: "\u4FDD\u5B58\u540E\u5C06\u81EA\u52A8\u8F6E\u6362\u8D26\u672C\u5171\u4EAB\u52A0\u5BC6\u5BC6\u94A5\uFF0C\u88AB\u79FB\u9664\u6210\u5458\u65E0\u6CD5\u89E3\u5BC6\u540E\u7EED\u65B0\u589E\u5206\u7247\u3002" }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", style: { justifyContent: "flex-end" }, children: [
      /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: onClose, children: "\u53D6\u6D88" }),
      /* @__PURE__ */ jsxRuntime.jsx(
        "button",
        {
          type: "button",
          className: "sak-btn",
          "data-variant": "primary",
          disabled: draft.saving,
          onClick: () => void draft.save().then(onClose),
          children: draft.saving ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u6743\u9650"
        }
      )
    ] })
  ] }) });
}
function BookTransferModal({ book, accounts, onTransfer, onClose, theme, disableAutoStyles }) {
  const draft = reactHeadless_cjs.useBookTransferDraft({ book, accounts, onTransfer });
  react.useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);
  const themeAttr = theme && theme !== "auto" ? theme : void 0;
  return /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-root sak-backdrop", "data-sak-theme": themeAttr, role: "dialog", "aria-modal": "true", "aria-label": "\u8F6C\u79FB\u8D26\u672C\u6240\u6709\u6743", children: /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-card sak-dialog", children: [
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
      /* @__PURE__ */ jsxRuntime.jsxs("h3", { className: "sak-title", children: [
        "\u8F6C\u79FB\u6240\u6709\u6743\uFF1A",
        book.name
      ] }),
      /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: onClose, children: "\u5173\u95ED" })
    ] }),
    /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
      "\u65B0\u6240\u6709\u8005\u8D26\u53F7",
      /* @__PURE__ */ jsxRuntime.jsx(
        "select",
        {
          className: "sak-select",
          value: draft.targetAccountId,
          onChange: (e) => draft.setTargetAccountId(e.target.value),
          children: draft.candidates.map((acc) => /* @__PURE__ */ jsxRuntime.jsxs("option", { value: acc.id, children: [
            acc.display_name,
            " (@",
            acc.username,
            ")"
          ] }, acc.id))
        }
      )
    ] }),
    /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
      "\u8F6C\u79FB\u540E\u539F\u6240\u6709\u8005\u4FDD\u7559\u6743\u9650",
      /* @__PURE__ */ jsxRuntime.jsxs(
        "select",
        {
          className: "sak-select",
          value: draft.keepOldOwnerRole,
          onChange: (e) => draft.setKeepOldOwnerRole(e.target.value),
          children: [
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "editor", children: "\u4FDD\u7559\u4E3A\u534F\u4F5C\u8005\uFF08\u53EF\u7F16\u8F91\uFF09" }),
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "viewer", children: "\u4FDD\u7559\u4E3A\u53EA\u8BFB\u6210\u5458" }),
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "none", children: "\u5B8C\u5168\u79FB\u4EA4\uFF08\u4E0D\u518D\u4FDD\u7559\u8BBF\u95EE\u6743\uFF09" })
          ]
        }
      )
    ] }),
    /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sak-muted", children: "\u8F6C\u79FB\u5C06\u81EA\u52A8\u8F6E\u6362\u5171\u4EAB\u5BC6\u94A5\u5E76\u7528\u65B0\u6240\u6709\u8005\u516C\u94A5\u5C01\u88C5\u4FE1\u5C01\uFF0C\u786E\u4FDD\u65B0\u6240\u6709\u8005\u591A\u7AEF\u540C\u6B65\u53EF\u76F4\u63A5\u89E3\u5BC6\u3002" }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", style: { justifyContent: "flex-end" }, children: [
      /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: onClose, children: "\u53D6\u6D88" }),
      /* @__PURE__ */ jsxRuntime.jsx(
        "button",
        {
          type: "button",
          className: "sak-btn",
          "data-variant": "primary",
          disabled: draft.saving || !draft.targetAccountId,
          onClick: () => void draft.submit().then(onClose),
          children: draft.saving ? "\u8F6C\u79FB\u4E2D\u2026" : "\u786E\u8BA4\u8F6C\u79FB"
        }
      )
    ] })
  ] }) });
}
function AccountAdminPanel({
  accounts,
  currentAccountId,
  createAccount,
  updateAccount,
  deleteAccount,
  theme,
  disableAutoStyles
}) {
  const [newUsername, setNewUsername] = react.useState("");
  const [newDisplay, setNewDisplay] = react.useState("");
  const [newPassword, setNewPassword] = react.useState("");
  const [newRole, setNewRole] = react.useState("member");
  const [status, setStatus] = react.useState("");
  react.useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);
  const themeAttr = theme && theme !== "auto" ? theme : void 0;
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-root sak-card", "data-sak-theme": themeAttr, children: [
    /* @__PURE__ */ jsxRuntime.jsx("h3", { className: "sak-title", children: "\u7BA1\u7406\u5458\u8D26\u53F7\u603B\u63A7" }),
    status ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", role: "status", children: status }) : null,
    /* @__PURE__ */ jsxRuntime.jsx("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: accounts.map((acc) => /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", style: { borderBottom: "1px solid var(--sak-border)", paddingBottom: 8 }, children: [
      /* @__PURE__ */ jsxRuntime.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntime.jsx("strong", { children: acc.display_name }),
        " ",
        /* @__PURE__ */ jsxRuntime.jsxs("span", { className: "sak-muted", children: [
          "@",
          acc.username,
          " \xB7 ",
          acc.system_role
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
        /* @__PURE__ */ jsxRuntime.jsx(
          "button",
          {
            type: "button",
            className: "sak-btn",
            onClick: async () => {
              const res = await updateAccount({ account_id: acc.id, display_name: acc.display_name });
              setStatus(res.message || "\u5DF2\u5237\u65B0\u8D26\u53F7");
            },
            children: "\u5237\u65B0"
          }
        ),
        !acc.is_default && acc.id !== currentAccountId ? /* @__PURE__ */ jsxRuntime.jsx(
          "button",
          {
            type: "button",
            className: "sak-btn",
            "data-variant": "danger",
            onClick: async () => {
              const res = await deleteAccount(acc.id);
              setStatus(res.message || "\u5DF2\u5220\u9664\u8D26\u53F7");
            },
            children: "\u5220\u9664"
          }
        ) : null
      ] })
    ] }, acc.id)) }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
      /* @__PURE__ */ jsxRuntime.jsx("input", { className: "sak-input", placeholder: "\u65B0\u8D26\u53F7\u540D", value: newUsername, onChange: (e) => setNewUsername(e.target.value) }),
      /* @__PURE__ */ jsxRuntime.jsx("input", { className: "sak-input", placeholder: "\u663E\u793A\u540D\u79F0", value: newDisplay, onChange: (e) => setNewDisplay(e.target.value) }),
      /* @__PURE__ */ jsxRuntime.jsx("input", { className: "sak-input", type: "password", placeholder: "\u521D\u59CB\u5BC6\u7801(>=6\u4F4D)", value: newPassword, onChange: (e) => setNewPassword(e.target.value) }),
      /* @__PURE__ */ jsxRuntime.jsxs("select", { className: "sak-select", value: newRole, onChange: (e) => setNewRole(e.target.value), children: [
        /* @__PURE__ */ jsxRuntime.jsx("option", { value: "member", children: "\u666E\u901A\u6210\u5458" }),
        /* @__PURE__ */ jsxRuntime.jsx("option", { value: "admin", children: "\u7BA1\u7406\u5458" })
      ] }),
      /* @__PURE__ */ jsxRuntime.jsx(
        "button",
        {
          type: "button",
          className: "sak-btn",
          "data-variant": "primary",
          onClick: async () => {
            const res = await createAccount({
              username: newUsername,
              password: newPassword,
              display_name: newDisplay || void 0,
              system_role: newRole
            });
            setStatus(res.message || (res.ok ? "\u5DF2\u521B\u5EFA" : "\u521B\u5EFA\u5931\u8D25"));
            if (res.ok) {
              setNewUsername("");
              setNewDisplay("");
              setNewPassword("");
            }
          },
          children: "\u65B0\u589E\u8D26\u53F7"
        }
      )
    ] })
  ] });
}

exports.AccountAdminPanel = AccountAdminPanel;
exports.BookSharingModal = BookSharingModal;
exports.BookTransferModal = BookTransferModal;
exports.LoginPanel = LoginPanel;
exports.SIMPLE_ACCOUNT_BASE_CSS = SIMPLE_ACCOUNT_BASE_CSS;
exports.injectSimpleAccountStyles = injectSimpleAccountStyles;
