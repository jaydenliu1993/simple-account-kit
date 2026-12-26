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

export function injectSimpleAccountStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = SIMPLE_ACCOUNT_BASE_CSS;
  document.head.insertBefore(el, document.head.firstChild);
}
