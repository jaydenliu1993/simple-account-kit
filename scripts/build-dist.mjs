import fs from 'node:fs';
import path from 'node:path';
import { build } from 'tsup';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'dist');

const INTERNAL_MAP = {
  '@simple-account-kit/core': 'core',
  '@simple-account-kit/sqlite': 'sqlite',
  '@simple-account-kit/react-headless': 'react-headless',
  '@simple-account-kit/react-ui': 'react-ui',
};

const EXTERNAL_PACKAGES = [
  'react',
  'react-dom',
  'react/jsx-runtime',
];

function makeRewritePlugin(ext) {
  return {
    name: `rewrite-internal-${ext}`,
    setup(buildApi) {
      buildApi.onResolve({ filter: /^@simple-account-kit\// }, (args) => {
        const mapped = INTERNAL_MAP[args.path];
        if (!mapped) return null;
        return { path: `./${mapped}.${ext}`, external: true };
      });
    },
  };
}

const ENTRIES = [
  { name: 'core', entry: 'packages/core/src/index.ts', platform: 'neutral', dts: true },
  { name: 'sqlite', entry: 'packages/sqlite/src/index.ts', platform: 'neutral', dts: true },
  { name: 'react-headless', entry: 'packages/react-headless/src/index.ts', platform: 'browser', dts: true },
  { name: 'react-ui', entry: 'packages/react-ui/src/index.ts', platform: 'browser', dts: true },
];

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

for (const item of ENTRIES) {
  await build({
    entry: { [item.name]: item.entry },
    outDir: OUT_DIR,
    format: ['esm'],
    outExtension: () => ({ js: '.mjs' }),
    dts: item.dts
      ? {
          resolve: false,
          compilerOptions: {
            composite: false,
            incremental: false,
          },
        }
      : false,
    platform: item.platform,
    target: 'es2022',
    sourcemap: false,
    clean: false,
    splitting: false,
    treeshake: true,
    external: [...EXTERNAL_PACKAGES, /^node:/],
    esbuildPlugins: [makeRewritePlugin('mjs')],
    tsconfig: path.join(ROOT, 'tsconfig.typecheck.json'),
    silent: false,
  });

  await build({
    entry: { [item.name]: item.entry },
    outDir: OUT_DIR,
    format: ['cjs'],
    outExtension: () => ({ js: '.cjs' }),
    dts: false,
    platform: item.platform,
    target: 'es2022',
    sourcemap: false,
    clean: false,
    splitting: false,
    treeshake: true,
    external: [...EXTERNAL_PACKAGES, /^node:/],
    esbuildPlugins: [makeRewritePlugin('cjs')],
    tsconfig: path.join(ROOT, 'tsconfig.typecheck.json'),
    silent: false,
  });
}

for (const file of fs.readdirSync(OUT_DIR)) {
  if (!file.endsWith('.d.ts') && !file.endsWith('.d.mts')) continue;
  const full = path.join(OUT_DIR, file);
  let text = fs.readFileSync(full, 'utf8');
  for (const [pkg, local] of Object.entries(INTERNAL_MAP)) {
    text = text.replaceAll(`'${pkg}'`, `'./${local}'`).replaceAll(`"${pkg}"`, `"./${local}"`);
  }
  fs.writeFileSync(full, text, 'utf8');
}

for (const item of ENTRIES) {
  const dmts = path.join(OUT_DIR, `${item.name}.d.mts`);
  const dts = path.join(OUT_DIR, `${item.name}.d.ts`);
  if (fs.existsSync(dmts)) {
    fs.renameSync(dmts, dts);
  }
}

console.log('Built consumer dist files:', fs.readdirSync(OUT_DIR).sort());
