import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const distDir = path.resolve(process.cwd(), 'dist');

const files = fs.readdirSync(distDir);
for (const file of files) {
  const text = fs.readFileSync(path.join(distDir, file), 'utf8');
  const leaked = text.match(/(?:from|require\()\s*['"]@simple-account-kit\//g);
  if (leaked) {
    console.error(`LEAKED WORKSPACE IMPORT in dist/${file}:`, leaked);
    process.exit(1);
  }
}

const coreCjs = require(path.join(distDir, 'core.cjs'));
const sqliteCjs = require(path.join(distDir, 'sqlite.cjs'));

if (
  typeof coreCjs.AccountManager !== 'function' ||
  typeof coreCjs.BookAccessManager !== 'function' ||
  typeof coreCjs.RecordMigrationCoordinator !== 'function' ||
  typeof coreCjs.createSyncAccountBridge !== 'function' ||
  typeof sqliteCjs.SqlAccountStore !== 'function' ||
  typeof sqliteCjs.SqlBookStore !== 'function'
) {
  console.error('CJS export verification failed');
  process.exit(1);
}

const coreEsm = await import('./../dist/core.mjs');
const sqliteEsm = await import('./../dist/sqlite.mjs');

if (
  typeof coreEsm.AccountManager !== 'function' ||
  typeof coreEsm.BookAccessManager !== 'function' ||
  typeof coreEsm.RecordMigrationCoordinator !== 'function' ||
  typeof coreEsm.createSyncAccountBridge !== 'function' ||
  typeof sqliteEsm.SqlAccountStore !== 'function' ||
  typeof sqliteEsm.SqlBookStore !== 'function'
) {
  console.error('ESM export verification failed');
  process.exit(1);
}

// Verify AccountError instanceof works cleanly across core & sqlite
const errCjs = new coreCjs.AccountError({ code: 'FORBIDDEN', message: 'denied' });
const errEsm = new coreEsm.AccountError({ code: 'FORBIDDEN', message: 'denied' });
if (!(errCjs instanceof coreCjs.AccountError) || !(errEsm instanceof coreEsm.AccountError)) {
  console.error('AccountError instanceof check failed');
  process.exit(1);
}

console.log('verify-dist PASS:', {
  files: files.length,
  version: coreEsm.SIMPLE_ACCOUNT_KIT_VERSION,
  cjsOk: true,
  esmOk: true,
  sharedErrorClassOk: true,
});
