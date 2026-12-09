#!/usr/bin/env node
/**
 * Checks the translation catalogs in src/lib/i18n/catalog against English (the source of truth).
 *
 *   npm run i18n:check            check every language
 *   npm run i18n:check -- fr de   check only these languages
 *
 * Errors (exit code 1): missing or unknown keys, empty text, a plural message written as plain
 * text (or the reverse), a plural message without "other", unknown plural forms, and
 * placeholders such as {name} that are not in the English text or that the translation drops.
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
async function loadCatalog(file) {
  const source = readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const module = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
  return module.default ?? {};
}

/** Locale codes and Intl tags from locales.ts. */
function readLocales() {
  const source = readFileSync(join(root, 'src/lib/i18n/locales.ts'), 'utf8');
  return [...source.matchAll(/\{\s*code:\s*'([a-z-]+)'[^}]*?(?:intl:\s*'([^']+)')?[^}]*\}/g)].map(([, code, intl]) => ({ code, tag: intl ?? code }));
}

const placeholders = (text) => new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
const isPlural = (value) => typeof value === 'object' && value !== null;
const forms = (value) => (isPlural(value) ? Object.values(value) : [value]);

function pluralCategories(tag) {
  try {
    if (!Intl.PluralRules.supportedLocalesOf(tag).length) return ['other'];
    return new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  } catch { return ['other']; }
}

function checkCatalog(code, tag, name, english, translated) {
  const errors = [], warnings = [];
  const needed = pluralCategories(tag);
  for (const key of Object.keys(english)) {
    if (!(key in translated)) { errors.push(`missing key ${key}`); continue; }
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
  return { errors: errors.map((message) => `${code}/${name}.ts: ${message}`), warnings: warnings.map((message) => `${code}/${name}.ts: ${message}`) };
}

/** Message keys written as string literals in the code (t('…'), th('…'), API error keys…). */
function keysUsedInCode(english) {
  const namespaces = new Set(Object.keys(english).map((key) => key.split('.')[0]));
  const missing = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) { if (path !== catalogDir) walk(path); continue; }
      if (!/\.(ts|tsx|mjs)$/.test(entry)) continue;
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(/['"]([a-z][A-Za-z]*(?:\.[A-Za-z0-9_]+)+)['"]/g)) {
        const key = match[1];
        if (!namespaces.has(key.split('.')[0]) || key in english) continue;
        if (/\.(ts|tsx|js|css|json|md|png|jpg|svg|html)$/.test(key)) continue;
        const line = source.slice(0, match.index).split('\n').length;
        missing.set(key, `${relative(root, path)}:${line}`);
      }
    }
  };
  walk(join(root, 'src'));
  return [...missing].map(([key, where]) => `${where}: key "${key}" is not in the English catalog`);
}

const english = {};
for (const name of CATALOGS) english[name] = await loadCatalog(join(catalogDir, 'en', `${name}.ts`));

const only = process.argv.slice(2);
const locales = readLocales().filter(({ code }) => code !== 'en' && (!only.length || only.includes(code)));
const errors = [], warnings = [];

for (const { code, tag } of locales) {
  for (const name of CATALOGS) {
    const file = join(catalogDir, code, `${name}.ts`);
    if (!existsSync(file)) { errors.push(`${code}/${name}.ts: file is missing (English is shown instead)`); continue; }
    try {
      const result = checkCatalog(code, tag, name, english[name], await loadCatalog(file));
      errors.push(...result.errors); warnings.push(...result.warnings);
    } catch (error) {
      errors.push(`${code}/${name}.ts: cannot be loaded (${error.message})`);
    }
  }
}
if (!only.length) errors.push(...keysUsedInCode({ ...english.site, ...english.dashboard }));

for (const warning of warnings) console.warn(`warning  ${warning}`);
for (const error of errors) console.error(`error    ${error}`);
const keyCount = Object.keys(english.site).length + Object.keys(english.dashboard).length;
console.log(`\n${locales.length} language(s), ${keyCount} English keys: ${errors.length} error(s), ${warnings.length} warning(s).`);
process.exit(errors.length ? 1 : 0);
