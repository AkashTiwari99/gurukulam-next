import { describe, expect, it } from 'vitest';
import {
  extractSutraIdFromBracket,
  parseDhatuCodes,
  parseSanskritMarkup,
} from '../sanskritMarkup';

describe('sanskritMarkup', () => {
  it('parses <<sutra>> quotes and ASCII or Devanagari [[sutra]] refs', () => {
    const input = '<<हलन्त्यम्>> [[1.3.1]] तथा <<सर्वस्य द्वे>> [[८.१.१]]';
    const segments = parseSanskritMarkup(input);
    expect(segments).toEqual([
      { kind: 'sutraQuote', text: 'हलन्त्यम्' },
      { kind: 'text', text: ' ' },
      { kind: 'sutraRef', label: '1.3.1', sutraId: '1.3.1' },
      { kind: 'text', text: ' तथा ' },
      { kind: 'sutraQuote', text: 'सर्वस्य द्वे' },
      { kind: 'text', text: ' ' },
      { kind: 'sutraRef', label: '8.1.1', sutraId: '8.1.1' },
    ]);
  });

  it('parses inline commentary tags (<hl>, <w>, <qt>, <v>, <x>, <b>) without leaking raw tags', () => {
    const input =
      '<w>इको झलिति</w> <hl>कृष्णौत्कण्ठ्यं</hl> <qt>होतृ ऌकार</qt> <v>सिद्धे शब्दार्थसंबन्धे</v> <b>प्रथमैकवचने</b>';
    const segments = parseSanskritMarkup(input);
    expect(segments).toEqual([
      { kind: 'highlight', text: 'इको झलिति' },
      { kind: 'text', text: ' ' },
      { kind: 'highlight', text: 'कृष्णौत्कण्ठ्यं' },
      { kind: 'text', text: ' ' },
      { kind: 'quote', text: 'होतृ ऌकार' },
      { kind: 'text', text: ' ' },
      { kind: 'varttika', text: 'सिद्धे शब्दार्थसंबन्धे' },
      { kind: 'text', text: ' ' },
      { kind: 'highlight', text: 'प्रथमैकवचने' },
    ]);

    expect(parseSanskritMarkup('<!संज्ञोपसर्जनीभूतास्तु न सर्वादयः !> `न बहुव्रीहौ`')).toEqual([
      { kind: 'varttika', text: 'संज्ञोपसर्जनीभूतास्तु न सर्वादयः' },
      { kind: 'text', text: ' ' },
      { kind: 'quote', text: 'न बहुव्रीहौ' },
    ]);
  });

  it('allows safe https links and strips unsafe javascript links', () => {
    const safe = parseSanskritMarkup(
      "<a target='_blank' href='https://ashtadhyayi.com/fit/#id=1.1'>फिट्-१.१</a>",
    );
    expect(safe).toEqual([
      { kind: 'link', label: 'फिट्-१.१', href: 'https://ashtadhyayi.com/fit/#id=1.1' },
    ]);

    const unsafe = parseSanskritMarkup("<a href='javascript:alert(1)'>bad</a>");
    expect(unsafe).toEqual([{ kind: 'text', text: 'bad' }]);
  });

  it('strips stray unclosed tags', () => {
    expect(parseSanskritMarkup('अथ <w>शब्दः')).toEqual([
      { kind: 'text', text: 'अथ ' },
      { kind: 'text', text: 'शब्दः' },
    ]);
  });

  it('parses <{SK...}> and <{PB...}> citation tokens cleanly without leaking raw brackets', () => {
    expect(parseSanskritMarkup('सहेः साडः सः <{SK335}> इति <{PB११}>')).toEqual([
      { kind: 'text', text: 'सहेः साडः सः ' },
      { kind: 'citation', text: 'SK 335' },
      { kind: 'text', text: ' इति ' },
      { kind: 'citation', text: 'PB ११' },
    ]);
  });

  it('rejects non-sutra bracket strings', () => {
    expect(extractSutraIdFromBracket('9.9.9')).toBeNull();
    expect(extractSutraIdFromBracket('७.२.१')).toBe('7.2.1');
  });

  it('extracts valid dhatu codes and ignores Not Found or non-code labels', () => {
    expect(parseDhatuCodes('01.0001')).toEqual(['01.0001']);
    expect(parseDhatuCodes('01.0594, 01.0608 (More than one)')).toEqual(['01.0594', '01.0608']);
    expect(parseDhatuCodes('Not Found')).toEqual([]);
    expect(parseDhatuCodes('नमते')).toEqual([]);
    expect(parseDhatuCodes(undefined)).toEqual([]);
  });
});
