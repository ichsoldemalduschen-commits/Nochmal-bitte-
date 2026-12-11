#!/usr/bin/env node
/**
 * Erzeugt eine kompakte, rein aus dem echten Code abgeleitete Live-Übergabe
 * unter docs/HANDOFF_LIVE.md (~1 Seite, max. 80–110 Zeilen).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function runGit(args, fallback = 'n/a') {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim() || fallback;
  } catch {
    return fallback;
  }
}

function readRel(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function countTsModules(relDir) {
  const dir = path.join(ROOT, relDir);
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      count += countTsModules(path.join(relDir, entry.name));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      count += 1;
    }
  }
  return count;
}

function getDistStats() {
  const assetsDir = path.join(ROOT, 'dist', 'assets');
  if (!fs.existsSync(assetsDir)) {
    return { built: false, entry: 'nicht gebaut', largest: 'nicht gebaut', jsCount: 0, totalJsKb: 0 };
  }
  const jsFiles = fs
    .readdirSync(assetsDir)
    .filter((f) => f.endsWith('.js'))
    .map((name) => {
      const sizeBytes = fs.statSync(path.join(assetsDir, name)).size;
      return { name, sizeKb: Number((sizeBytes / 1024).toFixed(1)) };
    })
    .sort((a, b) => b.sizeKb - a.sizeKb);

  if (jsFiles.length === 0) {
    return { built: false, entry: 'keine .js Chunks', largest: 'keine .js Chunks', jsCount: 0, totalJsKb: 0 };
  }
  const entry = jsFiles.find((f) => /^index-.*\.js$/.test(f.name)) || jsFiles[jsFiles.length - 1];
  const largest = jsFiles[0];
  const totalJsKb = Number(jsFiles.reduce((s, f) => s + f.sizeKb, 0).toFixed(1));
  return {
    built: true,
    entry: `${entry.name} (${entry.sizeKb} KB)`,
    largest: `${largest.name} (${largest.sizeKb} KB)`,
    jsCount: jsFiles.length,
    totalJsKb
  };
}

function extractStorageKeys() {
  const src = readRel('src/services/storage.ts');
  const m = src.match(/export const STORAGE_KEYS\s*=\s*\{([\s\S]*?)\}\s*as const/);
  if (!m) return [];
  const keys = [];
  for (const rawLine of m[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) continue;
    const km = line.match(/^([A-Z0-9_]+)\s*:/);
    if (km) keys.push(km[1]);
  }
  return keys;
}

function extractUserPrefFields() {
  const src = readRel('src/types.ts');
  const m = src.match(/export interface BanditUserPreferences\s*\{([\s\S]*?)\n\}/);
  if (!m) return [];
  const fields = [];
  for (const rawLine of m[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('/*') || line.startsWith('*')) continue;
    const fm = line.match(/^([a-zA-Z0-9_]+)\??\s*:/);
    if (fm) fields.push(fm[1]);
  }
  return fields;
}

function extractAiActions() {
  const typesSrc = readRel('src/types.ts');
  const unionMatch = typesSrc.match(/export type AiActionType\s*=([\s\S]*?);/);
  const unionActions = unionMatch
    ? Array.from(unionMatch[1].matchAll(/'([A-Z0-9_]+)'/g)).map((m) => m[1])
    : [];

  const routerSrc = readRel('src/services/aiRouter.ts');
  const routerUsed = Array.from(
    routerSrc.matchAll(/actionType\s*===\s*'([A-Z0-9_]+)'|actionType:\s*'([A-Z0-9_]+)'/g)
  ).map((m) => m[1] || m[2]);

  return Array.from(new Set([...unionActions, ...routerUsed]));
}

function extractModelChains() {
  const routerSrc = readRel('src/services/aiRouter.ts');
  const fnMatch = routerSrc.match(/async function buildModelCandidateList[\s\S]*?\n\}/);
  if (!fnMatch) return [];
  const body = fnMatch[0];
  const chains = [];

  const extractListVar = (label, pattern) => {
    const m = body.match(pattern);
    if (!m) return;
    const models = Array.from(m[1].matchAll(/'([^']+)'/g)).map((x) => x[1]);
    if (models.length > 0) chains.push(`${label}: ${models.join(' -> ')}`);
  };

  extractListVar('blitz', /if\s*\(thinkingDepth === 'blitz'\)\s*\{[\s\S]*?const list\s*=\s*\[([^\]]+)\]/);
  extractListVar('standard', /if\s*\(thinkingDepth === 'standard'\)\s*\{[\s\S]*?const list\s*=\s*\[([^\]]+)\]/);
  extractListVar('deep', /if\s*\(thinkingDepth === 'deep'\)\s*\{[\s\S]*?const list\s*=\s*\[([^\]]+)\]/);
  extractListVar('fallback-pro', /const defaultsProFirst\s*=\s*\[([^\]]+)\]/);
  extractListVar('fallback-flash', /const defaultsFlashFirst\s*=\s*\[([^\]]+)\]/);
  return chains;
}

function extractPlaywrightStations() {
  const specSrc = readRel('tests/mobile-guard.spec.ts');
  const matches = Array.from(specSrc.matchAll(/test\(\s*['"`](Station\s+\d+)[^'"`]*['"`]/g)).map(
    (m) => m[1]
  );
  return {
    count: matches.length,
    first: matches[0] || 'n/a',
    last: matches[matches.length - 1] || 'n/a'
  };
}

function generate() {
  const branch = runGit(['branch', '--show-current']);
  const shortHash = runGit(['rev-parse', '--short', 'HEAD']);
  const nowIso = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const recentCommits = runGit(['log', '-n', '6', '--oneline']).split(/\r?\n/).filter(Boolean);

  const appLines = readRel('src/App.tsx').split(/\r?\n/).length;
  const counts = {
    front: countTsModules('src/core/front'),
    backoffice: countTsModules('src/core/backoffice'),
    companion: countTsModules('src/core/companion'),
    services: countTsModules('src/services'),
    plugins: countTsModules('src/plugins')
  };

  const distStats = getDistStats();
  const storageKeys = extractStorageKeys();
  const prefFields = extractUserPrefFields();
  const aiActions = extractAiActions();
  const modelChains = extractModelChains();
  const stations = extractPlaywrightStations();

  const lines = [
    '# HANDOFF LIVE – NexusFlow Modular PWA',
    '',
    '> Automatisch erzeugt durch `npm run handoff` (`scripts/generate-handoff.mjs`). Reine Code-Wahrheit.',
    '',
    '## 1. Git & Stand',
    `- **Branch:** \`${branch}\` | **Commit:** \`${shortHash}\` | **Stand:** ${nowIso}`,
    '- **Letzte 6 Commits:**',
    ...recentCommits.map((c) => `  - \`${c}\``),
    '',
    '## 2. Architektur & Modul-Umfang',
    `- **\`src/App.tsx\`:** ${appLines} Zeilen`,
    `- **Module:** \`src/core/front\` (${counts.front}), \`src/core/backoffice\` (${counts.backoffice}), \`src/core/companion\` (${counts.companion}), \`src/services\` (${counts.services}), \`src/plugins\` (${counts.plugins})`,
    `- **Playwright-Guard (\`tests/mobile-guard.spec.ts\`):** ${stations.count} Stationen (${stations.first} bis ${stations.last})`,
    '',
    '## 3. Build & Bundle (`dist/assets/`)',
    distStats.built
      ? `- **Entry-Chunk:** \`${distStats.entry}\` | **Größter Chunk:** \`${distStats.largest}\` | **JS-Chunks:** ${distStats.jsCount} (Summe ${distStats.totalJsKb} KB)`
      : `- **Bundle-Status:** ${distStats.entry} (Hinweis: \`npm run build\` oder \`npm run verify\` füllt die Chunk-Werte)`,
    '',
    '## 4. Persistenz & Preferences (`storage.ts` / `types.ts`)',
    `- **\`STORAGE_KEYS\` (${storageKeys.length}):** ${storageKeys.join(', ')}`,
    `- **\`BanditUserPreferences\` (${prefFields.length} Felder):** ${prefFields.join(', ')}`,
    '',
    '## 5. KI-Router (`aiRouter.ts` & `types.ts`)',
    `- **Action-Typen (${aiActions.length}):** ${aiActions.join(', ')}`,
    `- **Modell-Ketten:** ${modelChains.join(' | ')}`
  ];

  const outPath = path.join(ROOT, 'docs', 'HANDOFF_LIVE.md');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');
  console.log(`[handoff] docs/HANDOFF_LIVE.md aktualisiert (${lines.length} Zeilen, ${branch} @ ${shortHash}).`);
}

generate();
