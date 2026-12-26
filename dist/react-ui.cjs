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
.sak-subpanel { padding: 12px; border-radius: 10px; background: var(--sak-surface); border: 1px solid var(--sak-border); display: flex; flex-direction: column; gap: 10px; }
.sak-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }
.sak-avatar-dot { width: 12px; height: 12px; border-radius: 999px; display: inline-block; flex-shrink: 0; }
.sak-swatch { width: 22px; height: 22px; border-radius: 999px; border: 2px solid transparent; cursor: pointer; padding: 0; }
.sak-swatch[data-active="true"] { border-color: var(--sak-text); transform: scale(1.08); }
`;
function injectSimpleAccountStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = SIMPLE_ACCOUNT_BASE_CSS;
  document.head.insertBefore(el, document.head.firstChild);
}
var ACCOUNT_AVATAR_SWATCHES = [
  "#0D9488",
  "#0EA5E9",
  "#6366F1",
  "#EC4899",
  "#F59E0B",
  "#10B981",
  "#EF4444",
  "#8B5CF6"
];
function LoginPanel(props) {
  const { appName, initialUsername = "", allowRegister = true, theme, disableAutoStyles } = props;
  const session = reactHeadless_cjs.useAccountSession(props);
  const [mode, setMode] = react.useState("login");
  const [username, setUsername] = react.useState(initialUsername);
  const [password, setPassword] = react.useState("");
  const [showPassword, setShowPassword] = react.useState(false);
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
    } else if (resetMode === "factory_reset") {
      const res = await session.resetLocalState(confirmPhrase);
      if (res.ok) {
        setPassword("");
        setConfirmPhrase("");
        setMode("login");
      }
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
      /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sak-muted", children: mode === "login" ? "\u767B\u5F55\u672C\u5730\u8D26\u53F7" : mode === "register" ? "\u6CE8\u518C\u65B0\u6210\u5458\u8D26\u53F7" : resetMode === "factory_reset" ? "\u672C\u673A\u521D\u59CB\u5316\uFF08\u6E05\u7A7A\u672C\u673A\u8D26\u53F7\u4E0E\u7F13\u5B58\uFF0C\u4EE5\u4FBF\u91CD\u65B0\u914D\u5BF9\u62C9\u53D6\u4E91\u7AEF\uFF09" : "\u672C\u673A\u5BC6\u7801\u91CD\u7F6E\uFF08\u4FDD\u7559\u5168\u90E8\u672C\u5730\u6570\u636E\uFF09" })
    ] }),
    session.error ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", "data-tone": "danger", role: "alert", children: session.error }) : null,
    session.notice ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", role: "status", children: session.notice }) : null,
    !(mode === "reset" && resetMode === "factory_reset") ? /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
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
    ] }) : null,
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
    !(mode === "reset" && resetMode === "factory_reset") ? /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
      mode === "reset" ? "\u65B0\u5BC6\u7801\uFF08\u81F3\u5C11 6 \u4F4D\uFF09" : "\u5BC6\u7801",
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", style: { flexWrap: "nowrap" }, children: [
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            className: "sak-input",
            style: { flex: 1 },
            type: showPassword ? "text" : "password",
            value: password,
            onChange: (e) => setPassword(e.target.value),
            placeholder: "\u8BF7\u8F93\u5165\u5BC6\u7801",
            autoComplete: mode === "login" ? "current-password" : "new-password"
          }
        ),
        /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setShowPassword((v) => !v), children: showPassword ? "\u9690\u85CF" : "\u663E\u793A" })
      ] })
    ] }) : null,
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
              /* @__PURE__ */ jsxRuntime.jsx("option", { value: "local_emergency", children: "\u672C\u673A\u7D27\u6025\u91CD\u7F6E\uFF08\u81EA\u52A8\u5907\u4EFD\uFF09" }),
              props.resetLocalState ? /* @__PURE__ */ jsxRuntime.jsx("option", { value: "factory_reset", children: "\u672C\u673A\u521D\u59CB\u5316\uFF08\u6E05\u7A7A\u672C\u5730\u914D\u7F6E\u4E0E\u8D26\u53F7\uFF09" }) : null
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
        resetMode === "factory_reset" ? "\u786E\u8BA4\u53E3\u4EE4\uFF08\u8F93\u5165 RESET \u6216 \u521D\u59CB\u5316\uFF09" : "\u786E\u8BA4\u53E3\u4EE4\uFF08\u8F93\u5165 RESET \u6216\u76EE\u6807\u8D26\u53F7\u540D\uFF09",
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
      /* @__PURE__ */ jsxRuntime.jsx(
        "button",
        {
          type: "submit",
          className: "sak-btn",
          "data-variant": mode === "reset" && resetMode === "factory_reset" ? "danger" : "primary",
          disabled: session.busy,
          children: session.busy ? "\u5904\u7406\u4E2D\u2026" : mode === "login" ? "\u767B\u5F55" : mode === "register" ? "\u6CE8\u518C\u5E76\u767B\u5F55" : resetMode === "factory_reset" ? "\u786E\u8BA4\u672C\u673A\u521D\u59CB\u5316" : "\u786E\u8BA4\u91CD\u7F6E\u5BC6\u7801"
        }
      ),
      props.pullCloudAccounts && mode === "login" ? /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", disabled: session.busy, onClick: () => void session.pullCloudAccounts(), children: "\u4ECE\u4E91\u7AEF\u62C9\u53D6\u8D26\u53F7" }) : null
    ] }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
      allowRegister && mode !== "register" ? /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setMode("register"), children: "\u6CE8\u518C\u65B0\u8D26\u53F7" }) : null,
      (props.resetLocalPassword || props.resetLocalState) && mode !== "reset" ? /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setMode("reset"), children: "\u5FD8\u8BB0\u5BC6\u7801 / \u672C\u673A\u91CD\u7F6E" }) : null,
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
  minPasswordLength = 6,
  createAccount,
  updateAccount,
  deleteAccount,
  theme,
  disableAutoStyles
}) {
  const [editingId, setEditingId] = react.useState(null);
  const [editUsername, setEditUsername] = react.useState("");
  const [editDisplay, setEditDisplay] = react.useState("");
  const [editColor, setEditColor] = react.useState(ACCOUNT_AVATAR_SWATCHES[0]);
  const [editRole, setEditRole] = react.useState("member");
  const [editPassword, setEditPassword] = react.useState("");
  const [editConfirmPassword, setEditConfirmPassword] = react.useState("");
  const [showEditPassword, setShowEditPassword] = react.useState(false);
  const [newUsername, setNewUsername] = react.useState("");
  const [newDisplay, setNewDisplay] = react.useState("");
  const [newColor, setNewColor] = react.useState(ACCOUNT_AVATAR_SWATCHES[1]);
  const [newPassword, setNewPassword] = react.useState("");
  const [newConfirmPassword, setNewConfirmPassword] = react.useState("");
  const [showNewPassword, setShowNewPassword] = react.useState(false);
  const [newRole, setNewRole] = react.useState("member");
  const [busy, setBusy] = react.useState(false);
  const [status, setStatus] = react.useState("");
  const [error, setError] = react.useState("");
  react.useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);
  const themeAttr = theme && theme !== "auto" ? theme : void 0;
  const startEdit = (acc) => {
    setEditingId(acc.id);
    setEditUsername(acc.username);
    setEditDisplay(acc.display_name);
    setEditColor(acc.avatar_color || ACCOUNT_AVATAR_SWATCHES[0]);
    setEditRole(acc.system_role);
    setEditPassword("");
    setEditConfirmPassword("");
    setShowEditPassword(false);
    setError("");
    setStatus("");
  };
  const handleSaveEdit = async (acc) => {
    setError("");
    setStatus("");
    if (editPassword.length > 0) {
      if (editPassword.length < minPasswordLength) {
        setError(`\u65B0\u5BC6\u7801\u957F\u5EA6\u4E0D\u80FD\u5C11\u4E8E ${minPasswordLength} \u4F4D`);
        return;
      }
      if (editPassword !== editConfirmPassword) {
        setError("\u4E24\u6B21\u8F93\u5165\u7684\u65B0\u5BC6\u7801\u4E0D\u4E00\u81F4");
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
        system_role: acc.is_default ? "admin" : editRole,
        new_password: editPassword.length > 0 ? editPassword : void 0
      });
      if (res.ok) {
        setStatus(res.message || `\u5DF2\u66F4\u65B0\u8D26\u53F7\u300C${editDisplay.trim() || acc.username}\u300D`);
        setEditingId(null);
      } else {
        setError(res.message || "\u66F4\u65B0\u8D26\u53F7\u5931\u8D25");
      }
    } finally {
      setBusy(false);
    }
  };
  const handleCreate = async () => {
    setError("");
    setStatus("");
    if (newUsername.trim().length < 2) {
      setError("\u767B\u5F55\u8D26\u53F7\u81F3\u5C11\u9700\u8981 2 \u4E2A\u5B57\u7B26");
      return;
    }
    if (newPassword.length < minPasswordLength) {
      setError(`\u521D\u59CB\u5BC6\u7801\u957F\u5EA6\u4E0D\u80FD\u5C11\u4E8E ${minPasswordLength} \u4F4D`);
      return;
    }
    if (newConfirmPassword.length > 0 && newPassword !== newConfirmPassword) {
      setError("\u4E24\u6B21\u8F93\u5165\u7684\u521D\u59CB\u5BC6\u7801\u4E0D\u4E00\u81F4");
      return;
    }
    setBusy(true);
    try {
      const res = await createAccount({
        username: newUsername.trim(),
        password: newPassword,
        display_name: newDisplay.trim() || void 0,
        avatar_color: newColor,
        system_role: newRole
      });
      if (res.ok) {
        setStatus(res.message || "\u5DF2\u521B\u5EFA\u65B0\u8D26\u53F7");
        setNewUsername("");
        setNewDisplay("");
        setNewPassword("");
        setNewConfirmPassword("");
      } else {
        setError(res.message || "\u521B\u5EFA\u5931\u8D25");
      }
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-root sak-card", "data-sak-theme": themeAttr, children: [
    /* @__PURE__ */ jsxRuntime.jsx("h3", { className: "sak-title", children: "\u7BA1\u7406\u5458\u8D26\u53F7\u603B\u63A7" }),
    error ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", "data-tone": "danger", role: "alert", children: error }) : null,
    status ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", role: "status", children: status }) : null,
    /* @__PURE__ */ jsxRuntime.jsx("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, children: accounts.map((acc) => {
      const isEditing = editingId === acc.id;
      return /* @__PURE__ */ jsxRuntime.jsxs("div", { style: { borderBottom: "1px solid var(--sak-border)", paddingBottom: 10 }, children: [
        /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
          /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", style: { gap: 8 }, children: [
            /* @__PURE__ */ jsxRuntime.jsx("span", { className: "sak-avatar-dot", style: { background: acc.avatar_color } }),
            /* @__PURE__ */ jsxRuntime.jsx("strong", { children: acc.display_name }),
            /* @__PURE__ */ jsxRuntime.jsxs("span", { className: "sak-muted", children: [
              "@",
              acc.username,
              " \xB7 ",
              acc.system_role === "admin" ? "\u7BA1\u7406\u5458" : "\u6210\u5458",
              acc.is_default ? "\uFF08\u9ED8\u8BA4\uFF09" : ""
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
            /* @__PURE__ */ jsxRuntime.jsx(
              "button",
              {
                type: "button",
                className: "sak-btn",
                onClick: () => isEditing ? setEditingId(null) : startEdit(acc),
                children: isEditing ? "\u6536\u8D77\u7F16\u8F91" : "\u7F16\u8F91 / \u6539\u5BC6"
              }
            ),
            !acc.is_default && acc.id !== currentAccountId ? /* @__PURE__ */ jsxRuntime.jsx(
              "button",
              {
                type: "button",
                className: "sak-btn",
                "data-variant": "danger",
                disabled: busy,
                onClick: async () => {
                  setError("");
                  const res = await deleteAccount(acc.id);
                  if (res.ok) setStatus(res.message || "\u5DF2\u5220\u9664\u8D26\u53F7");
                  else setError(res.message || "\u5220\u9664\u5931\u8D25");
                },
                children: "\u5220\u9664"
              }
            ) : null
          ] })
        ] }),
        isEditing ? /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-subpanel", style: { marginTop: 10 }, children: [
          /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-grid-2", children: [
            /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
              "\u767B\u5F55\u8D26\u53F7",
              /* @__PURE__ */ jsxRuntime.jsx(
                "input",
                {
                  className: "sak-input",
                  "aria-label": "\u7F16\u8F91\u767B\u5F55\u8D26\u53F7",
                  value: editUsername,
                  disabled: acc.is_default,
                  onChange: (e) => setEditUsername(e.target.value)
                }
              )
            ] }),
            /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
              "\u663E\u793A\u6635\u79F0",
              /* @__PURE__ */ jsxRuntime.jsx(
                "input",
                {
                  className: "sak-input",
                  "aria-label": "\u7F16\u8F91\u663E\u793A\u6635\u79F0",
                  value: editDisplay,
                  onChange: (e) => setEditDisplay(e.target.value)
                }
              )
            ] }),
            /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
              "\u7CFB\u7EDF\u89D2\u8272",
              /* @__PURE__ */ jsxRuntime.jsxs(
                "select",
                {
                  className: "sak-select",
                  "aria-label": "\u7F16\u8F91\u7CFB\u7EDF\u89D2\u8272",
                  value: editRole,
                  disabled: acc.is_default,
                  onChange: (e) => setEditRole(e.target.value),
                  children: [
                    /* @__PURE__ */ jsxRuntime.jsx("option", { value: "member", children: "\u666E\u901A\u6210\u5458" }),
                    /* @__PURE__ */ jsxRuntime.jsx("option", { value: "admin", children: "\u7BA1\u7406\u5458" })
                  ]
                }
              )
            ] }),
            /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-field", children: [
              /* @__PURE__ */ jsxRuntime.jsx("span", { children: "\u5934\u50CF\u914D\u8272" }),
              /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-row", style: { justifyContent: "flex-start", gap: 6 }, children: ACCOUNT_AVATAR_SWATCHES.map((swatch) => /* @__PURE__ */ jsxRuntime.jsx(
                "button",
                {
                  type: "button",
                  className: "sak-swatch",
                  "aria-label": `\u9009\u62E9\u989C\u8272 ${swatch}`,
                  "data-active": editColor === swatch ? "true" : "false",
                  style: { background: swatch },
                  onClick: () => setEditColor(swatch)
                },
                swatch
              )) })
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-grid-2", children: [
            /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
              "\u91CD\u7F6E\u65B0\u5BC6\u7801\uFF08\u7559\u7A7A\u5219\u4E0D\u6539\u5BC6\uFF09",
              /* @__PURE__ */ jsxRuntime.jsx(
                "input",
                {
                  className: "sak-input",
                  type: showEditPassword ? "text" : "password",
                  placeholder: "\u7559\u7A7A\u5219\u4E0D\u4FEE\u6539\u5BC6\u7801",
                  value: editPassword,
                  onChange: (e) => setEditPassword(e.target.value)
                }
              )
            ] }),
            /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
              "\u786E\u8BA4\u65B0\u5BC6\u7801",
              /* @__PURE__ */ jsxRuntime.jsx(
                "input",
                {
                  className: "sak-input",
                  type: showEditPassword ? "text" : "password",
                  placeholder: "\u518D\u6B21\u8F93\u5165\u65B0\u5BC6\u7801",
                  value: editConfirmPassword,
                  onChange: (e) => setEditConfirmPassword(e.target.value)
                }
              )
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
            /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setShowEditPassword((v) => !v), children: showEditPassword ? "\u9690\u85CF\u5BC6\u7801" : "\u663E\u793A\u5BC6\u7801" }),
            /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
              /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setEditingId(null), children: "\u53D6\u6D88" }),
              /* @__PURE__ */ jsxRuntime.jsx(
                "button",
                {
                  type: "button",
                  className: "sak-btn",
                  "data-variant": "primary",
                  disabled: busy,
                  onClick: () => void handleSaveEdit(acc),
                  children: busy ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u4FEE\u6539"
                }
              )
            ] })
          ] })
        ] }) : null
      ] }, acc.id);
    }) }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-subpanel", children: [
      /* @__PURE__ */ jsxRuntime.jsx("strong", { style: { fontSize: 13 }, children: "\u65B0\u589E\u6210\u5458\u8D26\u53F7" }),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-grid-2", children: [
        /* @__PURE__ */ jsxRuntime.jsx("input", { className: "sak-input", placeholder: "\u65B0\u8D26\u53F7\u540D", value: newUsername, onChange: (e) => setNewUsername(e.target.value) }),
        /* @__PURE__ */ jsxRuntime.jsx("input", { className: "sak-input", placeholder: "\u663E\u793A\u540D\u79F0", value: newDisplay, onChange: (e) => setNewDisplay(e.target.value) }),
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            className: "sak-input",
            type: showNewPassword ? "text" : "password",
            placeholder: "\u521D\u59CB\u5BC6\u7801(>=6\u4F4D)",
            value: newPassword,
            onChange: (e) => setNewPassword(e.target.value)
          }
        ),
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            className: "sak-input",
            type: showNewPassword ? "text" : "password",
            placeholder: "\u786E\u8BA4\u521D\u59CB\u5BC6\u7801\uFF08\u53EF\u9009\u6821\u9A8C\uFF09",
            value: newConfirmPassword,
            onChange: (e) => setNewConfirmPassword(e.target.value)
          }
        ),
        /* @__PURE__ */ jsxRuntime.jsxs("select", { className: "sak-select", value: newRole, onChange: (e) => setNewRole(e.target.value), children: [
          /* @__PURE__ */ jsxRuntime.jsx("option", { value: "member", children: "\u666E\u901A\u6210\u5458" }),
          /* @__PURE__ */ jsxRuntime.jsx("option", { value: "admin", children: "\u7BA1\u7406\u5458" })
        ] }),
        /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-row", style: { justifyContent: "flex-start", gap: 6 }, children: ACCOUNT_AVATAR_SWATCHES.slice(0, 6).map((swatch) => /* @__PURE__ */ jsxRuntime.jsx(
          "button",
          {
            type: "button",
            className: "sak-swatch",
            "aria-label": `\u65B0\u8D26\u53F7\u914D\u8272 ${swatch}`,
            "data-active": newColor === swatch ? "true" : "false",
            style: { background: swatch },
            onClick: () => setNewColor(swatch)
          },
          swatch
        )) })
      ] }),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
        /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setShowNewPassword((v) => !v), children: showNewPassword ? "\u9690\u85CF\u521D\u59CB\u5BC6\u7801" : "\u663E\u793A\u521D\u59CB\u5BC6\u7801" }),
        /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", "data-variant": "primary", disabled: busy, onClick: () => void handleCreate(), children: "\u65B0\u589E\u8D26\u53F7" })
      ] })
    ] })
  ] });
}
function AccountSecurityPanel(props) {
  const { account, minPasswordLength = 6, theme, disableAutoStyles } = props;
  const sec = reactHeadless_cjs.useAccountSecurity(props);
  const [oldPassword, setOldPassword] = react.useState("");
  const [newPassword, setNewPassword] = react.useState("");
  const [confirmNewPassword, setConfirmNewPassword] = react.useState("");
  const [showPwd, setShowPwd] = react.useState(false);
  const [deletePassword, setDeletePassword] = react.useState("");
  const [resetPhrase, setResetPhrase] = react.useState("");
  react.useEffect(() => {
    if (!disableAutoStyles) injectSimpleAccountStyles();
  }, [disableAutoStyles]);
  const themeAttr = theme && theme !== "auto" ? theme : void 0;
  const handleChangePassword = async (e) => {
    e.preventDefault();
    sec.setError("");
    sec.setNotice("");
    if (newPassword.length < minPasswordLength) {
      sec.setError(`\u65B0\u5BC6\u7801\u957F\u5EA6\u4E0D\u80FD\u5C11\u4E8E ${minPasswordLength} \u4F4D`);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      sec.setError("\u4E24\u6B21\u8F93\u5165\u7684\u65B0\u5BC6\u7801\u4E0D\u4E00\u81F4");
      return;
    }
    const res = await sec.changePassword(oldPassword, newPassword);
    if (res.ok) {
      setOldPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    }
  };
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-root sak-card", "data-sak-theme": themeAttr, children: [
    /* @__PURE__ */ jsxRuntime.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntime.jsx("h3", { className: "sak-title", children: "\u8D26\u53F7\u5B89\u5168\u4E2D\u5FC3" }),
      /* @__PURE__ */ jsxRuntime.jsxs("p", { className: "sak-muted", children: [
        "\u5F53\u524D\u8D26\u53F7\uFF1A",
        account.display_name,
        " (@",
        account.username,
        ")"
      ] })
    ] }),
    sec.error ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", "data-tone": "danger", role: "alert", children: sec.error }) : null,
    sec.notice ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sak-alert", role: "status", children: sec.notice }) : null,
    /* @__PURE__ */ jsxRuntime.jsxs("form", { className: "sak-subpanel", onSubmit: (e) => void handleChangePassword(e), children: [
      /* @__PURE__ */ jsxRuntime.jsx("strong", { style: { fontSize: 13 }, children: "\u4FEE\u6539\u767B\u5F55\u5BC6\u7801\uFF08\u65E0\u635F\u91CD\u5305 UMK \u4E0E RSA \u5BC6\u94A5\uFF09" }),
      /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
        "\u5F53\u524D\u5BC6\u7801",
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            className: "sak-input",
            type: showPwd ? "text" : "password",
            placeholder: "\u8F93\u5165\u5F53\u524D\u5BC6\u7801",
            value: oldPassword,
            onChange: (e) => setOldPassword(e.target.value)
          }
        )
      ] }),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-grid-2", children: [
        /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
          "\u65B0\u5BC6\u7801\uFF08\u81F3\u5C11 ",
          minPasswordLength,
          " \u4F4D\uFF09",
          /* @__PURE__ */ jsxRuntime.jsx(
            "input",
            {
              className: "sak-input",
              type: showPwd ? "text" : "password",
              placeholder: "\u8F93\u5165\u65B0\u5BC6\u7801",
              value: newPassword,
              onChange: (e) => setNewPassword(e.target.value)
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "sak-field", children: [
          "\u786E\u8BA4\u65B0\u5BC6\u7801",
          /* @__PURE__ */ jsxRuntime.jsx(
            "input",
            {
              className: "sak-input",
              type: showPwd ? "text" : "password",
              placeholder: "\u518D\u6B21\u8F93\u5165\u65B0\u5BC6\u7801",
              value: confirmNewPassword,
              onChange: (e) => setConfirmNewPassword(e.target.value)
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
        /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sak-btn", onClick: () => setShowPwd((v) => !v), children: showPwd ? "\u9690\u85CF\u5BC6\u7801" : "\u663E\u793A\u5BC6\u7801" }),
        /* @__PURE__ */ jsxRuntime.jsx("button", { type: "submit", className: "sak-btn", "data-variant": "primary", disabled: sec.busy, children: sec.busy ? "\u5904\u7406\u4E2D\u2026" : "\u786E\u8BA4\u4FEE\u6539\u5BC6\u7801" })
      ] })
    ] }),
    props.deleteSelfAccount ? /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-subpanel", children: [
      /* @__PURE__ */ jsxRuntime.jsx("strong", { style: { fontSize: 13 }, children: "\u81EA\u52A9\u6CE8\u9500\u8D26\u53F7" }),
      account.is_default ? /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sak-muted", children: "\u9ED8\u8BA4\u7BA1\u7406\u5458\u8D26\u53F7\u53D7\u7CFB\u7EDF\u4FDD\u62A4\uFF0C\u4E0D\u53EF\u81EA\u52A9\u6CE8\u9500\u3002" }) : /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
        /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sak-muted", children: "\u6CE8\u9500\u540E\u5C06\u5F52\u6863\u79C1\u6709\u8D26\u672C\u3001\u64A4\u9500\u5171\u4EAB\u6388\u6743\u5E76\u5411\u5176\u4ED6\u540C\u6B65\u8BBE\u5907\u4F20\u64AD\u5220\u9664\u5893\u7891\u3002" }),
        /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
          /* @__PURE__ */ jsxRuntime.jsx(
            "input",
            {
              className: "sak-input",
              style: { flex: 1 },
              type: "password",
              placeholder: "\u8F93\u5165\u5F53\u524D\u5BC6\u7801\u4EE5\u786E\u8BA4\u6CE8\u9500",
              value: deletePassword,
              onChange: (e) => setDeletePassword(e.target.value)
            }
          ),
          /* @__PURE__ */ jsxRuntime.jsx(
            "button",
            {
              type: "button",
              className: "sak-btn",
              "data-variant": "danger",
              disabled: sec.busy || !deletePassword,
              onClick: () => void sec.deleteSelfAccount(deletePassword),
              children: "\u786E\u8BA4\u6CE8\u9500\u8D26\u53F7"
            }
          )
        ] })
      ] })
    ] }) : null,
    props.resetLocalState ? /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-subpanel", children: [
      /* @__PURE__ */ jsxRuntime.jsx("strong", { style: { fontSize: 13 }, children: "\u672C\u673A\u521D\u59CB\u5316\uFF08\u6062\u590D\u51FA\u5382\u72B6\u6001\uFF09" }),
      /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sak-muted", children: "\u6E05\u7A7A\u672C\u673A\u6240\u6709\u8D26\u53F7\u4E0E\u7F13\u5B58\u6570\u636E\uFF0C\u4E0D\u4F1A\u5220\u9664\u4E91\u7AEF\u5DF2\u540C\u6B65\u7684\u5386\u53F2\u5907\u4EFD\u3002" }),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sak-row", children: [
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            className: "sak-input",
            style: { flex: 1 },
            placeholder: "\u8F93\u5165 RESET \u6216 \u521D\u59CB\u5316 \u4EE5\u786E\u8BA4",
            value: resetPhrase,
            onChange: (e) => setResetPhrase(e.target.value)
          }
        ),
        /* @__PURE__ */ jsxRuntime.jsx(
          "button",
          {
            type: "button",
            className: "sak-btn",
            "data-variant": "danger",
            disabled: sec.busy || !resetPhrase.trim(),
            onClick: () => void sec.resetLocalState(resetPhrase),
            children: "\u6267\u884C\u672C\u673A\u521D\u59CB\u5316"
          }
        )
      ] })
    ] }) : null
  ] });
}

exports.ACCOUNT_AVATAR_SWATCHES = ACCOUNT_AVATAR_SWATCHES;
exports.AccountAdminPanel = AccountAdminPanel;
exports.AccountSecurityPanel = AccountSecurityPanel;
exports.BookSharingModal = BookSharingModal;
exports.BookTransferModal = BookTransferModal;
exports.LoginPanel = LoginPanel;
exports.SIMPLE_ACCOUNT_BASE_CSS = SIMPLE_ACCOUNT_BASE_CSS;
exports.injectSimpleAccountStyles = injectSimpleAccountStyles;
