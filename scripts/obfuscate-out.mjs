#!/usr/bin/env node
/**
 * 对 Next 静态导出 out/ 中的业务 JS 做轻量混淆。
 * 默认跳过 Next 运行时与极小文件，避免把 webpack/Next runtime 弄挂。
 *
 * 用法：
 *   node scripts/obfuscate-out.mjs
 *   node scripts/obfuscate-out.mjs --root /path/to/out
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JavaScriptObfuscator from 'javascript-obfuscator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = { root: path.join(repoRoot, 'out') };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root' && argv[i + 1]) {
      args.root = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return args;
}

/** Next / webpack 运行时相关，混淆风险高，跳过。 */
function shouldSkip(relPosix) {
  const base = path.posix.basename(relPosix);
  if (!base.endsWith('.js')) return true;
  if (base.endsWith('.map')) return true;
  // Next 内置客户端运行时
  if (relPosix.includes('/_next/static/chunks/next/')) return true;
  if (base.startsWith('webpack-') || base.startsWith('main-') || base.startsWith('polyfills-')) {
    return true;
  }
  // 过小文件多半是 stub，收益低且易坏
  return false;
}

function collectJsFiles(root) {
  const results = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
        continue;
      }
      const rel = path.relative(root, abs).split(path.sep).join('/');
      if (!shouldSkip(rel)) results.push(abs);
    }
  };
  walk(root);
  return results;
}

const lightOptions = {
  compact: true,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  debugProtection: false,
  disableConsoleOutput: false,
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: false,
  selfDefending: false,
  simplify: true,
  splitStrings: false,
  stringArray: true,
  stringArrayCallsTransform: false,
  stringArrayEncoding: [],
  stringArrayThreshold: 0.5,
  transformObjectKeys: false,
  unicodeEscapeSequence: false,
  // 保留 webpack 常用全局，降低 chunk 互调失败概率
  reservedNames: ['^webpack', '^__webpack', '^__NEXT', '^next'],
};

function obfuscateFile(absPath) {
  const code = fs.readFileSync(absPath, 'utf8');
  if (code.length < 200) return { skipped: true, reason: 'too-small' };
  // 已是极度压缩且几乎无空白的 chunk：仍可混淆，但跳过看起来像 source map 引用旁路
  const result = JavaScriptObfuscator.obfuscate(code, lightOptions);
  fs.writeFileSync(absPath, result.getObfuscatedCode(), 'utf8');
  return { skipped: false, before: code.length, after: result.getObfuscatedCode().length };
}

function main() {
  const { root } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(path.join(root, 'index.html'))) {
    console.error(`找不到 ${root}/index.html，请先准备静态产物。`);
    process.exit(1);
  }

  const files = collectJsFiles(root);
  let ok = 0;
  let skipped = 0;
  let failed = 0;

  console.log(`混淆目录：${root}`);
  console.log(`待处理 JS：${files.length} 个（已排除 Next runtime / 明显危险文件）`);

  for (const abs of files) {
    const rel = path.relative(root, abs);
    try {
      const stat = fs.statSync(abs);
      if (stat.size < 200) {
        skipped += 1;
        continue;
      }
      const result = obfuscateFile(abs);
      if (result.skipped) {
        skipped += 1;
        continue;
      }
      ok += 1;
      console.log(`ok  ${rel}  ${result.before} → ${result.after}`);
    } catch (error) {
      failed += 1;
      console.error(`fail ${rel}: ${error instanceof Error ? error.message : error}`);
    }
  }

  console.log(`完成：成功 ${ok}，跳过 ${skipped}，失败 ${failed}`);
  if (failed > 0) process.exit(1);
}

main();
