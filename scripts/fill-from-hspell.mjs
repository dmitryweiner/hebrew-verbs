// Fills the lines of data/verbs.tsv that scripts/verb-list.mjs left without a
// binyan ("?": no Wiktionary table) with the binyan and root Hspell's verb
// generator knows. Hspell's woo prints only the forms; a copy of it in
// .cache/woo-roots/ is patched to print the root, binyan and options of each
// verb block too (Hspell is AGPL: used here only, nothing of it ships). A
// paal takes its future vowel from Hspell's options (קל_אפעל: a, קל_אפעול: o).
// The line gets a note "by hand: no Wiktionary table; binyan and root from
// Hspell (options)", so verb-list.mjs keeps it. Hspell does not tell shin
// from sin: mark שׂ in the root by hand (the listed lines are printed).
// Then: node scripts/probe/compare.mjs --conjugator --list data/verbs.tsv --summary
//
//   node scripts/fill-from-hspell.mjs [--pick קודד=piel,הוסר=סור]
//
// --pick chooses by binyan or root where Hspell has the lemma twice (הוסר is
// the hufal of סור and of נסר alike). Needs
// .cache/dl/hspell-1.4/ (scripts/fetch-sources.sh) and perl. Example: after
// `node scripts/verb-list.mjs --count 2000` printed lines with "?".

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const hspell = resolve(root, '.cache/dl/hspell-1.4');
const work = resolve(root, '.cache/woo-roots');
const LIST = resolve(root, 'data/verbs.tsv');
const { values: args } = parseArgs({ options: { pick: { type: 'string', default: '' } } });
const pick = new Map(
  args.pick
    .split(',')
    .filter(Boolean)
    .map((p) => p.split('=')),
);

// woo's binyan codes, in its order: qal, niqtal, qitel, qutal, hitqatel, hiqtil, huqtal.
const BINYAN = { a: 'paal', b: 'nifal', c: 'piel', d: 'pual', e: 'hitpael', f: 'hifil', g: 'hufal' };
const FINAL = { כ: 'ך', מ: 'ם', נ: 'ן', פ: 'ף', צ: 'ץ' };

/** Hspell's verbs by their first form (the past 3ms): [{ root, binyan, options }]. */
function hspellRoots() {
  mkdirSync(work, { recursive: true });
  copyFileSync(resolve(hspell, 'woo'), resolve(work, 'woo'));
  // The end of a verb block (not the pa'ul one, which ends "if $s").
  const woo = readFileSync(resolve(work, 'woo'), 'latin1').replace(
    /^(\s*)print "-----\\n";$/m,
    '$1print "#ROOT ".$w->{root}." ".$w->{binyan}." ".$optstring."\\n"; print "-----\\n";',
  );
  writeFileSync(resolve(work, 'woo'), woo, 'latin1');
  const run = spawnSync('perl', ['-w', resolve(work, 'woo'), '-d', resolve(hspell, 'woo.dat')], {
    cwd: work,
    maxBuffer: 1 << 30,
  });
  if (run.status !== 0) throw new Error(`woo failed: ${run.stderr.toString()}`);
  const text = new TextDecoder('iso-8859-8').decode(run.stdout);
  const roots = new Map();
  let first = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('#ROOT ')) {
      const [, r, b, options] = line.split(' ');
      if (first && BINYAN[b]) {
        const list = roots.get(first) ?? [];
        if (!list.some((x) => x.root === r && x.binyan === BINYAN[b])) list.push({ root: r, binyan: BINYAN[b], options });
        roots.set(first, list);
      }
      first = null;
    } else if (line.startsWith('-----')) first = null;
    else if (!first) {
      const word = line.split(' ')[0];
      if (word && !word.includes('+')) first = word.replace(/^L/, 'ל');
    }
  }
  return roots;
}

/** woo's root notation (J ג', y/w a consonantal י/ו, h a final ה) as data/verbs.tsv writes it. */
const rootOf = (r) =>
  r
    .replace(/J/g, "ג'")
    .replace(/Z/g, "ז'")
    .replace(/C/g, "צ'")
    .replace(/[yY]/g, 'י')
    .replace(/[wW]/g, 'ו')
    .replace(/h$/, 'ה')
    .replace(/.$/, (c) => FINAL[c] ?? c);

const roots = hspellRoots();
const filled = [];
const left = [];
const lines = readFileSync(LIST, 'utf8')
  .split('\n')
  .map((line) => {
    const c = line.split('\t');
    if (line.startsWith('#') || c[2] !== '?') return line;
    const all = roots.get(c[0]) ?? [];
    const want = pick.get(c[0]);
    const found = want ? all.filter((x) => x.binyan === want || x.root === want) : all;
    if (found.length !== 1) {
      left.push(`${c[0]}: ${all.map((x) => `${x.binyan} ${x.root}`).join(' / ') || 'not in Hspell'}`);
      return line;
    }
    const { root: r, binyan, options } = found[0];
    const flags = {};
    if (binyan === 'paal' && /קל_אפעל(?!ו)/.test(options)) flags.futureVowel = 'a';
    if (binyan === 'paal' && /קל_אפעול/.test(options)) flags.futureVowel = 'o';
    const note = `by hand: no Wiktionary table; binyan and root from Hspell (${options})`;
    filled.push(`${c[0]} ${binyan} ${rootOf(r)}`);
    return [c[0], c[1], binyan, rootOf(r), Object.keys(flags).length ? JSON.stringify(flags) : '', note].join('\t');
  });
writeFileSync(LIST, lines.join('\n'));
console.log(`filled ${filled.length}; mark a sin (שׂ) by hand where the root has one:`);
for (const line of filled.filter((f) => f.includes('ש'))) console.log(`  ${line}`);
if (left.length) console.log(`left ${left.length} (--pick):\n  ${left.join('\n  ')}`);
