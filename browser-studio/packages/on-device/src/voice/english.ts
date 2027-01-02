const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const scales = ['', 'thousand', 'million', 'billion', 'trillion'];
const digits = (s: string) => [...s].map((n) => small[Number(n)]).join(' ');
function cardinal(n: number): string {
  if (n < 20) return small[n]!;
  const group = Math.floor((String(n).length - 1) / 3);
  const scale = n < 100 ? 10 : n < 1000 ? 100 : 1000 ** group;
  const top = Math.floor(n / scale);
  const first = n < 100 ? tens[top]! : cardinal(top) + ' ' + (n < 1000 ? 'hundred' : scales[group]);
  return n % scale ? first + ' ' + cardinal(n % scale) : first;
}
const ordinals: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
function numberWords(raw: string) {
  const [whole, fraction] = raw.replace(/[^\d.]/g, '').split('.') as [string, string?];
  let words = /^0\d/.test(whole) || whole.length > 15 ? digits(whole) : cardinal(Number(whole));
  if (raw.includes('$') && (!fraction || fraction.length <= 2)) {
    const cents = Number(fraction?.padEnd(2, '0') ?? 0);
    words += Number(whole) === 1 ? ' dollar' : ' dollars';
    if (cents) words += ' and ' + cardinal(cents) + (cents === 1 ? ' cent' : ' cents');
  } else if (fraction) words += ' point ' + digits(fraction) + (raw.includes('$') ? ' dollars' : '');
  if (/(st|nd|rd|th)$/i.test(raw)) words = words.replace(/[a-z]+$/, (s) => ordinals[s] ?? s.replace(/y$/, 'ie') + 'th');
  if (raw.endsWith('%')) words += ' percent';
  return ' ' + (raw.startsWith('-') ? 'minus ' : '') + words + ' ';
}

/** "1990s" is said as "nineteen nineties". */
function decade(century: number, ten: number) {
  if (!ten) return century === 20 ? 'two thousands' : cardinal(century) + ' hundreds';
  return cardinal(century) + ' ' + (ten === 1 ? 'tens' : tens[ten]!.replace(/y$/, 'ies'));
}

const abbreviations = new Map<string, string>(Object.entries({ mr: 'mister', mrs: 'missus', ms: 'miz', dr: 'doctor', prof: 'professor', st: 'saint', jr: 'junior', sr: 'senior', vs: 'versus', etc: 'et cetera', 'e.g': 'for example', 'i.e': 'that is' }));
const letters = 'ˈA bˈi sˈi dˈi ˈi ˈɛf ʤˈi ˈAʧ ˈI ʤˈA kˈA ˈɛl ˈɛm ˈɛn ˈO pˈi kjˈu ˈɑɹ ˈɛs tˈi jˈu vˈi dˈʌbəljˌu ˈɛks wˈI zˈi'.split(' ');
const spell = (word: string) => [...word.toLowerCase()].map((c) => letters[c.charCodeAt(0) - 97]).join(' ');

export function normalize(text: string) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'")
    .replace(/\b(?:[a-z]\.){2,}|\b[a-z]+\./gi, (raw, at: number, source: string) => {
      const key = raw.slice(0, -1).toLowerCase();
      const expanded = abbreviations.get(key);
      if (expanded) return expanded + ' ';
      if (!key.includes('.')) return raw;
      const stop = /^\s+[A-Z][a-z]|^\s*$/.test(source.slice(at + raw.length));
      return ' ' + key.replaceAll('.', '').toUpperCase() + (stop ? '.' : ' ');
    })
    .replace(/\b(\d{1,2}):([0-5]\d)(?:\s*([ap])m)?\b/gi, (_, h: string, m: string, half?: string) => {
      const minutes = m === '00' ? (half ? '' : " o'clock") : (m.startsWith('0') ? ' oh ' : ' ') + Number(m);
      return h + minutes + (half ? ' ' + half.toUpperCase() + 'M' : '');
    })
    .replace(/\b(\d{1,2})([ap])m\b/gi, (_, h: string, half: string) => h + ' ' + half.toUpperCase() + 'M')
    .replace(/\b(1[1-9]|20)(\d)0'?s\b/g, (_, century: string, ten: string) => decade(Number(century), Number(ten)))
    // "$3 million" and "$3M" are three million dollars, not three dollars million.
    .replace(/\$(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s+(hundred|thousand|million|billion|trillion)|(k|m|bn|b))\b/gi, (_, amount: string, word?: string, short?: string) =>
      `${amount} ${word ?? { k: 'thousand', m: 'million', b: 'billion' }[short![0]!.toLowerCase() as 'k' | 'm' | 'b']} dollars`)
    // The hyphen in "COVID-19" or "F-16" joins a name. It is not a minus sign.
    .replace(/(?<=[a-z])-(?=\$?\d)/gi, ' ')
    .replace(/(?<!\d)-?\$?\d+(?:,\d{3})*(?:\.\d+)?(?:st\b|nd\b|rd\b|th\b|%)?/gi, numberWords)
    .replace(/\.{3,}/g, '…').replaceAll('&', ' and ').replaceAll('+', ' plus ').replace(/[–—]/g, ',').replace(/\n+/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ ([.!?,;:])/g, '$1').trim();
}

// CMUdict ARPAbet to Kokoro v1 US English. Diphthongs and affricates each take one token.
const phones: Record<string, string> = {
  AA: 'ɑ', AE: 'æ', AH: 'ʌ', AO: 'ɔ', AW: 'W', AY: 'I', EH: 'ɛ', ER: 'ɜɹ', EY: 'A', IH: 'ɪ', IY: 'i', OW: 'O', OY: 'Y', UH: 'ʊ', UW: 'u',
  B: 'b', CH: 'ʧ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'ʤ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'ɹ', S: 's', SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ',
};
function phone(code: string) {
  if (code === 'AH0') return 'ə';
  if (code === 'ER0') return 'əɹ';
  const sound = phones[code.replace(/\d$/, '')];
  if (!sound) throw new Error('Could not read the pronunciation list.');
  return (code.endsWith('1') ? 'ˈ' : code.endsWith('2') ? 'ˌ' : '') + sound;
}
export function readDictionary(text: string) {
  const words = new Map<string, string>();
  for (const line of text.split('\n')) {
    const [word, ...codes] = line.split(' #')[0]!.trim().split(/\s+/);
    if (word && /^[a-z']+$/i.test(word) && codes.length) words.set(word.toLowerCase(), codes.map(phone).join(''));
  }
  return words;
}

const common = new Map<string, string>(Object.entries({ read: 'ɹˈid', wind: 'wˈɪnd', miz: 'mˈɪz', a: 'ə', an: 'ən', and: 'ənd', of: 'əv', to: 'tə', the: 'ðə', for: 'fəɹ', in: 'ɪn', is: 'ɪz', it: 'ɪt', was: 'wəz', are: 'ɑɹ', you: 'ju', my: 'mI', i: 'I', we: 'wi', he: 'hi', she: 'ʃi', your: 'jɔɹ', with: 'wɪð', from: 'fɹəm' }));
const sounds: Record<string, string> = {
  tion: 'ʃən', sion: 'ʒən', tch: 'ʧ', dge: 'ʤ', igh: 'I', ch: 'ʧ', sh: 'ʃ', th: 'θ', ph: 'f', wh: 'w', ck: 'k', qu: 'kw', ng: 'ŋ',
  oo: 'u', ea: 'i', ee: 'i', oa: 'O', ai: 'A', ay: 'A', oy: 'Y', oi: 'Y', ou: 'W', ow: 'W', er: 'əɹ', ar: 'ɑɹ', or: 'ɔɹ',
  a: 'æ', e: 'ɛ', i: 'ɪ', o: 'ɑ', u: 'ʌ', y: 'j', c: 'k', q: 'k', g: 'ɡ', j: 'ʤ', r: 'ɹ', x: 'ks',
};
const long: Record<string, string> = { a: 'A', e: 'i', i: 'I', o: 'O', u: 'ju' };
/** Approximate names and coined words. Spell out consonant clusters. */
function guess(word: string) {
  if (!/[aeiouy]/.test(word)) return spell(word);
  let out = '';
  for (let i = 0; i < word.length;) {
    const rest = word.slice(i);
    if (rest === 'le' && i && !/[aeiou]/.test(word[i - 1]!)) { out += 'əl'; break; }
    if (rest === 'e' && i > 2 && /[aeiou][^aeiou]e$/.test(word)) break;
    const part = rest.match(/^(tion|sion|tch|dge|igh|ch|sh|th|ph|wh|ck|qu|ng|oo|ea|ee|oa|ai|ay|oy|oi|ou|ow|er|ar|or|.)/)![0];
    if (/^[aeiou][^aeiou]e$/.test(rest)) out += long[part]!;
    else if (rest === 'y' && i) out += 'i';
    else if (/^c[eiy]/.test(rest)) out += 's';
    else out += sounds[part] ?? part;
    i += part.length;
    if (part.length === 1 && word[i] === part && !/[aeiou]/.test(part)) i++;
  }
  return /[æɛɪɑʌiAuIOYWɔʊə]/.test(out) ? out.replace(/[æɛɪɑʌiAuIOYWɔʊ]/, 'ˈ$&') : spell(word);
}
function pronounce(raw: string, words: Map<string, string>): string {
  const word = raw.toLowerCase();
  if (/^[A-Z]{2,5}$/.test(raw) && (/^(AI|US|UK|TV|AM|PM|CEO|GPU|CPU|API|IT|PC|ID|OK|USA|USB|BBC|FBI)$/.test(raw) || !words.has(word))) return spell(word);
  const known = common.get(word) ?? words.get(word);
  if (known) return known;
  if (word.length === 1) return spell(word);
  if (word.endsWith("'s")) {
    const root = pronounce(word.slice(0, -2), words);
    return root + (/[szʃʒʧʤ]$/.test(root) ? 'ɪz' : /[ptkfθ]$/.test(root) ? 's' : 'z');
  }
  return guess(word.replaceAll("'", ''));
}

/** Bound inference memory even for long sentences. Reserve a place for the final stop. */
export function sentences(text: string, words: Map<string, string>): string[] {
  const parts: string[] = []; let line = '';
  function finish(stop = '') { if (line) parts.push(line + stop); line = ''; }
  for (const raw of normalize(text).match(/[a-z]+(?:'[a-z]+)*|[.!?…]+|[,;:\n]/gi) ?? []) {
    if (/^[.!?…\n]/.test(raw)) { finish(raw === '\n' ? '.' : raw[0]); continue; }
    if (/^[,;:]$/.test(raw)) { if (line && !/[,;:]$/.test(line)) line += raw; continue; }
    let sound = pronounce(raw, words);
    if (line.length + sound.length + 1 > 200) finish();
    while (sound.length > 200) { parts.push(sound.slice(0, 200)); sound = sound.slice(200); }
    line += (line ? ' ' : '') + sound;
  }
  finish();
  if (!parts.length) throw new Error('Enter English words or numbers.');
  return parts;
}
