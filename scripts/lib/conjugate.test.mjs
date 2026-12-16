import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { conjugate } from './conjugate.mjs';

// Expected forms: Wiktionary nikud, Hspell spelling, the plan's decisions
// (scripts/conjugator-golden.mjs). A slot lists its accepted alternatives.
const golden = JSON.parse(readFileSync(resolve(import.meta.dirname, 'conjugate.golden.json'), 'utf8'));
const alternatives = (s) => s.split(' / ');
// Where the conjugator gives an accepted form, expect that one, so a failure
// shows only the slots that are wrong.
const pick = (form, accepted) => (accepted.includes(form) ? form : accepted.join(' / '));

describe('conjugator against the golden forms', () => {
  for (const verb of golden) {
    it.skipIf(verb.todo)(`${verb.lemma} (${verb.binyan})`, () => {
      const actual = conjugate(verb);
      const got = {};
      const want = {};
      for (const [key, [nikud, plain]] of Object.entries(verb.forms)) {
        const a = actual[key];
        got[key] = a ? [a.defective, a.plain] : null;
        want[key] = [pick(a?.defective, alternatives(nikud)), pick(a?.plain, alternatives(plain))];
      }
      for (const key of Object.keys(actual)) if (!verb.forms[key]) got[key] = [actual[key].defective, actual[key].plain];
      expect(got).toEqual(want);
    });
  }
});

/** Forms of these slots as "nikud plain". */
const forms = (verb, keys) => {
  const c = conjugate(verb);
  return keys.map((k) => `${c[k].defective} ${c[k].plain}`);
};

describe('conjugator on roots that only look weak', () => {
  const keys = ['past.3ms', 'past.1s', 'present.ms', 'future.3ms', 'infinitive.inf'];

  it('takes a consonantal ו with the strong flag: הִרְוִיחַ', () => {
    expect(forms({ binyan: 'hifil', root: 'רוח', flags: { strong: true } }, keys)).toEqual([
      'הִרְוִיחַ הרוויח',
      'הִרְוַחְתִּי הרווחתי',
      'מַרְוִיחַ מרוויח',
      'יַרְוִיחַ ירוויח',
      'לְהַרְוִיחַ להרוויח',
    ]);
  });

  it('takes C2 = C3 as strong with the strong flag: הִפְלִיל', () => {
    expect(forms({ binyan: 'hifil', root: 'פלל', flags: { strong: true } }, keys)).toEqual([
      'הִפְלִיל הפליל',
      'הִפְלַלְתִּי הפללתי',
      'מַפְלִיל מפליל',
      'יַפְלִיל יפליל',
      'לְהַפְלִיל להפליל',
    ]);
  });

  it('takes ו before a final ה as ל"ה, not hollow: הִלְוָה', () => {
    expect(forms({ binyan: 'hifil', root: 'לוה' }, keys)).toEqual([
      'הִלְוָה הלווה',
      'הִלְוֵיתִי הלוויתי',
      'מַלְוֶה מלווה',
      'יַלְוֶה ילווה',
      'לְהַלְווֹת להלוות',
    ]);
  });
});

// Rules of the second thousand for verbs without a Wiktionary table (or whose
// table's parameters do not tell the case): the spelling is Hspell's, the
// nikud by the rule.
describe('conjugator on the second thousand', () => {
  const keys = ['past.3ms', 'past.1s', 'present.ms', 'future.3ms', 'infinitive.inf'];

  it('keeps the נ of a פ"נ with noAssim in nifal, hifil and hufal: נִנְעַל, הִנְצִיחַ, הֻנְפַּק', () => {
    expect(forms({ binyan: 'nifal', root: 'נעל', flags: { noAssim: true } }, keys)).toEqual([
      'נִנְעַל ננעל',
      'נִנְעַלְתִּי ננעלתי',
      'נִנְעָל ננעל',
      'יִנָּעֵל יינעל',
      'לְהִנָּעֵל להינעל',
    ]);
    expect(forms({ binyan: 'hifil', root: 'נצח', flags: { noAssim: true } }, keys)).toEqual([
      'הִנְצִיחַ הנציח',
      'הִנְצַחְתִּי הנצחתי',
      'מַנְצִיחַ מנציח',
      'יַנְצִיחַ ינציח',
      'לְהַנְצִיחַ להנציח',
    ]);
    expect(forms({ binyan: 'hufal', root: 'נפק', flags: { noAssim: true } }, keys.slice(0, 4))).toEqual([
      'הֻנְפַּק הונפק',
      'הֻנְפַּקְתִּי הונפקתי',
      'מֻנְפָּק מונפק',
      'יֻנְפַּק יונפק',
    ]);
  });

  it('builds the nifal נִדּוֹן type with nifalDagesh, the 1st person with hiriq as Hspell', () => {
    expect(forms({ binyan: 'nifal', root: 'דון', flags: { nifalDagesh: true } }, [...keys, 'future.1s'])).toEqual([
      'נִדּוֹן נידון',
      'נִדּוֹנְתִּי נידונתי',
      'נִדּוֹן נידון',
      'יִדּוֹן יידון',
      'לְהִדּוֹן להידון',
      'אִדּוֹן אידון',
    ]);
    // A guttural takes no dagesh: tsere, written with י.
    expect(forms({ binyan: 'nifal', root: 'עור', flags: { nifalDagesh: true } }, keys)).toEqual([
      'נֵעוֹר ניעור',
      'נֵעוֹרְתִּי ניעורתי',
      'נֵעוֹר ניעור',
      'יֵעוֹר ייעור',
      'לְהֵעוֹר להיעור',
    ]);
  });

  it('conjugates a geminate hufal as a hollow one: הוּקַל', () => {
    expect(forms({ binyan: 'hufal', root: 'קלל' }, keys.slice(0, 4))).toEqual([
      'הוּקַל הוקל',
      'הוּקַלְתִּי הוקלתי',
      'מוּקָל מוקל',
      'יוּקַל יוקל',
    ]);
  });

  it("assimilates hitpael's ת to a C1 ד, ט, ת with hitAssim: הִדַּרְדֵּר, הִטַּהֵר", () => {
    const hit = [...keys, 'past.1s', 'present.fs'];
    expect(forms({ binyan: 'hitpael', root: 'דרדר', flags: { hitAssim: true } }, hit.slice(0, 5))).toEqual([
      'הִדַּרְדֵּר הידרדר',
      'הִדַּרְדַּרְתִּי הידרדרתי',
      'מִדַּרְדֵּר מידרדר',
      'יִדַּרְדֵּר יידרדר',
      'לְהִדַּרְדֵּר להידרדר',
    ]);
    expect(forms({ binyan: 'hitpael', root: 'טהר', flags: { hitAssim: true } }, ['past.3ms', 'present.ms', 'future.3ms'])).toEqual([
      'הִטַּהֵר היטהר',
      'מִטַּהֵר מיטהר',
      'יִטַּהֵר ייטהר',
    ]);
    // Without the flag the ת stays, as Hspell has התדרדר, התדפק.
    expect(forms({ binyan: 'hitpael', root: 'דפק' }, ['past.3ms'])).toEqual(['הִתְדַּפֵּק התדפק']);
  });

  it('conjugates a nifal פ"י ל"ה with נוֹ in the past and present: נוֹרָה, יִוָּרֶה', () => {
    expect(forms({ binyan: 'nifal', root: 'ירה' }, [...keys, 'past.3fs', 'present.fs'])).toEqual([
      'נוֹרָה נורה',
      'נוֹרֵיתִי נוריתי',
      'נוֹרֶה נורה',
      'יִוָּרֶה ייוורה',
      'לְהִוָּרוֹת להיוורות',
      'נוֹרְתָה נורתה',
      'נוֹרֵית נורית',
    ]);
  });

  it('conjugates a pual ל"ה: נֻקָּה, מְנֻקֶּה / מְנֻקָּה', () => {
    expect(forms({ binyan: 'pual', root: 'נקה' }, [...keys.slice(0, 4), 'present.fs', 'future.2fs'])).toEqual([
      'נֻקָּה נוקה',
      'נֻקֵּיתִי נוקיתי',
      'מְנֻקֶּה מנוקה',
      'יְנֻקֶּה ינוקה',
      'מְנֻקָּה מנוקה',
      'תְּנֻקִּי תנוקי',
    ]);
  });

  it('writes a consonantal ו or י next to the ו of a vowel once: דווח, מיורט, לצווח', () => {
    expect(forms({ binyan: 'pual', root: 'דוח' }, ['past.3ms', 'present.ms'])).toEqual(['דֻּוַּח דווח', 'מְדֻוָּח מדווח']);
    // A pual before ר takes holam: יֹרַט.
    expect(forms({ binyan: 'pual', root: 'ירט' }, ['past.3ms', 'present.ms'])).toEqual(['יֹרַט יורט', 'מְיֹרָט מיורט']);
    expect(forms({ binyan: 'paal', root: 'צוח', flags: { strong: true } }, ['infinitive.inf'])).toEqual(['לִצְוֹחַ לצווח']);
  });

  it('keeps the yod of a hifil with yodHifil: הֵיטִיב', () => {
    expect(forms({ binyan: 'hifil', root: 'יטב', flags: { yodHifil: true } }, keys)).toEqual([
      'הֵיטִיב היטיב',
      'הֵיטַבְתִּי היטבתי',
      'מֵיטִיב מיטיב',
      'יֵיטִיב ייטיב',
      'לְהֵיטִיב להיטיב',
    ]);
  });

  it('conjugates a geminate paal: תַּם, תַּמּוֹתִי, תָּם, יִתֹּם, לָתֹם', () => {
    expect(
      forms({ binyan: 'paal', root: 'תמם', flags: { geminate: true } }, [
        ...keys,
        'past.3fs',
        'past.3p',
        'present.fs',
        'present.mp',
        'future.1s',
        'future.3mp',
        'literary.3fp',
      ]),
    ).toEqual([
      'תַּם תם',
      'תַּמּוֹתִי תמותי',
      'תָּם תם',
      'יִתֹּם ייתום',
      'לָתֹם לתום',
      'תַּמָּה תמה',
      'תַּמּוּ תמו',
      'תַּמָּה תמה',
      'תַּמִּים תמים',
      'אֶתֹּם אתום',
      'יִתְּמוּ ייתמו',
      'תִּתֹּמְנָה תיתומנה',
    ]);
  });

  it('conjugates a geminate nifal as Wiktionary: נָמַס, נְמַסּוֹתִי, נָמֵס, נְמַסָּה, יִמַּס, לְהִמֵּס', () => {
    expect(
      forms({ binyan: 'nifal', root: 'מסס', flags: { geminate: true } }, [
        ...keys,
        'past.3fs',
        'past.2mp',
        'present.fs',
        'present.mp',
        'future.1s',
        'future.2fs',
        'literary.3fp',
      ]),
    ).toEqual([
      'נָמַס נמס',
      'נְמַסּוֹתִי נמסותי',
      'נָמֵס נמס',
      'יִמַּס יימס',
      'לְהִמֵּס להימס',
      'נָמַסָּה נמסה',
      'נְמַסּוֹתֶם נמסותם',
      'נְמַסָּה נמסה',
      'נְמַסִּים נמסים',
      'אִמַּס אימס',
      'תִּמַּסִּי תימסי',
      'תִּמַּסְנָה תימסנה',
    ]);
  });

  it('assimilates the yod of a פ"י with assim: יָצַק, יוֹצֵק, יִצֹּק, לִצֹּק (ליצוק, as ליפול)', () => {
    expect(forms({ binyan: 'paal', root: 'יצק', flags: { assim: true, futureVowel: 'o' } }, [...keys, 'future.3mp'])).toEqual([
      'יָצַק יצק',
      'יָצַקְתִּי יצקתי',
      'יוֹצֵק יוצק',
      'יִצֹּק ייצוק',
      'לִצֹּק ליצוק',
      'יִצְּקוּ ייצקו',
    ]);
  });

  it('conjugates a five-letter root with an initial cluster as Wiktionary: פְלִרְטֵט, מְפְלַרְטֵט, יְפְלַרְטֵט', () => {
    expect(forms({ binyan: 'piel', root: 'פֿלרטט' }, [...keys, 'past.3fs', 'present.fs', 'present.mp', 'future.3mp'])).toEqual([
      'פְלִרְטֵט פלרטט',
      'פְלִרְטַטְתִּי פלרטטתי',
      'מְפְלַרְטֵט מפלרטט',
      'יְפְלַרְטֵט יפלרטט',
      'לְפְלַרְטֵט לפלרטט',
      'פְלִרְטְטָה פלרטטה',
      'מְפְלַרְטֶטֶת מפלרטטת',
      'מְפְלַרְטְטִים מפלרטטים',
      'יְפְלַרְטְטוּ יפלרטטו',
    ]);
  });

  it('gives a ה-initial paal ל"ה the future with segol with segolPrefix, the infinitive with patah: יֶהֱגֶה, לַהֲגוֹת', () => {
    expect(forms({ binyan: 'paal', root: 'הגה', flags: { segolPrefix: true } }, ['future.3ms', 'infinitive.inf'])).toEqual([
      'יֶהֱגֶה יהגה',
      'לַהֲגוֹת להגות',
    ]);
  });
});
