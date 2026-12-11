#!/usr/bin/env node
/**
 * Automatischer Selbst-Check für nexusflow-pwa (Pre-Build & Post-Build `--dist`).
 * Keine externen Abhängigkeiten – läuft plattformunabhängig mit Node.js (Windows & Linux).
 *
 * Pre-Build (Standard: `node scripts/self-check.mjs`):
 *   1. Kein doppeltes `BanditUserPreferences`-Interface außerhalb `src/types.ts` + Prefs-Schema-Sync (`DEFAULT_USER_PREFS` & `normalizeUserPrefs`)
 *   2. Voll-Backup-v2-Vollständigkeit (alle STORAGE_KEYS in Export & Import)
 *   3. Keine hardcoded Projekt-IDs (`proj-foodtruck`, `proj-baeckerei`) außerhalb BrandConfig/Seeds/Migration
 *   4. Keine BYOK-Marken-Leaks (`pizza-bandit`, `BANDIT.OS`, `Brotopie`, `Wakenitz`, `Bäckerei`) + erweiterter case-insensitiver BYOK-Check (`banditos`, `pizza-bandit`, `baeckerei`, `brotopie`, `gisela` inkl. `index.html` / `vite.config.ts`) + kein Akku-Filter-Rückfall
 *   4b/c. Prefs-Schema-Sync (`DEFAULT_USER_PREFS` & `normalizeUserPrefs`) + `BanditUserPreferences`-Boolean-UI-Parität in `src/core/backoffice/`
 *   5. Design-DNA-Wächter: Keine Mini-Schriften `< 12px` (`text-[8px]`..`text-[11px]`)
 *   6. Signal-Rot-Wächter: Signal-Rot (#EF4444 / red-*) nur für Notifications/Warnungen/Löschen erlaubt; keine Überfälligkeits-Schuld-Badges
 *   6b. Alt-Canvas/Surface-Hex-Wächter: Verbietet `#111317`, `#191C22`, `#181A1B`, `#0E1011` außerhalb SVG-Artwork-Allowlist
 *   6c. Begleiter-Petrol-Wächter: `#14B8A6`, `#2DD4BF`, `#0D9488`, `#0A9396` nur in erlaubten KI-/Begleiter-/Vorarbeiter-Dateien
 *   7. Repo-Hygiene: Keine versehentlichen Hilfsdateien (`commit*.txt`, `merge*.txt`, `output.txt`)
 *   8. Lazy-Loading (`BackofficeWorkspace`) & `ObjectURL`-Hygiene (`createObjectURL` + `revokeObjectURL`)
 *
 * Post-Build (`node scripts/self-check.mjs --dist`):
 *   9. Chunk-Größen-Wächter: Entry-Chunk `index-*.js` <= 450 KB, alle `.js`-Chunks < 900 KB
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const REPO_PARENT_ROOT = path.resolve(PROJECT_ROOT, '..');
const SRC_DIR = path.join(PROJECT_ROOT, 'src');
const DIST_ASSETS_DIR = path.join(PROJECT_ROOT, 'dist', 'assets');

const isDistMode = process.argv.includes('--dist');

function toPosixRel(absPath, baseDir = PROJECT_ROOT) {
  return path.relative(baseDir, absPath).replace(/\\/g, '/');
}

function collectFiles(dir, extensions) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, extensions));
    } else if (entry.isFile()) {
      if (!extensions || extensions.some((ext) => entry.name.endsWith(ext))) {
        out.push(full);
      }
    }
  }
  return out;
}

/**
 * Entfernt `//`- und `/* ... *\/`-Kommentare unter Erhalt aller Zeilenumbrüche,
 * sodass gefundene Treffer exakte Zeilennummern behalten.
 */
function stripCommentsPreserveLines(source) {
  let result = '';
  let i = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        result += '\n';
      }
      i += 1;
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 2;
      } else {
        if (ch === '\n') result += '\n';
        i += 1;
      }
      continue;
    }

    if (inSingle) {
      result += ch;
      if (ch === '\\' && i + 1 < source.length) {
        result += next;
        i += 2;
        continue;
      }
      if (ch === "'") inSingle = false;
      i += 1;
      continue;
    }

    if (inDouble) {
      result += ch;
      if (ch === '\\' && i + 1 < source.length) {
        result += next;
        i += 2;
        continue;
      }
      if (ch === '"') inDouble = false;
      i += 1;
      continue;
    }

    if (inTemplate) {
      result += ch;
      if (ch === '\\' && i + 1 < source.length) {
        result += next;
        i += 2;
        continue;
      }
      if (ch === '`') inTemplate = false;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }

    if (ch === "'") inSingle = true;
    else if (ch === '"') inDouble = true;
    else if (ch === '`') inTemplate = true;

    result += ch;
    i += 1;
  }

  return result;
}

function skipBalancedBlock(source, openIdx, openChar, closeChar) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openIdx; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') i += 1;
      else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') i += 1;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '\\') i += 1;
      else if (ch === '`') inTemplate = false;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }

    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Extrahiert einen Funktions- oder Objektblock (überspringt Parameter & TS-Rückgabetypen).
 */
function extractBlockBySignature(source, signatureRegex) {
  const match = signatureRegex.exec(source);
  if (!match) return null;
  const startIdx = match.index;
  let searchFrom = startIdx;

  if (/\bfunction\b/.test(match[0])) {
    const openParen = source.indexOf('(', startIdx);
    if (openParen !== -1) {
      const closeParen = skipBalancedBlock(source, openParen, '(', ')');
      if (closeParen !== -1) searchFrom = closeParen + 1;
    }
  }

  let angleDepth = 0;
  for (let i = searchFrom; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '=' && source[i + 1] === '>') {
      i += 1;
      continue;
    }
    if (ch === '<') {
      angleDepth += 1;
      continue;
    }
    if (ch === '>' && angleDepth > 0) {
      angleDepth -= 1;
      continue;
    }
    if (ch === '{' && angleDepth === 0) {
      const closeBrace = skipBalancedBlock(source, i, '{', '}');
      if (closeBrace === -1) return null;
      // Falls direkt auf ein Return-Type-Objekt `{ ... } {` folgt, zur Funktionsklammer springen
      let peek = closeBrace + 1;
      while (peek < source.length && /\s/.test(source[peek])) peek += 1;
      if (/\bfunction\b/.test(match[0]) && source[peek] === '{') {
        i = peek - 1;
        continue;
      }
      return {
        body: source.slice(startIdx, closeBrace + 1),
        startLine: source.slice(0, startIdx).split('\n').length,
        endLine: source.slice(0, closeBrace + 1).split('\n').length
      };
    }
  }
  return null;
}

function findPatternLines(text, regex) {
  const hits = [];
  const lines = text.split('\n');
  for (let idx = 0; idx < lines.length; idx += 1) {
    regex.lastIndex = 0;
    const match = regex.exec(lines[idx]);
    if (match) {
      hits.push({ line: idx + 1, match: match[0], text: lines[idx].trim() });
    }
  }
  return hits;
}

function runPreBuildChecks() {
  const errors = [];
  const srcFiles = collectFiles(SRC_DIR, ['.ts', '.tsx']);
  const fileContents = new Map();
  for (const file of srcFiles) {
    fileContents.set(file, fs.readFileSync(file, 'utf8'));
  }

  // ── 1. Kein doppeltes BanditUserPreferences-Interface ──────────────────────
  let typesCount = 0;
  for (const [file, content] of fileContents.entries()) {
    const rel = toPosixRel(file);
    const hits = findPatternLines(content, /\binterface\s+BanditUserPreferences\b/);
    for (const h of hits) {
      if (rel === 'src/types.ts') {
        typesCount += 1;
      } else {
        errors.push(`[1-Prefs] ${rel}:${h.line} — doppeltes interface BanditUserPreferences (${h.text})`);
      }
    }
  }
  if (typesCount === 0) {
    errors.push('[1-Prefs] src/types.ts — kanonisches interface BanditUserPreferences fehlt');
  }

  // ── 2. Voll-Backup-v2-Vollständigkeit (STORAGE_KEYS in Export & Import) ───
  const storagePath = path.join(SRC_DIR, 'services', 'storage.ts');
  const storageSrc = fs.readFileSync(storagePath, 'utf8');
  const keysBlock = extractBlockBySignature(storageSrc, /export\s+const\s+STORAGE_KEYS\s*=/);
  if (!keysBlock) {
    errors.push('[2-Backup] src/services/storage.ts — STORAGE_KEYS nicht gefunden');
  } else {
    const keyMatches = [...keysBlock.body.matchAll(/^\s*([A-Z0-9_]+)\s*:/gm)].map((m) => m[1]);
    const exportBlock = extractBlockBySignature(
      storageSrc,
      /export\s+async\s+function\s+downloadFullBackupV2\b/
    );
    const importBlock = extractBlockBySignature(
      storageSrc,
      /export\s+async\s+function\s+importFullBackupV2\b/
    );

    if (!exportBlock || !importBlock) {
      errors.push('[2-Backup] src/services/storage.ts — downloadFullBackupV2 oder importFullBackupV2 nicht gefunden');
    } else {
      // Erfasse alle lokalen Speicher-/Lade-Helfer in storage.ts, die von Export/Import aufgerufen werden
      const fnBlocks = new Map();
      const fnHeaderRegex = /(?:export\s+)?(?:async\s+)?function\s+([a-zA-Z0-9_]+)\s*\(/g;
      let fnMatch;
      while ((fnMatch = fnHeaderRegex.exec(storageSrc)) !== null) {
        const fnName = fnMatch[1];
        const block = extractBlockBySignature(
          storageSrc.slice(fnMatch.index),
          new RegExp(`function\\s+${fnName}\\b`)
        );
        if (block) fnBlocks.set(fnName, block.body);
      }

      const collectResolvedStorageKeys = (rootBody) => {
        const visitedFns = new Set();
        const queue = [rootBody];
        const foundKeys = new Set();

        while (queue.length > 0) {
          const chunk = queue.shift();
          for (const m of chunk.matchAll(/STORAGE_KEYS\.([A-Z0-9_]+)/g)) {
            foundKeys.add(m[1]);
          }
          for (const m of chunk.matchAll(/\b([a-zA-Z0-9_]+)\s*\(/g)) {
            const callee = m[1];
            if (!visitedFns.has(callee) && fnBlocks.has(callee)) {
              visitedFns.add(callee);
              queue.push(fnBlocks.get(callee));
            }
          }
        }
        return foundKeys;
      };

      const exportedKeys = collectResolvedStorageKeys(exportBlock.body);
      const importedKeys = collectResolvedStorageKeys(importBlock.body);

      // Explizite kleine Allowlist ausschließlich für den Snapshot-Hauptkey & flüchtigen Tages-Cache
      const BACKUP_ALLOWLIST = new Set([
        'STATE', // Haupt-Snapshot (AppStateSnapshot / IDB_STATE_KEY via savePersistedState)
        'FIRED_REMINDERS' // Flüchtiger Tages-Deduplizierungs-Cache für aktive Erinnerungen
      ]);

      for (const key of keyMatches) {
        if (BACKUP_ALLOWLIST.has(key)) continue;
        if (!exportedKeys.has(key)) {
          errors.push(
            `[2-Backup] src/services/storage.ts — STORAGE_KEYS.${key} fehlt in downloadFullBackupV2 (Export)`
          );
        }
        if (!importedKeys.has(key)) {
          errors.push(
            `[2-Backup] src/services/storage.ts — STORAGE_KEYS.${key} fehlt in importFullBackupV2 (Import)`
          );
        }
      }
    }
  }

  // ── 3. Keine hardcoded Projekt-IDs außerhalb BrandConfig / Seeds / Migration ──
  const migrationBlock = extractBlockBySignature(storageSrc, /function\s+migrateProjectInternal\b/);
  const ALLOWED_PROJECT_ID_FILES = new Set([
    'src/config/brandConfig.ts',
    'src/data/pizzaBanditTsaSeed.ts',
    'src/services/neutralStarterSeed.ts'
  ]);
  for (const [file, content] of fileContents.entries()) {
    const rel = toPosixRel(file);
    if (ALLOWED_PROJECT_ID_FILES.has(rel)) continue;
    const hits = findPatternLines(content, /['"`](?:proj-foodtruck|proj-baeckerei)['"`]/);
    for (const h of hits) {
      if (
        rel === 'src/services/storage.ts' &&
        migrationBlock &&
        h.line >= migrationBlock.startLine &&
        h.line <= migrationBlock.endLine
      ) {
        continue;
      }
      errors.push(`[3-ProjId] ${rel}:${h.line} — verbotene hardcoded Projekt-ID ${h.match}`);
    }
  }

  // ── 4. Keine BYOK-Marken-Leaks (case-insensitiv) & keine Akku-Regressions ───
  const ALLOWED_BRAND_FILES = new Set([
    'src/config/brandConfig.ts',
    'src/data/pizzaBanditTsaSeed.ts'
  ]);
  const ALLOWED_EXTENDED_BYOK_FILES = new Set([
    'src/config/brandConfig.ts',
    'src/data/pizzaBanditTsaSeed.ts',
    'src/services/azureSpeech.ts',
    'src/plugins/posTapClicker.tsx'
  ]);
  // Technische Key-/Event-/Provider-/Helper-Namen (Storage-Keys bleiben für Backup-Abwärtskompatibilität erhalten)
  const TECH_IDENTIFIER_MASK_REGEX =
    /\b(?:banditos_[a-z0-9_]+|banditos:[a-z0-9-]+|azure-gisela|testGiselaVoice|handleTestGiselaVoice|giselaTesting|giselaTestStatus)\b/g;

  for (const [file, content] of fileContents.entries()) {
    const rel = toPosixRel(file);
    const codeOnly = stripCommentsPreserveLines(content);

    const energyHits = findPatternLines(
      codeOnly,
      /\b(?:energyPlannerEnabled|filterTasksByEnergy)\b/
    );
    for (const h of energyHits) {
      errors.push(`[4-Legacy] ${rel}:${h.line} — verbotener Akku-Regressions-Treffer "${h.match}"`);
    }

    const inStorageMigration = (lineNo) =>
      rel === 'src/services/storage.ts' &&
      Boolean(migrationBlock) &&
      lineNo >= migrationBlock.startLine &&
      lineNo <= migrationBlock.endLine;

    if (!ALLOWED_BRAND_FILES.has(rel)) {
      const brandHits = findPatternLines(
        codeOnly,
        /(?:pizza[- ]bandit|bandit\.os|brotopie|wakenitz|bäckerei)/i
      );
      for (const h of brandHits) {
        if (inStorageMigration(h.line)) continue;
        errors.push(`[4-BYOK] ${rel}:${h.line} — harter Marken-Leak "${h.match}" (${h.text})`);
      }
    }

    if (!ALLOWED_EXTENDED_BYOK_FILES.has(rel)) {
      const maskedCode = codeOnly.replace(TECH_IDENTIFIER_MASK_REGEX, (m) => '_'.repeat(m.length));
      const extHits = findPatternLines(
        maskedCode,
        /\b(?:banditos|pizza[- ]bandit|baeckerei|brotopie|gisela)\b/i
      );
      for (const h of extHits) {
        if (inStorageMigration(h.line)) continue;
        errors.push(`[4-BYOK-Ext] ${rel}:${h.line} — erweiterter Marken-/Stimmen-Treffer "${h.match}" (${h.text})`);
      }
    }
  }

  // index.html & vite.config.ts BYOK-Neutralitäts-Check
  const indexHtmlPath = path.join(PROJECT_ROOT, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    const htmlContent = fs.readFileSync(indexHtmlPath, 'utf8');
    const htmlHits = findPatternLines(
      htmlContent,
      /\b(?:banditos|pizza[- ]bandit|bandit\.os|baeckerei|bäckerei|brotopie|wakenitz|gisela)\b/i
    );
    for (const h of htmlHits) {
      errors.push(`[4-BYOK-Ext] index.html:${h.line} — Marken-Leak "${h.match}" (${h.text})`);
    }
  }

  const viteConfigPath = path.join(PROJECT_ROOT, 'vite.config.ts');
  if (fs.existsSync(viteConfigPath)) {
    const viteSrc = stripCommentsPreserveLines(fs.readFileSync(viteConfigPath, 'utf8'));
    const hasNeutralGuard =
      viteSrc.includes("process.env.VITE_STARTER_PROFILE === 'neutral'") &&
      /isNeutralBuild\s*\?/.test(viteSrc);
    if (!hasNeutralGuard) {
      errors.push(
        '[4-BYOK-Ext] vite.config.ts — fehlender `VITE_STARTER_PROFILE === "neutral"`-Manifest-Guard'
      );
    }
    const viteLines = viteSrc.split('\n');
    for (let i = 0; i < viteLines.length; i += 1) {
      if (/(?:banditos|pizza[- ]bandit|baeckerei|brotopie|gisela)/i.test(viteLines[i])) {
        if (!viteLines[i].includes('isNeutralBuild')) {
          errors.push(
            `[4-BYOK-Ext] vite.config.ts:${i + 1} — ungeschützter BYOK-Treffer außerhalb isNeutralBuild-Branch`
          );
        }
      }
    }
  }

  // ── 4b. Prefs-Schema-Sync (BanditUserPreferences vs DEFAULT_USER_PREFS & normalizeUserPrefs) ──
  const typesPath = path.join(SRC_DIR, 'types.ts');
  const typesSrc = fs.readFileSync(typesPath, 'utf8');
  const prefsInterfaceBlock = extractBlockBySignature(
    typesSrc,
    /export\s+interface\s+BanditUserPreferences\b/
  );
  const defaultPrefsBlock = extractBlockBySignature(
    storageSrc,
    /export\s+const\s+DEFAULT_USER_PREFS\b[^=]*=/
  );
  const normalizePrefsBlock = extractBlockBySignature(
    storageSrc,
    /export\s+function\s+normalizeUserPrefs\b/
  );
  if (!prefsInterfaceBlock || !defaultPrefsBlock || !normalizePrefsBlock) {
    errors.push(
      '[4b-PrefsSync] BanditUserPreferences, DEFAULT_USER_PREFS oder normalizeUserPrefs nicht gefunden'
    );
  } else {
    const prefFields = [...prefsInterfaceBlock.body.matchAll(/^\s*([a-zA-Z0-9_]+)\s*\??\s*:/gm)].map(
      (m) => m[1]
    );
    for (const field of prefFields) {
      if (!new RegExp(`\\b${field}\\s*:`).test(defaultPrefsBlock.body)) {
        errors.push(
          `[4b-PrefsSync] src/services/storage.ts — Feld "${field}" fehlt in DEFAULT_USER_PREFS`
        );
      }
      if (!new RegExp(`\\b${field}\\b`).test(normalizePrefsBlock.body)) {
        errors.push(
          `[4b-PrefsSync] src/services/storage.ts — Feld "${field}" fehlt in normalizeUserPrefs`
        );
      }
    }

    // ── 4c. BanditUserPreferences Boolean-UI-Parität (Zentrale) ───────────────
    const BACKOFFICE_UI_ALLOWLIST = new Set([
      'onboardingCompleted' // Interner Erststart-Status (wird durch ByokOnboardingModal & System-Reset gesteuert)
    ]);
    let backofficeCombinedCode = '';
    for (const [file, content] of fileContents.entries()) {
      const rel = toPosixRel(file);
      if (rel.startsWith('src/core/backoffice/') && rel.endsWith('.tsx')) {
        backofficeCombinedCode += `\n${stripCommentsPreserveLines(content)}`;
      }
    }
    const booleanPrefFields = [
      ...prefsInterfaceBlock.body.matchAll(/^\s*([a-zA-Z0-9_]+)\s*\??\s*:\s*boolean\b/gm)
    ].map((m) => m[1]);
    for (const field of booleanPrefFields) {
      if (BACKOFFICE_UI_ALLOWLIST.has(field)) continue;
      if (!new RegExp(`\\b${field}\\b`).test(backofficeCombinedCode)) {
        errors.push(
          `[4c-PrefsParity] Boolean-Schalter "${field}" in BanditUserPreferences hat keinen sichtbaren Toggle unter src/core/backoffice/`
        );
      }
    }
  }

  // ── 5. Design-DNA-Wächter: Keine Mini-Schriften < 12px ────────────────────
  for (const [file, content] of fileContents.entries()) {
    const rel = toPosixRel(file);
    const hits = findPatternLines(content, /\btext-\[(?:[0-9]|10|11)px\]/);
    for (const h of hits) {
      errors.push(`[5-Font] ${rel}:${h.line} — Schriftgröße < 12px unzulässig: ${h.match}`);
    }
  }

  // ── 6. Signal-Rot-Wächter (Charta: Notifications/Warnungen/Löschen erlaubt; keine Überfälligkeits-Schuld-Badges) ──
  const ALLOWED_SIGNAL_RED_FILES = new Set([
    'src/config/designTokens.ts',
    'src/types.ts',
    'src/data/pizzaBanditTsaSeed.ts',
    'src/components/RaccoonAvatar.tsx'
  ]);
  const SIGNAL_RED_CONTEXT_REGEX =
    /(?:lösch|loesch|delete|remove|trash|clear|leeren|verwerf|dismiss|warn|alert|role="alert"|fehler|error|notif|unread|ungelesen|neuigkeit|badge|dot|reset|zurücksetz|cancel|abbrech)/i;
  const OVERDUE_GUILT_REGEX =
    /(?:überfällig|ueberfaellig|overdue|verpasst|versäumt|frist\s*abgelaufen|schuld)/i;
  for (const [file, content] of fileContents.entries()) {
    const rel = toPosixRel(file);
    const codeOnly = stripCommentsPreserveLines(content);
    const codeLines = codeOnly.split('\n');
    const hits = findPatternLines(
      codeOnly,
      /\b(?:text|bg|border|ring|from|to|via)-red-(?:400|500|600|700)\b|#EF4444|signalRed/i
    );
    for (const h of hits) {
      const ctxSlice = codeLines
        .slice(Math.max(0, h.line - 5), Math.min(codeLines.length, h.line + 4))
        .join(' ');
      if (OVERDUE_GUILT_REGEX.test(ctxSlice)) {
        errors.push(
          `[6-SignalRed] ${rel}:${h.line} — verbotenes Überfälligkeits-/Schuld-Alarm-Rot: ${h.match}`
        );
        continue;
      }
      if (ALLOWED_SIGNAL_RED_FILES.has(rel)) continue;
      if (!SIGNAL_RED_CONTEXT_REGEX.test(ctxSlice)) {
        errors.push(
          `[6-SignalRed] ${rel}:${h.line} — Signal-Rot ohne Kontext (Notification/Warnung/Löschen): ${h.match}`
        );
      }
    }
  }

  // ── 6b. Alt-Canvas/Surface-Hex-Wächter (#111317, #191C22, #181A1B, #0E1011) ──
  const ALLOWED_OLD_HEX_FILES = new Set([
    'src/components/RaccoonAvatar.tsx', // SVG-Illustration Maskottchen (#181A1B)
    'src/data/pizzaBanditTsaSeed.ts' // SVG-Riss/Seed-Artwork (#181A1B)
  ]);
  const styleAndSrcFiles = collectFiles(SRC_DIR, ['.ts', '.tsx', '.css']);
  for (const file of styleAndSrcFiles) {
    const rel = toPosixRel(file);
    if (ALLOWED_OLD_HEX_FILES.has(rel)) continue;
    const content = fs.readFileSync(file, 'utf8');
    const codeOnly = stripCommentsPreserveLines(content);
    const oldHexHits = findPatternLines(codeOnly, /#(?:111317|191C22|181A1B|0E1011)\b/i);
    for (const h of oldHexHits) {
      errors.push(`[6b-OldHex] ${rel}:${h.line} — veralteter Surface-Hexcode ${h.match} (${h.text})`);
    }
  }

  // ── 6c. Begleiter-Petrol-Wächter (nur KI-, Begleiter- & Vorarbeiter-Flächen) ──
  const ALLOWED_PETROL_FILES = new Set([
    'src/config/designTokens.ts',
    'src/config/brandConfig.ts',
    'src/index.css',
    'src/core/front/HexThumbHub.tsx',
    'src/core/VoiceModal.tsx',
    'src/core/front/FrontHeader.tsx',
    'src/core/front/ForemanInboxCard.tsx',
    'src/core/front/AppDeckView.tsx',
    'src/core/front/MiniAppGrid.tsx',
    'src/core/front/HomeScreenView.tsx', // Begleiter-Sechseck-Logo im Kopfemblem (SVG)
    'src/core/front/ProjectColorPicker.tsx',
    'src/data/pizzaBanditTsaSeed.ts'
  ]);
  for (const file of styleAndSrcFiles) {
    const rel = toPosixRel(file);
    if (rel.startsWith('src/core/companion/') || ALLOWED_PETROL_FILES.has(rel)) continue;
    const content = fs.readFileSync(file, 'utf8');
    const codeOnly = stripCommentsPreserveLines(content);
    const petrolHits = findPatternLines(codeOnly, /#(?:14B8A6|2DD4BF|0D9488|0A9396)\b/i);
    for (const h of petrolHits) {
      errors.push(
        `[6c-Petrol] ${rel}:${h.line} — Begleiter-Petrol ${h.match} auf Nicht-KI-Element unzulässig (${h.text})`
      );
    }
  }

  // ── 7. Repo-Hygiene (keine temporären Commit-/Merge-/Output-Textdateien) ──
  const TEMP_TXT_REGEX = /^(?:commit.*|merge.*|output)\.txt$/i;
  for (const checkDir of [PROJECT_ROOT, REPO_PARENT_ROOT]) {
    if (!fs.existsSync(checkDir)) continue;
    const entries = fs.readdirSync(checkDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && TEMP_TXT_REGEX.test(entry.name)) {
        const rel = toPosixRel(path.join(checkDir, entry.name), REPO_PARENT_ROOT);
        errors.push(`[7-Hygiene] ${rel} — temporäre Hilfsdatei im Repo gefunden`);
      }
    }
  }

  // ── 8. Lazy-Loading (`BackofficeWorkspace`) & ObjectURL-Hygiene ────────────
  const appPath = path.join(SRC_DIR, 'App.tsx');
  if (fs.existsSync(appPath)) {
    const appCode = stripCommentsPreserveLines(fs.readFileSync(appPath, 'utf8'));
    if (/^\s*import\s+(?!type\b)[^\n;]*BackofficeWorkspace\b/m.test(appCode)) {
      errors.push(
        '[8-Lazy] src/App.tsx — BackofficeWorkspace darf nicht statisch importiert werden (React.lazy erforderlich)'
      );
    }
    if (!/(?:React\.)?lazy\s*\([\s\S]*?BackofficeWorkspace/.test(appCode)) {
      errors.push(
        '[8-Lazy] src/App.tsx — BackofficeWorkspace muss per React.lazy geladen werden'
      );
    }
  }

  for (const [file, content] of fileContents.entries()) {
    const rel = toPosixRel(file);
    const codeOnly = stripCommentsPreserveLines(content);
    if (codeOnly.includes('URL.createObjectURL(') && !codeOnly.includes('URL.revokeObjectURL(')) {
      errors.push(
        `[8-ObjectURL] ${rel} — URL.createObjectURL ohne URL.revokeObjectURL in derselben Datei`
      );
    }
  }

  if (errors.length > 0) {
    console.error('❌ Selbst-Check (Pre-Build) FEHLGESCHLAGEN:\n');
    for (const err of errors) {
      console.error(`  • ${err}`);
    }
    console.error(`\nGesamt: ${errors.length} Verstoß/Verstöße.`);
    process.exit(1);
  }

  console.log('✅ Selbst-Check (Pre-Build): Alle Prüfregeln bestanden (0 Verstöße).');
}

function runDistChecks() {
  if (!fs.existsSync(DIST_ASSETS_DIR)) {
    console.error('❌ Selbst-Check (--dist): dist/assets/ nicht gefunden. Zuerst `vite build` ausführen.');
    process.exit(1);
  }

  const MAX_CHUNK_BYTES = 900 * 1024; // 900 KB Obergrenze (< 1 MiB esbuild/Windows-Schutz)
  const MAX_ENTRY_BYTES = 450 * 1024; // 450 KB Obergrenze für den Entry-Chunk index-*.js
  const jsFiles = collectFiles(DIST_ASSETS_DIR, ['.js']);
  if (jsFiles.length === 0) {
    console.error('❌ Selbst-Check (--dist): Keine .js-Chunks in dist/assets/ gefunden.');
    process.exit(1);
  }

  const oversized = [];
  let maxChunkName = '';
  let maxChunkBytes = 0;
  let entryChunkName = '';
  let entryChunkBytes = 0;

  for (const file of jsFiles) {
    const stat = fs.statSync(file);
    const rel = toPosixRel(file);
    const baseName = path.basename(file);
    if (stat.size > maxChunkBytes) {
      maxChunkBytes = stat.size;
      maxChunkName = rel;
    }
    if (/^index-.*\.js$/i.test(baseName)) {
      entryChunkName = rel;
      entryChunkBytes = stat.size;
      if (stat.size > MAX_ENTRY_BYTES) {
        oversized.push(
          `${rel}: ${(stat.size / 1024).toFixed(1)} KB (Entry-Chunk-Limit: 450.0 KB)`
        );
      }
    }
    if (stat.size > MAX_CHUNK_BYTES) {
      oversized.push(`${rel}: ${(stat.size / 1024).toFixed(1)} KB (Limit: 900.0 KB)`);
    }
  }

  if (oversized.length > 0) {
    console.error('❌ Selbst-Check (--dist) FEHLGESCHLAGEN – Chunk-Limit überschritten:');
    for (const item of oversized) {
      console.error(`  • ${item}`);
    }
    process.exit(1);
  }

  console.log(
    `✅ Selbst-Check (--dist): ${jsFiles.length} JS-Chunks geprüft, Entry ${
      entryChunkName || '-'
    } (${(entryChunkBytes / 1024).toFixed(1)} KB <= 450 KB), größter Chunk ${maxChunkName} (${(
      maxChunkBytes / 1024
    ).toFixed(1)} KB < 900 KB).`
  );
}

if (isDistMode) {
  runDistChecks();
} else {
  runPreBuildChecks();
}
