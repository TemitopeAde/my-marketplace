#!/usr/bin/env node
/**
 * Checks the translation catalogs in src/lib/i18n/catalog against English (the source of truth).
 *
 *   npm run i18n:check            check every language
 *   npm run i18n:check -- fr de   check only these languages
 *   npm run i18n:check -- --dashboard es   check dashboard copy and shared strings it uses
 *
 * Errors (exit code 1): unknown keys, empty text, a plural message written as plain
 * text (or the reverse), a plural message without "other", unknown plural forms, and
 * placeholders such as {name} that are not in the English text or that the translation drops.
 * Missing translated strings use the app's English fallback and are counted in the summary.
 * Warnings: plural forms the language needs but the translation leaves to "other".
 * The script also checks that every message key the code uses exists in English.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogDir = join(root, 'src/lib/i18n/catalog');
const CATALOGS = ['site', 'dashboard'];
const PLURAL_FORMS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);

/** Loads a catalog module (TypeScript, type-only imports) and returns its default export. */
async function loadModule(file) {
  const source = readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const module = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
  return module;
}

const loadCatalog = async (file) => (await loadModule(file)).default ?? {};

const placeholders = (text) => new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
const isPlural = (value) => typeof value === 'object' && value !== null;
const forms = (value) => (isPlural(value) ? Object.values(value) : [value]);

function pluralCategories(tag) {
  try {
    if (!Intl.PluralRules.supportedLocalesOf(tag).length) return ['other'];
    return new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  } catch { return ['other']; }
}

function checkCatalog(code, tag, name, english, translated, required = Object.keys(english)) {
  const errors = [], warnings = [];
  let fallbackCount = 0;
  const needed = pluralCategories(tag);
  for (const key of Object.keys(english)) {
    if (!(key in translated)) {
      // Runtime translators layer English after the selected locale, so these messages remain usable.
      // Report the fallback count in the summary instead of treating an intentional fallback as broken.
      if (required.includes(key)) fallbackCount += 1;
      continue;
    }
    const source = english[key], value = translated[key];
    if (isPlural(source) !== isPlural(value)) {
      errors.push(`${key}: must be ${isPlural(source) ? 'a plural object { one, other, … }' : 'plain text'}`);
      continue;
    }
    if (isPlural(value)) {
      if (typeof value.other !== 'string') errors.push(`${key}: plural message needs an "other" form`);
      for (const form of Object.keys(value)) if (!PLURAL_FORMS.has(form)) errors.push(`${key}: unknown plural form "${form}"`);
      const missingForms = needed.filter((form) => !(form in value));
      if (missingForms.length) warnings.push(`${key}: no ${missingForms.join(', ')} form (falls back to "other")`);
    }
    const allowed = new Set(forms(source).flatMap((text) => [...placeholders(String(text))]));
    const used = new Set();
    for (const text of forms(value)) {
      if (typeof text !== 'string' || !text.trim()) { errors.push(`${key}: empty text`); continue; }
      for (const placeholder of placeholders(text)) {
        used.add(placeholder);
        if (!allowed.has(placeholder)) errors.push(`${key}: unknown placeholder {${placeholder}}`);
      }
    }
    // A plural form may leave out {count} ("one message" written as a word), but every other placeholder must appear.
    for (const placeholder of allowed) {
      if (!used.has(placeholder) && !(isPlural(source) && placeholder === 'count')) errors.push(`${key}: drops placeholder {${placeholder}}`);
    }
  }
  for (const key of Object.keys(translated)) if (!(key in english)) errors.push(`unknown key ${key} (not in English)`);
  return { errors: errors.map((message) => `${code}/${name}.ts: ${message}`), warnings: warnings.map((message) => `${code}/${name}.ts: ${message}`), fallbackCount };
}

/** Message keys written as string literals in the code (t('…'), th('…'), API error keys…). */
function readMessageKeys(directory, catalogKeys) {
  const namespaces = new Set(Object.keys(catalogKeys).map((key) => key.split('.')[0]));
  const keys = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) { if (path !== catalogDir) walk(path); continue; }
      if (!/\.(ts|tsx|mjs)$/.test(entry)) continue;
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(/['"]([a-z][A-Za-z]*(?:\.[A-Za-z0-9_]+)+)['"]/g)) {
        const key = match[1];
        if (!namespaces.has(key.split('.')[0])) continue;
        if (/\.(ts|tsx|js|css|json|md|png|jpg|svg|html)$/.test(key)) continue;
        // Event names (event.type === 'account.updated', const CONNECT_EVENTS = [...],
        // case 'checkout.session.completed':) are not message keys.
        const lineStart = source.lastIndexOf('\n', match.index) + 1;
        const before = source.slice(lineStart, match.index);
        if (/\.type\s*[!=]==?\s*$/.test(before) || /^\s*(?:export\s+)?const\s+[A-Z_]*EVENTS\b/.test(before) || /^\s*case\s+$/.test(before)) continue;
        const line = source.slice(0, match.index).split('\n').length;
        keys.set(key, `${relative(root, path)}:${line}`);
      }
    }
  };
  walk(directory);
  return keys;
}

const english = {};
for (const name of CATALOGS) english[name] = await loadCatalog(join(catalogDir, 'en', `${name}.ts`));

const args = process.argv.slice(2);
const dashboardOnly = args.includes('--dashboard');
const only = args.filter((arg) => arg !== '--dashboard');
const { LOCALES, intlTag } = await loadModule(join(root, 'src/lib/i18n/locales.ts'));
const locales = LOCALES.filter(({ code }) => code !== 'en' && (!only.length || only.includes(code)));
const errors = [], warnings = [];
let fallbackCount = 0;
for (const code of only) if (!locales.some((locale) => locale.code === code)) errors.push(`unknown translation language ${code}`);

const allEnglish = { ...english.site, ...english.dashboard };
const sources = join(root, 'src');
const dashboardSources = join(sources, 'extensions/dashboard');
const dashboardKeys = dashboardOnly ? readMessageKeys(dashboardSources, allEnglish) : undefined;
// These dashboard helpers also select strings from category slugs, option codes, or error paths.
const sharedDashboardKey = /^(category\.|condition\.|delivery\.(?:PICKUP|SHIPPING|BOTH)$|report\.reason\.|editor\.|validation\.|error\.)/;
const requiredSharedKeys = dashboardKeys && Object.keys(english.site).filter((key) => dashboardKeys.has(key) || sharedDashboardKey.test(key));

for (const { code } of locales) {
  for (const name of CATALOGS) {
    const file = join(catalogDir, code, `${name}.ts`);
    if (!existsSync(file)) { errors.push(`${code}/${name}.ts: file is missing (English is shown instead)`); continue; }
    try {
      const requiredKeys = name === 'site' ? requiredSharedKeys : undefined;
      const result = checkCatalog(code, intlTag(code), name, english[name], await loadCatalog(file), requiredKeys);
      errors.push(...result.errors); warnings.push(...result.warnings);
      fallbackCount += result.fallbackCount;
    } catch (error) {
      errors.push(`${code}/${name}.ts: cannot be loaded (${error.message})`);
    }
  }
}
if (!only.length || dashboardOnly) {
  const keys = dashboardKeys ?? readMessageKeys(sources, allEnglish);
  for (const [key, where] of keys) if (!(key in allEnglish)) errors.push(`${where}: key "${key}" is not in the English catalog`);
}

for (const warning of warnings) console.warn(`warning  ${warning}`);
for (const error of errors) console.error(`error    ${error}`);
const keyCount = (requiredSharedKeys?.length ?? Object.keys(english.site).length) + Object.keys(english.dashboard).length;
console.log(`\n${locales.length} language(s), ${keyCount} English keys: ${errors.length} error(s), ${warnings.length} warning(s), ${fallbackCount} English fallback(s).`);
process.exit(errors.length ? 1 : 0);
