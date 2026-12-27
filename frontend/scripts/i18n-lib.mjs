// Shared logic for the translation checks (used by check-i18n.mjs and the Vitest suite).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LOCALES = ['ru', 'kk', 'en'];

export function loadLocales() {
  return Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(readFileSync(join(ROOT, 'src/locales', `${l}.json`), 'utf8'))]));
}

/** Placeholder names in a message: `{name}` and the variable of `{count, plural, ...}`. */
export function placeholders(message) {
  const names = new Set();
  let rest = message;
  const plural = /\{(\w+),\s*plural,/g;
  let m;
  while ((m = plural.exec(message))) names.add(m[1]);
  rest = rest.replace(/\{\w+,\s*plural,(?:[^{}]|\{[^{}]*\})*\}/g, '');
  for (const x of rest.matchAll(/\{(\w+)\}/g)) names.add(x[1]);
  return [...names].sort();
}

/** Values of `export const NAME = [...] as const` arrays in src/api/types.ts (or another file of src/api). */
export function enumValues(name, file = 'types.ts') {
  const src = readFileSync(join(ROOT, 'src/api', file), 'utf8');
  const m = src.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`));
  if (!m) throw new Error(`enum ${name} not found`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

/** Keys built at runtime from fixed vocabularies, e.g. `interest.${id}`. */
export function dynamicKeys() {
  const keys = [];
  const add = (prefix, values) => values.forEach((v) => keys.push(`${prefix}.${v}`));
  add('role', enumValues('ROLES'));
  add('organisationType', enumValues('ORGANISATION_TYPES', 'adminApi.ts'));
  add('organisationTab', ['ALL', ...enumValues('ORGANISATION_TYPES', 'adminApi.ts')]);
  add('consentRelationship', enumValues('CONSENT_RELATIONSHIPS', 'childApi.ts'));
  add('city', enumValues('CITIES'));
  add('interest', enumValues('INTERESTS'));
  add('dayPart', enumValues('DAY_PARTS'));
  add('mentorStatus', enumValues('MENTOR_STATUSES', 'mentorTypes.ts'));
  add('mentorStatusText', enumValues('MENTOR_STATUSES', 'mentorTypes.ts'));
  add('maritalStatus', enumValues('MARITAL_STATUSES', 'mentorTypes.ts'));
  add('meetingFormat', enumValues('MEETING_FORMATS', 'mentorTypes.ts'));
  add('document', enumValues('APPLICANT_DOCUMENTS', 'mentorTypes.ts'));
  add('document', enumValues('SPOUSE_DOCUMENTS', 'mentorTypes.ts'));
  add('document', enumValues('GRADUATE_DOCUMENTS', 'graduateApi.ts'));
  add('review', enumValues('APPLICANT_KINDS', 'reviewApi.ts'));
  add('graduateStatusText', enumValues('MENTOR_STATUSES', 'mentorTypes.ts'));
  return keys;
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

/** Literal keys passed to t('...') or textKey="..." in the source. */
export function staticKeys() {
  const keys = new Set();
  for (const file of walk(join(ROOT, 'src'))) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*'([\w.]+)'/g)) keys.add(m[1]);
    for (const m of src.matchAll(/textKey="([\w.]+)"/g)) keys.add(m[1]);
  }
  return [...keys];
}

/** Returns a list of human-readable problems; empty means the dictionaries are consistent. */
export function checkTranslations(dicts = loadLocales()) {
  const problems = [];
  const base = dicts.ru;
  const baseKeys = Object.keys(base);
  for (const lang of LOCALES) {
    const keys = Object.keys(dicts[lang]);
    for (const k of baseKeys) if (!(k in dicts[lang])) problems.push(`${lang}: missing key "${k}"`);
    for (const k of keys) if (!(k in base)) problems.push(`${lang}: extra key "${k}" (not in ru.json)`);
    for (const k of keys) {
      const v = dicts[lang][k];
      if (typeof v !== 'string' || !v.trim()) problems.push(`${lang}: empty value for "${k}"`);
      else if (k in base && placeholders(v).join() !== placeholders(base[k]).join()) {
        problems.push(`${lang}: placeholders of "${k}" are {${placeholders(v)}} but ru has {${placeholders(base[k])}}`);
      }
    }
  }
  for (const k of [...staticKeys(), ...dynamicKeys()]) {
    if (!(k in base)) problems.push(`source uses key "${k}" that is missing from ru.json`);
  }
  return problems;
}
