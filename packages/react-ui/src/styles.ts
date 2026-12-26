/**
 * Zero-specificity `:where(...)` base styles prepended to `<head>` so host apps always win cleanly,
 * with explicit `theme="light" | "dark" | "auto"` control.
 */
const STYLE_ID = 'sak-react-ui-styles';

export const SIMPLE_ACCOUNT_BASE_CSS = `
:where(:root), :where([data-sak-theme="light"]) {
  --sak-bg: #ffffff;
  --sak-surface: #f8fafc;
  --sak-border: #e2e8f0;
  --sak-text: #0f172a;
  --sak-muted: #64748b;
  --sak-primary: #0d9488;
  --sak-primary-fg: #ffffff;
  --sak-success: #059669;
  --sak-warning: #b45309;
  --sak-danger: #dc2626;
  --sak-radius: 14px;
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
    --sak-success: #34d399;
    --sak-warning: #fbbf24;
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
  --sak-success: #34d399;
  --sak-warning: #fbbf24;
  --sak-danger: #f87171;
}
.sak-root, .sak-root * { box-sizing: border-box; }
.sak-root { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif; color: var(--sak-text); max-width: 100%; }
.sak-card { background: var(--sak-bg); border: 1px solid var(--sak-border); border-radius: var(--sak-radius); padding: 18px; display: flex; flex-direction: column; gap: 14px; }
.sak-login-card { padding: 0; overflow: hidden; box-shadow: 0 12px 36px rgba(15,23,42,0.08); border-radius: 22px; }
.sak-brand { padding: 26px 22px 18px; text-align: center; background: linear-gradient(180deg, color-mix(in srgb, var(--sak-primary) 9%, var(--sak-bg)) 0%, var(--sak-bg) 100%); display: flex; flex-direction: column; align-items: center; gap: 6px; }
.sak-logo { width: 60px; height: 60px; border-radius: 16px; object-fit: cover; box-shadow: 0 8px 20px color-mix(in srgb, var(--sak-primary) 24%, transparent); margin-bottom: 4px; }
.sak-login-body { padding: 4px 22px 24px; display: flex; flex-direction: column; gap: 14px; }
.sak-title { margin: 0; font-size: 18px; font-weight: 700; color: var(--sak-text); line-height: 1.3; }
.sak-muted { margin: 0; font-size: 12px; color: var(--sak-muted); line-height: 1.5; }
.sak-tabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; border-radius: 12px; background: var(--sak-surface); border: 1px solid color-mix(in srgb, var(--sak-border) 70%, transparent); }
.sak-tab { min-height: 36px; padding: 6px 8px; border: none; border-radius: 9px; background: transparent; color: var(--sak-muted); font-size: 12px; font-weight: 500; cursor: pointer; transition: background .15s, color .15s, box-shadow .15s; white-space: nowrap; }
.sak-tab[aria-selected="true"] { background: var(--sak-bg); color: var(--sak-primary); font-weight: 700; box-shadow: 0 1px 3px rgba(15,23,42,0.1); }
.sak-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.sak-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 4px 12px; border-radius: 999px; border: 1px solid var(--sak-border); background: var(--sak-surface); color: var(--sak-text); font-size: 12px; font-weight: 500; cursor: pointer; max-width: 100%; transition: border-color .15s, background .15s; }
.sak-chip[data-active="true"] { border-color: var(--sak-primary); background: color-mix(in srgb, var(--sak-primary) 10%, var(--sak-bg)); color: var(--sak-primary); font-weight: 600; }
.sak-field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 500; color: var(--sak-text); }
.sak-input, .sak-select { width: 100%; min-width: 0; min-height: 40px; padding: 8px 12px; border: 1px solid var(--sak-border); border-radius: 10px; background: var(--sak-surface); color: var(--sak-text); font-size: 13px; outline: none; transition: border-color .15s, background .15s; }
.sak-input:focus, .sak-select:focus { background: var(--sak-bg); border-color: var(--sak-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--sak-primary) 14%, transparent); }
.sak-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.sak-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 38px; padding: 7px 14px; border-radius: 10px; border: 1px solid var(--sak-border); background: var(--sak-bg); color: var(--sak-text); font-size: 13px; font-weight: 600; cursor: pointer; transition: background .15s, opacity .15s; }
.sak-btn:hover:not(:disabled) { background: var(--sak-surface); }
.sak-btn[data-variant="primary"] { background: var(--sak-primary); border-color: var(--sak-primary); color: var(--sak-primary-fg); }
.sak-btn[data-variant="primary"]:hover:not(:disabled) { opacity: 0.92; }
.sak-btn[data-variant="soft"] { background: color-mix(in srgb, var(--sak-primary) 9%, var(--sak-bg)); border-color: color-mix(in srgb, var(--sak-primary) 28%, var(--sak-border)); color: var(--sak-primary); }
.sak-btn[data-variant="soft"]:hover:not(:disabled) { background: color-mix(in srgb, var(--sak-primary) 14%, var(--sak-bg)); }
.sak-btn[data-variant="danger"] { color: var(--sak-danger); border-color: color-mix(in srgb, var(--sak-danger) 40%, var(--sak-border)); }
.sak-btn[data-variant="danger-solid"] { background: var(--sak-danger); border-color: var(--sak-danger); color: #ffffff; }
.sak-btn[data-full="true"] { width: 100%; min-height: 44px; font-size: 14px; }
.sak-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.sak-link-btn { border: none; background: transparent; padding: 2px 4px; color: var(--sak-primary); font-size: 12px; font-weight: 600; cursor: pointer; }
.sak-link-btn:hover:not(:disabled) { text-decoration: underline; }
.sak-link-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.sak-alert { padding: 9px 12px; border-radius: 10px; font-size: 12px; line-height: 1.5; background: var(--sak-surface); border: 1px solid var(--sak-border); }
.sak-alert[data-tone="success"] { color: var(--sak-success); background: color-mix(in srgb, var(--sak-success) 8%, var(--sak-bg)); border-color: color-mix(in srgb, var(--sak-success) 30%, var(--sak-border)); }
.sak-alert[data-tone="warning"] { color: var(--sak-warning); background: color-mix(in srgb, var(--sak-warning) 9%, var(--sak-bg)); border-color: color-mix(in srgb, var(--sak-warning) 32%, var(--sak-border)); }
.sak-alert[data-tone="danger"] { color: var(--sak-danger); background: color-mix(in srgb, var(--sak-danger) 7%, var(--sak-bg)); border-color: color-mix(in srgb, var(--sak-danger) 35%, var(--sak-border)); }
.sak-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.45); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 60; }
.sak-dialog { width: min(480px, 100%); max-height: 90vh; overflow: auto; }
.sak-subpanel { padding: 12px; border-radius: 10px; background: var(--sak-surface); border: 1px solid var(--sak-border); display: flex; flex-direction: column; gap: 10px; }
.sak-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }
.sak-avatar-dot { width: 10px; height: 10px; border-radius: 999px; display: inline-block; flex-shrink: 0; }
.sak-swatch { width: 22px; height: 22px; border-radius: 999px; border: 2px solid transparent; cursor: pointer; padding: 0; }
.sak-swatch[data-active="true"] { border-color: var(--sak-text); transform: scale(1.08); }
.sak-footer { display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; text-align: center; font-size: 11px; color: var(--sak-muted); padding-top: 2px; }
.sak-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: color-mix(in srgb, var(--sak-primary) 10%, var(--sak-bg)); color: var(--sak-primary); border: 1px solid color-mix(in srgb, var(--sak-primary) 24%, var(--sak-border)); }
`;

export function injectSimpleAccountStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = SIMPLE_ACCOUNT_BASE_CSS;
  document.head.insertBefore(el, document.head.firstChild);
}
