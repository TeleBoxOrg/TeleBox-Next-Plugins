'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const STAGE_ROOT = process.env.TB_STAGE_ROOT || process.cwd();
const PLUGIN_REPO = path.resolve(__dirname, '..');
const TMP_BASE = process.env.TMPDIR || os.tmpdir();

// Offline module-load note: convert, yt-dlp, bgp, javdb, subinfo and keyword all
// load cleanly offline with real dependencies (better-sqlite3 is only opened lazily
// on first query, not at import time; runtimeManager is not connected on import).
// No side-effect stubs are needed. Only Test A's mock child stubs `opencc-js` via
// Module._load to count Converter constructions deterministically.

function withSandbox(pluginNames, fn) {
  fs.mkdirSync(TMP_BASE, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(TMP_BASE, 'next-plugin-perf-'));
  try {
    fs.symlinkSync(path.join(STAGE_ROOT, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
    fs.mkdirSync(path.join(tmp, 'plugins'), { recursive: true });
    for (const name of pluginNames) {
      fs.copyFileSync(
        path.join(PLUGIN_REPO, name, `${name}.ts`),
        path.join(tmp, 'plugins', `${name}.ts`)
      );
    }
    fs.writeFileSync(
      path.join(tmp, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          target: 'es2022',
          module: 'commonjs',
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          baseUrl: '.',
          paths: {
            '@utils/*': [path.join(STAGE_ROOT, 'src/utils/*')],
            'lowdb/node': [path.join(STAGE_ROOT, 'src/utils/lowdbNodeCompat.ts')],
            '*': [path.join(STAGE_ROOT, '*')],
          },
        },
      })
    );
    return fn(tmp);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function runChild(tmp, bodyJs) {
  const childJs = `const SANDBOX = ${JSON.stringify(tmp)};\n${bodyJs}`;
  const tsconfigPathsRegister = path.join(
    STAGE_ROOT,
    'node_modules',
    'tsconfig-paths',
    'register.js'
  );
  const args = [
    '--expose-gc',
    '-r',
    path.join(STAGE_ROOT, 'scripts/mtcute-esm-resolve.cjs'),
    '-r',
    tsconfigPathsRegister,
    '-r',
    path.join(STAGE_ROOT, 'scripts/esbuild-register.cjs'),
    '-e',
    childJs,
  ];
  const res = spawnSync(process.execPath, args, {
    cwd: tmp,
    env: {
      ...process.env,
      TMPDIR: TMP_BASE,
      NODE_ENV: 'production',
      TS_NODE_PROJECT: path.join(tmp, 'tsconfig.json'),
    },
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  const lines = (res.stdout || '').split('\n');
  const resultLine = lines.reverse().find((l) => l.startsWith('RESULT_JSON:'));
  if (res.status !== 0 || !resultLine) {
    throw new Error(
      `Child failed (status=${res.status}, signal=${res.signal}):\n` +
        `stdout tail: ${(res.stdout || '').slice(-2000)}\n` +
        `stderr tail: ${(res.stderr || '').slice(-2000)}`
    );
  }
  return JSON.parse(resultLine.slice('RESULT_JSON:'.length));
}

test('A: opencc-js is lazy at load and static descriptions match baseline', () => {
  const realResult = withSandbox(['convert', 'yt-dlp'], (tmp) =>
    runChild(
      tmp,
      `
const fs = require('node:fs');
const crypto = require('node:crypto');
let out;
try {
  // Preload shared core deps (already resident in a running core) so RSS/loadMs deltas
  // isolate plugin + OpenCC cost rather than one-off TS transpilation arena retention.
  for (const m of ['@utils/pluginBase', '@utils/runtimeManager', '@utils/pluginManager', '@utils/safeGetMessages', '@utils/logger', '@utils/errorHelpers', '@utils/htmlEscape']) require(m);
  require('axios'); require('better-sqlite3'); require('@mtcute/html-parser');
  for (let i = 0; i < 3; i++) if (global.gc) global.gc();
  const rssBefore = process.memoryUsage().rss;
  const t0 = performance.now();
  const convertMod = require(SANDBOX + '/plugins/convert.ts');
  const ytDlpMod = require(SANDBOX + '/plugins/yt-dlp.ts');
  const openccLoadMs = performance.now() - t0;
  for (let i = 0; i < 3; i++) if (global.gc) global.gc();
  const rssAfter = process.memoryUsage().rss;
  const hasOpencc = () => Object.keys(require.cache).some((p) => p.includes('/node_modules/opencc-js/'));
  const openccInCacheAfterLoad = hasOpencc();
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const convertSha = sha(convertMod.default.description);
  const ytDlpSha = sha(ytDlpMod.default.description);
  const convertDynamic = typeof convertMod.toSimplified === 'function' ? convertMod.toSimplified('繁體中文測試') : null;
  const ytDlpDynamic = typeof ytDlpMod.toSimplified === 'function' ? ytDlpMod.toSimplified('繁體中文測試') : null;
  const openccInCacheAfterDynamic = hasOpencc();
  const Converter = require('opencc-js').Converter;
  const expectedDynamic = Converter({ from: 'tw', to: 'cn' })('繁體中文測試');
  out = {
    openccLoadMs: Number(openccLoadMs.toFixed(1)),
    openccRssDeltaMb: Number(((rssAfter - rssBefore) / (1024 * 1024)).toFixed(2)),
    openccInCacheAfterLoad,
    openccInCacheAfterDynamic,
    convertSha,
    ytDlpSha,
    convertDynamic,
    ytDlpDynamic,
    expectedDynamic,
  };
} catch (e) {
  out = { error: String((e && e.stack) || e) };
}
fs.writeSync(1, '\\nRESULT_JSON:' + JSON.stringify(out) + '\\n');
process.exit(0);
`
    )
  );


  const mockResult = withSandbox(['convert', 'yt-dlp'], (tmp) =>
    runChild(
      tmp,
      `
const fs = require('node:fs');
const Module = require('node:module');
globalThis.__convCount = 0;
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'opencc-js') {
    return {
      Converter: function () {
        globalThis.__convCount++;
        return function (s) { return String(s).replace(/繁/g, '简'); };
      },
    };
  }
  return origLoad.call(this, request, parent, isMain);
};
let out;
try {
  const convertMod = require(SANDBOX + '/plugins/convert.ts');
  const ytDlpMod = require(SANDBOX + '/plugins/yt-dlp.ts');
  const convCountAfterLoad = globalThis.__convCount;
  const mockConverted = typeof convertMod.toSimplified === 'function' ? convertMod.toSimplified('繁體') : null;
  const convCountAfterCall = globalThis.__convCount;
  out = {
    convCount: convCountAfterLoad,
    convCountAfterCall,
    mockConverted,
    openccLoaded: Object.keys(require.cache).some((p) => p.includes('/node_modules/opencc-js/')),
  };
} catch (e) {
  out = { error: String((e && e.stack) || e) };
} finally {
  Module._load = origLoad;
}
fs.writeSync(1, '\\nRESULT_JSON:' + JSON.stringify(out) + '\\n');
process.exit(0);
`
    )
  );

  console.log(
    `openccLoadMs=${realResult.openccLoadMs} openccRssDeltaMb=${realResult.openccRssDeltaMb}`
  );
  assert.ifError(realResult.error);
  assert.ifError(mockResult.error);
  assert.equal(mockResult.convCount, 0, 'Converter must not be constructed at module load');
  assert.equal(mockResult.openccLoaded, false, 'opencc-js must not be in require.cache after load');
  assert.equal(mockResult.convCountAfterCall, 1, 'first dynamic call constructs one shared converter');
  assert.equal(mockResult.mockConverted, '简體', 'lazy wrapper delegates to opencc-js converter');
  assert.equal(realResult.openccInCacheAfterLoad, false, 'opencc-js loaded during static import');
  assert.equal(realResult.openccInCacheAfterDynamic, true, 'dynamic toSimplified must load opencc-js lazily');
  assert.ok(
    realResult.openccRssDeltaMb < 25,
    `post-load RSS delta ${realResult.openccRssDeltaMb}MB should be < 25MB`
  );
  assert.equal(
    realResult.convertSha,
    '97b26bff97af0542a48468e9b6b076b0abb67f2e4347fed026730b40764da25b'
  );
  assert.equal(
    realResult.ytDlpSha,
    'dcc184ae4813146413915bcaf321d8bedc7d53520d4136c779c34918a2fce081'
  );
  assert.notEqual(realResult.expectedDynamic, '繁體中文測試');
  assert.equal(realResult.convertDynamic, realResult.expectedDynamic);
  assert.equal(realResult.ytDlpDynamic, realResult.expectedDynamic);
});

test('B: cheerio is lazy at load in javdb, subinfo, bgp', () => {
  const res = withSandbox(['javdb', 'subinfo', 'bgp'], (tmp) =>
    runChild(
      tmp,
      `
const fs = require('node:fs');
if (global.gc) global.gc();
const rssBefore = process.memoryUsage().rss;
const t0 = performance.now();
let out;
try {
  require(SANDBOX + '/plugins/javdb.ts');
  require(SANDBOX + '/plugins/subinfo.ts');
  require(SANDBOX + '/plugins/bgp.ts');
  const cheerioLoadMs = performance.now() - t0;
  if (global.gc) global.gc();
  const rssAfter = process.memoryUsage().rss;
  out = {
    cheerioLoadMs: Number(cheerioLoadMs.toFixed(1)),
    cheerioRssDeltaMb: Number(((rssAfter - rssBefore) / (1024 * 1024)).toFixed(2)),
    cheerioCached: Object.keys(require.cache).some((p) => p.includes('node_modules/cheerio')),
  };
} catch (e) {
  out = { error: String((e && e.stack) || e) };
}
fs.writeSync(1, '\\nRESULT_JSON:' + JSON.stringify(out) + '\\n');
process.exit(0);
`
    )
  );

  assert.ifError(res.error);
  console.log(
    `cheerioLoadMs=${res.cheerioLoadMs} cheerioRssDeltaMb=${res.cheerioRssDeltaMb}`
  );
  assert.equal(res.cheerioCached, false, 'cheerio must not be in require.cache after module load');
});

test('C: keyword checkNeedReply caches RegExp and preserves semantics', () => {
  const res = withSandbox(['keyword'], (tmp) =>
    runChild(
      tmp,
      `
const fs = require('node:fs');
let out;
try {
  const { KeywordTask } = require(SANDBOX + '/plugins/keyword.ts');
  if (typeof KeywordTask !== 'function') throw new Error('KeywordTask named export is missing');
  const makeTask = (over) => new KeywordTask(Object.assign({
    cid: 1, key: 'foo', msg: 'reply', include: true, regexp: false, exact: false,
    case: false, ignore_forward: false, reply: true, delete: false, ban: 0,
    restrict: 0, delay_delete: 0, source_delay_delete: 0,
  }, over));
  const failedChecks = [];
  const check = (label, actual, expected) => {
    if (actual !== expected) failedChecks.push(label + ': got ' + actual + ', expected ' + expected);
  };

  const incCi = makeTask({ key: 'Foo' });
  check('include ci match', incCi.checkNeedReply({ text: 'a foo b' }), true);
  check('include ci miss', incCi.checkNeedReply({ text: 'bar' }), false);
  check('include ci mutation', (incCi.key = 'Bar', incCi.checkNeedReply({ text: 'BAR!' })), true);

  const incCs = makeTask({ key: 'Foo', case: true });
  check('include cs match', incCs.checkNeedReply({ text: 'Foo' }), true);
  check('include cs miss', incCs.checkNeedReply({ text: 'foo' }), false);

  const exactCi = makeTask({ key: 'Foo', include: false, exact: true });
  check('exact ci match', exactCi.checkNeedReply({ text: 'fOO' }), true);
  check('exact ci substring', exactCi.checkNeedReply({ text: 'afoo' }), false);

  const exactCs = makeTask({ key: 'Foo', include: false, exact: true, case: true });
  check('exact cs match', exactCs.checkNeedReply({ text: 'Foo' }), true);
  check('exact cs miss', exactCs.checkNeedReply({ text: 'foo' }), false);

  const fwd = makeTask({ ignore_forward: true });
  check('forward ignored', fwd.checkNeedReply({ text: 'foo', forward: { id: 1 } }), false);
  check('non-forward allowed', fwd.checkNeedReply({ text: 'foo' }), true);
  check('empty text', incCi.checkNeedReply({ text: '' }), false);

  const rxCi = makeTask({ regexp: true, key: 'foo', case: false });
  check('rx ci match', rxCi.checkNeedReply({ text: 'FOO' }), true);
  check('rx ci repeat 1', rxCi.checkNeedReply({ text: 'FOO' }), true);
  check('rx ci repeat 2', rxCi.checkNeedReply({ text: 'FOO' }), true);

  const rxCs = makeTask({ regexp: true, key: '^f(o+)$', case: true });
  check('rx cs match', rxCs.checkNeedReply({ text: 'foo' }), true);
  check('rx cs miss', rxCs.checkNeedReply({ text: 'FOO' }), false);
  check('rx key mutate 1', (rxCs.key = 'bar', rxCs.checkNeedReply({ text: 'bar' })), true);
  check('rx key mutate 2', rxCs.checkNeedReply({ text: 'foo' }), false);
  check('rx case mutate 1', (rxCs.case = false, rxCs.checkNeedReply({ text: 'BAR' })), true);
  check('rx case mutate 2', rxCs.checkNeedReply({ text: 'bAr' }), true);

  const badRx = makeTask({ regexp: true, key: '[', case: false });
  for (let i = 0; i < 5; i++) check('invalid rx ' + i, badRx.checkNeedReply({ text: '[' }), false);
  check('invalid rx key mutate', (badRx.key = 'ok', badRx.checkNeedReply({ text: 'OK' })), true);

  const counted = makeTask({ regexp: true, key: 'ab+c', case: false });
  const OriginalRegExp = globalThis.RegExp;
  let regexConstructs = 0;
  try {
    globalThis.RegExp = new Proxy(OriginalRegExp, {
      construct(target, args) {
        regexConstructs++;
        return Reflect.construct(target, args, target);
      },
    });
    for (let i = 0; i < 500; i++) {
      counted.checkNeedReply({ text: i % 2 === 0 ? 'abbbc' : 'zzz' });
    }
  } finally {
    globalThis.RegExp = OriginalRegExp;
  }

  const benchTasks = [];
  for (let i = 0; i < 50; i++) {
    benchTasks.push(
      i % 2 === 0
        ? makeTask({ regexp: true, key: 'foo\\\\d+' + (i % 5) + 'bar', case: i % 4 === 0 })
        : makeTask({ key: 'Keyword' + (i % 7) })
    );
  }
  const samples = ['xx foo123bar yy', 'keyword3 hit', 'unrelated text', 'foo0bar', 'KEYWORD5'];
  const msg = { text: '' };
  const runBatch = (rounds) => {
    let hits = 0;
    for (const task of benchTasks) {
      for (let r = 0; r < rounds; r++) {
        msg.text = samples[r % samples.length];
        if (task.checkNeedReply(msg)) hits++;
      }
    }
    return hits;
  };
  runBatch(1000);
  const t0 = performance.now();
  const hits = runBatch(10000);
  const elapsedMs = performance.now() - t0;
  const totalOps = benchTasks.length * 10000;
  const keywordCheckOpsPerSec = Math.round(totalOps / (elapsedMs / 1000));

  out = {
    failedChecks,
    regexConstructs,
    keywordCheckOpsPerSec,
    benchHits: hits,
  };
} catch (e) {
  out = { error: String((e && e.stack) || e) };
}
fs.writeSync(1, '\\nRESULT_JSON:' + JSON.stringify(out) + '\\n');
process.exit(0);
`
    )
  );

  assert.ifError(res.error);
  console.log(
    `keywordCheckOpsPerSec=${res.keywordCheckOpsPerSec} regexConstructs=${res.regexConstructs}`
  );
  assert.deepEqual(res.failedChecks, [], 'keyword semantic checks failed');
  assert.ok(
    res.regexConstructs <= 1,
    `expected <= 1 RegExp construction over 500 calls, got ${res.regexConstructs}`
  );
});
