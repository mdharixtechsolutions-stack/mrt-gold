import fs from 'fs';
import path from 'path';
import { transform } from 'esbuild';

const ROOTS = ['src', 'backend', 'server.js', 'vite.config.js'];
const IGNORED_DIRS = new Set(['node_modules', 'dist', '.git', 'uploads']);

function collectFiles(targetPath, acc = []) {
  if (!fs.existsSync(targetPath)) return acc;
  const stat = fs.statSync(targetPath);
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(targetPath)) {
      if (IGNORED_DIRS.has(entry)) continue;
      collectFiles(path.join(targetPath, entry), acc);
    }
  } else if (/\.(js|jsx)$/.test(targetPath)) {
    acc.push(targetPath);
  }
  return acc;
}

async function run() {
  const cwd = process.cwd();
  const files = ROOTS.flatMap((root) => collectFiles(path.join(cwd, root)));
  const errors = [];

  for (const filePath of files) {
    const code = fs.readFileSync(filePath, 'utf8');
    const loader = filePath.endsWith('.jsx') ? 'jsx' : 'js';
    try {
      await transform(code, {
        loader,
        sourcefile: path.relative(cwd, filePath),
        format: 'esm',
        jsx: 'automatic',
      });
    } catch (err) {
      errors.push({ file: path.relative(cwd, filePath), message: err.message });
    }
  }

  if (errors.length > 0) {
    console.error('JavaScript/JSX syntax check failed:');
    for (const item of errors) {
      console.error(`\n[${item.file}]\n${item.message}`);
    }
    process.exit(1);
  }

  console.log(`Checked ${files.length} JS/JSX files with zero syntax errors.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
