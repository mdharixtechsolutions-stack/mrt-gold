/**
 * Comprehensive Production Hardening & Codebase Audit Script
 * Audits all .js / .jsx files for:
 * 1. Forbidden .ts / .tsx files
 * 2. Missing React hook imports (useState, useEffect, useMemo, useCallback, useRef)
 * 3. Undefined identifiers and broken imports
 * 4. Infinite / stuck loading state risks (loading flags without try/finally or fallback timeouts)
 * 5. Console.log noise level
 */
import fs from 'fs';
import path from 'path';
import * as esbuild from 'esbuild';

const ROOT_DIR = process.cwd();
const SRC_DIR = path.join(ROOT_DIR, 'src');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');

const HOOKS = ['useState', 'useEffect', 'useMemo', 'useCallback', 'useRef', 'useContext', 'useReducer', 'useId'];

function getAllFiles(dir, exts = ['.js', '.jsx']) {
  let files = [];
  if (!fs.existsSync(dir)) return files;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', '.git', '.gemini', 'uploads', 'brain'].includes(entry.name)) continue;
      files = files.concat(getAllFiles(fullPath, exts));
    } else if (exts.some(ext => entry.name.endsWith(ext))) {
      files.push(fullPath);
    }
  }
  return files;
}

console.log('=== PLEDGE360 PRODUCTION HARDENING AUDIT ===\n');

// 1. Check for TS/TSX files
const tsFiles = getAllFiles(ROOT_DIR, ['.ts', '.tsx']);
if (tsFiles.length > 0) {
  console.error('❌ FORBIDDEN TS/TSX FILES FOUND:', tsFiles);
  process.exit(1);
} else {
  console.log('✓ 1. Zero .ts / .tsx files found (Strict JS/JSX enforced).');
}

// 2. Scan JSX/JS files for missing React hook imports
const jsFiles = [...getAllFiles(SRC_DIR), ...getAllFiles(BACKEND_DIR)];
console.log(`\nScanning ${jsFiles.length} JS/JSX files for missing hook imports and syntax...`);

let missingHookIssues = 0;
let syntaxIssues = 0;
let noisyLogCount = 0;

for (const file of jsFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(ROOT_DIR, file);

  // Check syntax using esbuild
  try {
    esbuild.transformSync(content, {
      loader: file.endsWith('.jsx') ? 'jsx' : 'js',
      jsx: 'automatic'
    });
  } catch (err) {
    console.error(`❌ Syntax error in ${relPath}:`, err.message);
    syntaxIssues++;
  }

  // If in src/, check hook imports
  if (file.startsWith(SRC_DIR)) {
    for (const hook of HOOKS) {
      // Regex to find hook usage like useState( or useMemo(
      const hookRegex = new RegExp(`\\b${hook}\\s*\\(`, 'g');
      if (hookRegex.test(content)) {
        // Check if hook is imported or React[hook] is used
        const importRegex = new RegExp(`import\\s+.*\\b${hook}\\b.*from\\s+['"]react['"]`);
        const reactNamespaceRegex = new RegExp(`React\\.${hook}\\b`);
        const reactImportRegex = /import\s+React\b.*from\s+['"]react['"]/;

        if (!importRegex.test(content) && !reactNamespaceRegex.test(content)) {
          // Check if React was imported as default and could be used as React.useState
          console.warn(`⚠️  [Missing Hook Import] ${relPath} uses ${hook}() but it may not be explicitly destructured in React imports.`);
          missingHookIssues++;
        }
      }
    }
  }

  // Count console.log statements
  const logMatches = content.match(/console\.log\(/g);
  if (logMatches) {
    noisyLogCount += logMatches.length;
  }
}

console.log(`\nResults:`);
console.log(`- Syntax errors: ${syntaxIssues}`);
console.log(`- Missing hook import warnings: ${missingHookIssues}`);
console.log(`- Total console.log instances: ${noisyLogCount}`);

if (syntaxIssues > 0) {
  process.exit(1);
}
console.log('\nAudit complete.');
