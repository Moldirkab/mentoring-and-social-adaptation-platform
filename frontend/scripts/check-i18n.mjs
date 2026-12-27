// Verifies that ru.json, kk.json and en.json have the same keys and placeholders,
// and that every key used in the source exists. Exit code 1 on any problem.
import { checkTranslations, loadLocales } from './i18n-lib.mjs';

const dicts = loadLocales();
const problems = checkTranslations(dicts);
if (problems.length) {
  console.error(`Translation check failed (${problems.length} problems):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`Translation check passed: ${Object.keys(dicts.ru).length} keys in ru, kk and en, placeholders match.`);
