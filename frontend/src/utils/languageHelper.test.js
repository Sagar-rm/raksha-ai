import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkCatalog } from '../../tests/catalogChecks';
import { LANGUAGES, RTL_LANGUAGES, SCHEDULED_LANGUAGE_CODES } from '../constants/languages';
import translations, { t } from './languageHelper';

const readCatalog = code => JSON.parse(readFileSync(`src/locales/${code}.json`, 'utf8'));
const english = readCatalog('en');

describe('translation coverage', () => {
  it('parses the helper as JavaScript and registers exactly the supported locales', () => {
    execFileSync(process.execPath, ['--check', 'src/utils/languageHelper.js']);
    const codes = ['en', ...SCHEDULED_LANGUAGE_CODES].sort();
    expect(new Set(codes).size).toBe(23);
    expect(LANGUAGES.map(l => l.code).sort()).toEqual(codes);
    expect(Object.keys(translations).sort()).toEqual(codes);
    expect(readdirSync('src/locales').filter(f => f.endsWith('.json')).sort())
      .toEqual(codes.map(code => `${code}.json`));
    expect([...RTL_LANGUAGES].sort()).toEqual(['kas', 'sd', 'ur']);
  });

  it.each(LANGUAGES)('$name has every source key and resolves without fallback', ({ code }) => {
    const source = readCatalog(code);
    checkCatalog(code, source, english);
    expect(translations[code]).toEqual(source);
    for (const [key, value] of Object.entries(source)) {
      expect(t(key, code), `${code}.${key}`).toBe(value);
    }
  });

  it('keeps the public defaults for unknown languages and keys', () => {
    expect(t('dashboard')).toBe('Dashboard');
    expect(t('dashboard', 'unknown')).toBe('Dashboard');
    expect(t('notTranslated', 'hi')).toBe('notTranslated');
    expect(t('constructor', 'hi')).toBe('constructor');
  });

  it('rejects missing, blank, copied, mixed-script and repeated entries before lookup', () => {
    const source = readCatalog('hi');
    delete source.map;
    expect(() => checkCatalog('hi', source, english)).toThrow();
    for (const map of ['', ' ', english.map, 'मानচিত্র', 'Map मानचित्र']) {
      expect(() => checkCatalog('hi', { ...source, map }, english)).toThrow();
    }
    const repeated = { ...source, map: source.about, family: source.about, rescue: source.about };
    expect(() => checkCatalog('hi', repeated, english)).toThrow();
  });
});
