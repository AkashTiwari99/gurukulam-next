/**
 * Deterministic Two-Word Sandhi Joiner (via ShastraGrammarEngine) and
 * Padanta-verified Reverse Sandhi Splitter (`संधि-विच्छेदक`).
 */

import { ShastraGrammarEngine } from '../grammar/ShastraGrammarEngine';
import { isKnownPadantaOrStem } from './paniniKnowledgeLink';

export interface SandhiJoinOutcome {
  readonly word1: string;
  readonly word2: string;
  readonly joined: string;
  readonly ruleId: string;
  readonly sutraRef: string;
  readonly sutraText: string;
  readonly explanation: string;
}

export interface SandhiSplitCandidate {
  readonly left: string;
  readonly right: string;
  readonly ruleName: string;
  readonly sutraRef: string;
  readonly attestedBoth: boolean;
  readonly attestedCount: 0 | 1 | 2;
}

const joinEngine = new ShastraGrammarEngine();

export function joinSandhiWords(rawWord1: string, rawWord2: string): SandhiJoinOutcome {
  const word1 = rawWord1.normalize('NFC').trim();
  const word2 = rawWord2.normalize('NFC').trim();
  if (!word1 || !word2) {
    return {
      word1,
      word2,
      joined: `${word1} ${word2}`.trim(),
      ruleId: 'NONE',
      sutraRef: '',
      sutraText: '',
      explanation: 'दोनों पद प्रविष्ट करें।',
    };
  }

  const audit = joinEngine.auditVerse('sandhi-join', `${word1} ${word2}`);
  const match = audit.defects.find((d) => d.suggestedText !== undefined);
  if (match && match.suggestedText !== undefined) {
    return {
      word1,
      word2,
      joined: match.suggestedText,
      ruleId: match.ruleId,
      sutraRef: match.sutraRef,
      sutraText: match.sutraText,
      explanation: match.explanationDevanagari,
    };
  }

  return {
    word1,
    word2,
    joined: `${word1} ${word2}`,
    ruleId: 'NO_SANDHI_REQUIRED',
    sutraRef: '6.1.125 / 8.3.19',
    sutraText: 'सन्धि-निषेध / विवृति',
    explanation: 'इन दोनों पदों के बीच अनिवार्य सन्धि-दोष नहीं पाया गया (अथवा प्रगृह्य/विवृति स्वीकार्य है)।',
  };
}

interface ReverseSandhiPattern {
  readonly trigger: string;
  readonly replacements: ReadonlyArray<readonly [string, string]>;
  readonly ruleName: string;
  readonly sutraRef: string;
}

const REVERSE_SANDHI_PATTERNS: ReadonlyArray<ReverseSandhiPattern> = [
  {
    trigger: 'ा',
    replacements: [
      ['', 'अ'],
      ['', 'आ'],
      ['ा', 'अ'],
      ['ा', 'आ'],
    ],
    ruleName: 'अकः सवर्णे दीर्घः',
    sutraRef: '6.1.101',
  },
  {
    trigger: 'ी',
    replacements: [
      ['ि', 'इ'],
      ['ि', 'ई'],
      ['ी', 'इ'],
      ['ी', 'ई'],
    ],
    ruleName: 'अकः सवर्णे दीर्घः',
    sutraRef: '6.1.101',
  },
  {
    trigger: 'ू',
    replacements: [
      ['ु', 'उ'],
      ['ु', 'ऊ'],
      ['ू', 'उ'],
      ['ू', 'ऊ'],
    ],
    ruleName: 'अकः सवर्णे दीर्घः',
    sutraRef: '6.1.101',
  },
  {
    trigger: 'े',
    replacements: [
      ['', 'इ'],
      ['', 'ई'],
      ['ा', 'इ'],
      ['ा', 'ई'],
    ],
    ruleName: 'आद्गुणः',
    sutraRef: '6.1.87',
  },
  {
    trigger: 'ोऽ',
    replacements: [
      ['ः', 'अ'],
      ['े', 'अ'],
      ['ो', 'अ'],
    ],
    ruleName: 'हशि च + एङः पदान्तादति',
    sutraRef: '6.1.114 / 6.1.109',
  },
  {
    trigger: 'ो',
    replacements: [
      ['', 'उ'],
      ['', 'ऊ'],
      ['ा', 'उ'],
      ['ा', 'ऊ'],
      ['ः', ''],
    ],
    ruleName: 'आद्गुणः / विसर्ग-उत्व',
    sutraRef: '6.1.87 / 6.1.114',
  },
  {
    trigger: 'ै',
    replacements: [
      ['', 'ए'],
      ['', 'ऐ'],
      ['ा', 'ए'],
      ['ा', 'ऐ'],
    ],
    ruleName: 'वृद्धिरेचि',
    sutraRef: '6.1.88',
  },
  {
    trigger: 'ौ',
    replacements: [
      ['', 'ओ'],
      ['', 'औ'],
      ['ा', 'ओ'],
      ['ा', 'औ'],
    ],
    ruleName: 'वृद्धिरेचि',
    sutraRef: '6.1.88',
  },
  {
    trigger: '्या',
    replacements: [
      ['ि', 'आ'],
      ['ी', 'आ'],
    ],
    ruleName: 'इको यणचि',
    sutraRef: '6.1.77',
  },
  {
    trigger: '्यु',
    replacements: [
      ['ि', 'उ'],
      ['ी', 'उ'],
    ],
    ruleName: 'इको यणचि',
    sutraRef: '6.1.77',
  },
  {
    trigger: '्यू',
    replacements: [
      ['ि', 'ऊ'],
      ['ी', 'ऊ'],
    ],
    ruleName: 'इको यणचि',
    sutraRef: '6.1.77',
  },
  {
    trigger: '्ये',
    replacements: [
      ['ि', 'ए'],
      ['ी', 'ए'],
    ],
    ruleName: 'इको यणचि',
    sutraRef: '6.1.77',
  },
  {
    trigger: '्यो',
    replacements: [
      ['ि', 'ओ'],
      ['ी', 'ओ'],
    ],
    ruleName: 'इको यणचि',
    sutraRef: '6.1.77',
  },
  {
    trigger: '्य',
    replacements: [
      ['ि', 'अ'],
      ['ी', 'अ'],
    ],
    ruleName: 'इको यणचि',
    sutraRef: '6.1.77',
  },
  {
    trigger: '्वा',
    replacements: [
      ['ु', 'आ'],
      ['ू', 'आ'],
    ],
    ruleName: 'इको यणचि',
    sutraRef: '6.1.77',
  },
  {
    trigger: '्व',
    replacements: [
      ['ु', 'अ'],
      ['ू', 'अ'],
    ],
    ruleName: 'इको यणचि',
    sutraRef: '6.1.77',
  },
  {
    trigger: 'अय',
    replacements: [['े', 'अ']],
    ruleName: 'एचोऽयवायावः',
    sutraRef: '6.1.78',
  },
  {
    trigger: 'आय',
    replacements: [['ै', 'अ']],
    ruleName: 'एचोऽयवायावः',
    sutraRef: '6.1.78',
  },
  {
    trigger: 'अव',
    replacements: [['ो', 'अ']],
    ruleName: 'एचोऽयवायावः',
    sutraRef: '6.1.78',
  },
  {
    trigger: 'आव',
    replacements: [['ौ', 'अ']],
    ruleName: 'एचोऽयवायावः',
    sutraRef: '6.1.78',
  },
  {
    trigger: 'ल्ल',
    replacements: [['त्', 'ल']],
    ruleName: 'तोर्लि',
    sutraRef: '8.4.60',
  },
  {
    trigger: 'च्च',
    replacements: [['त्', 'च']],
    ruleName: 'स्तोः श्चुना श्चुः',
    sutraRef: '8.4.40',
  },
  {
    trigger: 'च्छ',
    replacements: [['त्', 'श']],
    ruleName: 'शश्छोऽटि',
    sutraRef: '8.4.63',
  },
  {
    trigger: 'गी',
    replacements: [['क्', 'ई']],
    ruleName: 'झलां जशोऽन्ते',
    sutraRef: '8.2.39',
  },
  {
    trigger: 'न्न',
    replacements: [['न्', 'अ']],
    ruleName: 'ङमो ह्रस्वात्',
    sutraRef: '8.3.32',
  },
];

const COMMON_SANDHI_PADS: ReadonlySet<string> = new Set(
  [
    'तथा', 'यथा', 'सदा', 'सर्वदा', 'कदा', 'एकदा', 'एव', 'इति', 'अत्र', 'तत्र', 'यत्र', 'कुत्र',
    'अपि', 'अद्य', 'च', 'वा', 'न', 'अयम्', 'इदम्', 'एतत्', 'तत्', 'सत्', 'महत्', 'जगत्', 'वाक्',
    'प्रति', 'अभि', 'परि', 'अति', 'अधि', 'एकम्', 'उदयः', 'उत्तरम्', 'आलयः', 'ईशः',
  ].map((w) => w.normalize('NFC')),
);

const INVALID_RIGHT_START_RE = /^[\u093E-\u094D\u093D\u0902\u0903]/;

function isDefaultAttestedPad(word: string): boolean {
  return COMMON_SANDHI_PADS.has(word) || isKnownPadantaOrStem(word);
}

/**
 * Splits a single compound/sandhi Devanagari word into candidate `left + right`
 * pairs, ranking candidates verified by `wordKnownFn` (defaults to core padanta/stem + avyaya check) first.
 */
export function splitSandhiWord(
  rawSurface: string,
  wordKnownFn: (word: string) => boolean = isDefaultAttestedPad,
): ReadonlyArray<SandhiSplitCandidate> {
  const surface = rawSurface.normalize('NFC').replace(/[।॥,.;:!?'"()[\]\s]+/g, '').trim();
  if (surface.length < 3) return [];

  const seen = new Set<string>();
  const results: SandhiSplitCandidate[] = [];

  for (let i = 1; i < surface.length - 1; i += 1) {
    for (const pat of REVERSE_SANDHI_PATTERNS) {
      if (!surface.startsWith(pat.trigger, i)) continue;
      // Avoid splitting mid-compound when a longer specific trigger (e.g. 'ोऽ', '्ये') matches at i
      if (pat.trigger === 'ो' && surface.startsWith('ोऽ', i)) continue;
      if (pat.trigger === '्य' && /^्य[\u093E-\u094C]/.test(surface.slice(i))) continue;

      const prefix = surface.slice(0, i);
      const suffix = surface.slice(i + pat.trigger.length);
      if (prefix.length === 0 || suffix.length === 0) continue;

      for (const [leftEnd, rightStart] of pat.replacements) {
        const left = `${prefix}${leftEnd}`;
        const right = `${rightStart}${suffix}`;
        if (left.length < 2 || right.length < 2 || INVALID_RIGHT_START_RE.test(right)) continue;
        const key = `${left}|${right}|${pat.sutraRef}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const leftOk = wordKnownFn(left);
        const rightOk = wordKnownFn(right);
        const attestedCount: 0 | 1 | 2 = leftOk && rightOk ? 2 : leftOk || rightOk ? 1 : 0;

        results.push({
          left,
          right,
          ruleName: pat.ruleName,
          sutraRef: pat.sutraRef,
          attestedBoth: attestedCount === 2,
          attestedCount,
        });
      }
    }
  }

  results.sort((a, b) => b.attestedCount - a.attestedCount || b.left.length - a.left.length);
  return results.slice(0, 12);
}
