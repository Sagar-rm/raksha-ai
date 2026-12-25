import assert from 'node:assert/strict';

const scripts = {
  en: 'Latin', as: 'Bengali', bn: 'Bengali', brx: 'Devanagari', doi: 'Devanagari',
  gu: 'Gujarati', hi: 'Devanagari', kn: 'Kannada', kas: 'Arabic', gom: 'Devanagari',
  mai: 'Devanagari', ml: 'Malayalam', mni: 'Meetei_Mayek', mr: 'Devanagari',
  ne: 'Devanagari', or: 'Oriya', pa: 'Gurmukhi', sa: 'Devanagari', sat: 'Ol_Chiki',
  sd: 'Arabic', ta: 'Tamil', te: 'Telugu', ur: 'Arabic',
};

// Validate the source data before the runtime lookup can substitute English.
export function checkCatalog(code, messages, english) {
  assert.equal(Object.keys(english).length, 87, 'Review changes to the English key set');
  assert.deepEqual(Object.keys(messages).sort(), Object.keys(english).sort(), code);
  const native = new RegExp(`\\p{Script=${scripts[code]}}`, 'u');
  const repeats = new Map();
  for (const [key, value] of Object.entries(messages)) {
    const id = `${code}.${key}`;
    assert.equal(typeof value, 'string', id);
    assert.ok(value.trim() && value === value.trim(), id);
    if (code !== 'en') {
      assert.notEqual(value.toLowerCase(), english[key].toLowerCase(), id);
      const text = value.replace(/SOS|VANI|AI/g, '');
      assert.match(text, native, id);
      for (const ch of text) {
        if (/[\p{L}\p{M}]/u.test(ch) && !/\p{Script=Inherited}/u.test(ch)) {
          assert.match(ch, native, `${id}: unexpected character ${ch}`);
        }
      }
    }
    if (key === 'call112') assert.match(value, /112/, id);
    if (key === 'sendSOS' || key === 'mySosRequests') assert.match(value, /SOS/, id);
    repeats.set(value, (repeats.get(value) || 0) + 1);
    assert.ok(repeats.get(value) <= 3, `${id}: possible repeated placeholder`);
  }
  assert.equal(messages.weatherCard, messages.weather, code);
}
