/**
 * Declarative Pāṇinian Rule Compiler Core (AGENTS.md §6 M2).
 *
 * Encodes formal Aṣṭādhyāyī rule primitives:
 *   - samjna       → Typed Predicate
 *   - adhikara     → Contextual Scope
 *   - anuvritti    → Explicit source_sutra_id Inheritance Pointer
 *   - paribhasha   → Conflict Resolver (apavada > antaranga > nitya > para)
 *   - tripadi / abhiya visibility zones (8.2.1 purvatrasiddham, 6.4.22 asiddhavadatrabhat)
 *
 * Returns BOTH fired rules AND blocked competing rules with exact teaching reasons.
 */

import { transliterate } from '../transliterate';
import { synthesizeSandhi } from './paniniSandhiSamasaEngine';

export type SutraRuleType =
  | 'samjna'
  | 'paribhasha'
  | 'vidhi'
  | 'niyama'
  | 'atidesha'
  | 'adhikara';

export type SutraVisibilityZone =
  | 'sapadasaptadhyayi' // 1.1.1 – 8.1.74
  | 'tripadi'           // 8.2.1 – 8.4.68 (purvatrasiddham: sequential unidirectional)
  | 'abhiya';           // 6.4.22 – 6.4.175 (asiddhavadatrabhat: mutually invisible)

export type StrengthTier = 'apavada' | 'antaranga' | 'nitya' | 'para';

export type BlockReason =
  | 'APAVADA_OVERRIDDEN'
  | 'ANTARANGA_OVERRIDDEN'
  | 'NITYA_OVERRIDDEN'
  | 'TRIPADI_ASIDDHA'
  | 'ABHIYA_MUTUALLY_INVISIBLE'
  | 'PARA_1_4_2_OVERRIDDEN'
  | 'CONDITION_UNMET';

export interface DeclarativeSutraRule {
  readonly sutraId: string;
  readonly sutraDev: string;
  readonly ruleType: SutraRuleType;
  readonly visibilityZone: SutraVisibilityZone;
  readonly anuvritti: ReadonlyArray<string>;
  readonly adhikaraScope: string;
  readonly strength: StrengthTier;
  readonly apavadaOf?: ReadonlyArray<string>;
  readonly teachingNoteEn: string;
  readonly teachingNoteHi: string;
}

export interface BlockedRuleTrace {
  readonly rule: DeclarativeSutraRule;
  readonly reason: BlockReason;
  readonly explanation: string;
}

export interface CompetitionTrace {
  readonly inputDisplay: string;
  readonly inputSlp1: string;
  readonly outputDisplay: string;
  readonly outputSlp1: string;
  readonly firedRule: DeclarativeSutraRule;
  readonly blockedRules: ReadonlyArray<BlockedRuleTrace>;
  readonly visibilityExplanation: string;
  readonly teachingSummaryEn: string;
  readonly teachingSummaryHi: string;
}

export const CORE_SANDHI_RULES: ReadonlyArray<DeclarativeSutraRule> = [
  {
    sutraId: '6.1.125',
    sutraDev: 'प्लुतप्रगृह्या अचि नित्यम्',
    ruleType: 'vidhi',
    visibilityZone: 'sapadasaptadhyayi',
    anuvritti: ['1.1.11', '6.1.72'],
    adhikaraScope: 'संहितायाम् (6.1.72)',
    strength: 'apavada',
    apavadaOf: ['6.1.77', '6.1.101'],
    teachingNoteEn: 'Pluta and pragrhya dual vowels stay uncoalesced (hiatus preserved).',
    teachingNoteHi: 'प्रगृह्य (द्विवचन ई/ऊ/ए) और प्लुत स्वर अच् परे रहते प्रकृतिभाव (बिना सन्धि) में रहते हैं।',
  },
  {
    sutraId: '6.1.94',
    sutraDev: 'एङि पररूपम्',
    ruleType: 'vidhi',
    visibilityZone: 'sapadasaptadhyayi',
    anuvritti: ['6.1.84', '6.1.91'],
    adhikaraScope: 'संहितायाम् (6.1.72)',
    strength: 'apavada',
    apavadaOf: ['6.1.88'],
    teachingNoteEn: 'Overrides vrddhi (6.1.88) when an a-ending upasarga precedes e/o-initial verb.',
    teachingNoteHi: 'अ-अन्त उपसर्ग के बाद ए/ओ आदि धातु आने पर वृद्धि (6.1.88) का अपवाद होकर पररूप एकादेश होता है।',
  },
  {
    sutraId: '6.1.101',
    sutraDev: 'अकः सवर्णे दीर्घः',
    ruleType: 'vidhi',
    visibilityZone: 'sapadasaptadhyayi',
    anuvritti: ['6.1.84', '6.1.72'],
    adhikaraScope: 'संहितायाम् (6.1.72)',
    strength: 'apavada',
    apavadaOf: ['6.1.77', '6.1.87'],
    teachingNoteEn: 'Homogeneous ak vowels coalesce to a long vowel, overriding yan (6.1.77) and guna (6.1.87).',
    teachingNoteHi: 'सवर्ण अक् स्वरों के संयोग में सवर्णदीर्घ होता है और यह यण् (6.1.77) व गुण (6.1.87) का अपवाद है।',
  },
  {
    sutraId: '6.1.87',
    sutraDev: 'आद्गुणः',
    ruleType: 'vidhi',
    visibilityZone: 'sapadasaptadhyayi',
    anuvritti: ['1.1.2', '6.1.84'],
    adhikaraScope: 'संहितायाम् (6.1.72)',
    strength: 'para',
    teachingNoteEn: 'a/ā + ik vowel merges into a guna vowel (e, o, ar, al).',
    teachingNoteHi: 'अ/आ के बाद इ/उ/ऋ/ऌ आने पर गुण (ए, ओ, अर्, अल्) एकादेश होता है।',
  },
  {
    sutraId: '6.1.88',
    sutraDev: 'वृद्धिरेचि',
    ruleType: 'vidhi',
    visibilityZone: 'sapadasaptadhyayi',
    anuvritti: ['1.1.1', '6.1.84'],
    adhikaraScope: 'संहितायाम् (6.1.72)',
    strength: 'para',
    teachingNoteEn: 'a/ā + ec vowel merges into a vrddhi vowel (ai, au).',
    teachingNoteHi: 'अ/आ के बाद ए/ऐ/ओ/औ आने पर वृद्धि (ऐ, औ) एकादेश होता है।',
  },
  {
    sutraId: '6.1.77',
    sutraDev: 'इको यणचि',
    ruleType: 'vidhi',
    visibilityZone: 'sapadasaptadhyayi',
    anuvritti: ['1.1.45', '6.1.72'],
    adhikaraScope: 'संहितायाम् (6.1.72)',
    strength: 'para',
    teachingNoteEn: 'ik (i/u/ṛ/ḷ) becomes yan (y/v/r/l) before a dissimilar vowel.',
    teachingNoteHi: 'असवर्ण अच् परे रहते इक् (इ/उ/ऋ/ऌ) के स्थान पर यण् (य्/व्/र्/ल्) होता है।',
  },
  {
    sutraId: '6.1.109',
    sutraDev: 'एङः पदान्तादति',
    ruleType: 'vidhi',
    visibilityZone: 'sapadasaptadhyayi',
    anuvritti: ['6.1.84', '6.1.107'],
    adhikaraScope: 'संहितायाम् (6.1.72)',
    strength: 'apavada',
    apavadaOf: ['6.1.78'],
    teachingNoteEn: 'At a pada boundary (padanta), e/o + short a preserves e/o (purvarupa), overriding ayadi (6.1.78).',
    teachingNoteHi: 'पदान्त ए/ओ के बाद ह्रस्व अ आने पर अयादि (6.1.78) का अपवाद होकर पूर्वरूप (ऽ) होता है।',
  },
  {
    sutraId: '6.1.78',
    sutraDev: 'एचोऽयवायावः',
    ruleType: 'vidhi',
    visibilityZone: 'sapadasaptadhyayi',
    anuvritti: ['6.1.72', '6.1.77'],
    adhikaraScope: 'संहितायाम् (6.1.72)',
    strength: 'para',
    teachingNoteEn: 'ec (e/o/ai/au) becomes ay/av/āy/āv before any vowel when purvarupa does not apply.',
    teachingNoteHi: 'अच् परे रहते ए/ओ/ऐ/औ के स्थान पर क्रमशः अय्/अव्/आय्/आव् होता है (अपदान्त या असवर्ण में)।',
  },
  {
    sutraId: '8.2.39',
    sutraDev: 'झलां जशोऽन्ते',
    ruleType: 'vidhi',
    visibilityZone: 'tripadi',
    anuvritti: ['8.2.1'],
    adhikaraScope: 'पूर्वत्रासिद्धम् (8.2.1)',
    strength: 'nitya',
    teachingNoteEn: 'Tripadi rule: word-final jhal becomes voiced unaspirated jas; invisible to rules in 1.1–8.1.',
    teachingNoteHi: 'त्रिपादी सूत्र (8.2.1+): पदान्त झल् को जश् आदेश होता है; सपादसप्ताध्यायी के लिए यह असिद्ध है।',
  },
  {
    sutraId: '8.3.34',
    sutraDev: 'विसर्जनीयस्य सः',
    ruleType: 'vidhi',
    visibilityZone: 'tripadi',
    anuvritti: ['8.2.1', '8.3.15'],
    adhikaraScope: 'पूर्वत्रासिद्धम् (8.2.1)',
    strength: 'nitya',
    teachingNoteEn: 'Tripadi rule: visarga becomes s before khar consonant (later subject to 8.4.40/8.4.41).',
    teachingNoteHi: 'त्रिपादी सूत्र: खर् परे रहते विसर्ग को स् आदेश होता है (जिस पर आगे श्चुत्व/ष्टुत्व लग सकता है)।',
  },
  {
    sutraId: '8.4.40',
    sutraDev: 'स्तोः श्चुना श्चुः',
    ruleType: 'vidhi',
    visibilityZone: 'tripadi',
    anuvritti: ['8.2.1'],
    adhikaraScope: 'पूर्वत्रासिद्धम् (8.2.1)',
    strength: 'para',
    teachingNoteEn: 'Tripadi rule: s/dental-stop assimilates to ś/palatal-stop beside ś/palatal.',
    teachingNoteHi: 'त्रिपादी सूत्र: स्/तवर्ग का श्/चवर्ग से योग होने पर श्/चवर्ग (श्चुत्व) आदेश होता है।',
  },
];

const RULE_BY_ID = new Map<string, DeclarativeSutraRule>(
  CORE_SANDHI_RULES.map((r) => [r.sutraId, r])
);

const STRENGTH_RANK: Record<StrengthTier, number> = {
  apavada: 4,
  antaranga: 3,
  nitya: 2,
  para: 1,
};

export function parseSutraTuple(sutraId: string): [number, number, number] {
  const parts = sutraId.split('.').map((p) => Number(p));
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function classifyVisibilityZone(sutraId: string): SutraVisibilityZone {
  const [a, p, s] = parseSutraTuple(sutraId);
  if (a > 8 || (a === 8 && p >= 2)) return 'tripadi';
  if (a === 6 && p === 4 && s >= 22) return 'abhiya';
  return 'sapadasaptadhyayi';
}

function isRuleLater(a: string, b: string): boolean {
  const [a1, a2, a3] = parseSutraTuple(a);
  const [b1, b2, b3] = parseSutraTuple(b);
  if (a1 !== b1) return a1 > b1;
  if (a2 !== b2) return a2 > b2;
  return a3 > b3;
}

/**
 * Pure Pāṇinian visibility check (`8.2.1 pūrvatrāsiddham` and `6.4.22 asiddhavadatrābhāt`).
 * Returns true if `targetRule` can SEE the effect produced by `priorRule`.
 */
export function isVisibleTo(priorRuleId: string, targetRuleId: string): {
  visible: boolean;
  reason?: BlockReason;
} {
  const zPrior = classifyVisibilityZone(priorRuleId);
  const zTarget = classifyVisibilityZone(targetRuleId);

  if (zPrior === 'tripadi' && zTarget === 'sapadasaptadhyayi') {
    return { visible: false, reason: 'TRIPADI_ASIDDHA' };
  }
  if (zPrior === 'tripadi' && zTarget === 'tripadi' && isRuleLater(priorRuleId, targetRuleId)) {
    return { visible: false, reason: 'TRIPADI_ASIDDHA' };
  }
  if (zPrior === 'abhiya' && zTarget === 'abhiya' && priorRuleId !== targetRuleId) {
    return { visible: false, reason: 'ABHIYA_MUTUALLY_INVISIBLE' };
  }
  return { visible: true };
}

/**
 * Resolves a set of competing applicable Pāṇinian rules via:
 *   apavada > antaranga > nitya > para (plus 1.4.2 vipratishedhe param karyam).
 */
export function resolveRuleConflict(candidates: ReadonlyArray<DeclarativeSutraRule>): {
  winner: DeclarativeSutraRule;
  blocked: BlockedRuleTrace[];
} {
  if (candidates.length === 0) {
    throw new Error('resolveRuleConflict requires at least one candidate rule');
  }
  const sorted = [...candidates].sort((x, y) => {
    const dx = STRENGTH_RANK[y.strength] - STRENGTH_RANK[x.strength];
    if (dx !== 0) return dx;
    return isRuleLater(y.sutraId, x.sutraId) ? -1 : 1;
  });
  const winner = sorted[0]!;
  const blocked: BlockedRuleTrace[] = sorted.slice(1).map((loser) => {
    let reason: BlockReason = 'PARA_1_4_2_OVERRIDDEN';
    if (winner.apavadaOf?.includes(loser.sutraId) || winner.strength === 'apavada') {
      reason = 'APAVADA_OVERRIDDEN';
    } else if (winner.strength === 'antaranga') {
      reason = 'ANTARANGA_OVERRIDDEN';
    } else if (winner.strength === 'nitya') {
      reason = 'NITYA_OVERRIDDEN';
    }
    return {
      rule: loser,
      reason,
      explanation: `${loser.sutraId} (${loser.sutraDev}) blocked by ${winner.sutraId} (${winner.sutraDev}) via ${reason}.`,
    };
  });
  return { winner, blocked };
}

/**
 * Live Pedagogical Sandhi Trace: derives the joined form deterministically AND
 * explains BOTH the winning rule and every competing rule that was blocked.
 */
export function traceSandhiWithCompetition(
  rawWord1: string,
  rawWord2: string,
  options?: { internalSamasa?: boolean }
): CompetitionTrace {
  const synth = synthesizeSandhi(rawWord1, rawWord2, options);
  const firedRule =
    RULE_BY_ID.get(synth.sutraRef) ??
    ({
      sutraId: synth.sutraRef || '1.4.109',
      sutraDev: synth.sutraText || 'परः संनिकर्षः संहिता',
      ruleType: 'vidhi',
      visibilityZone: synth.sutraRef ? classifyVisibilityZone(synth.sutraRef) : 'sapadasaptadhyayi',
      anuvritti: [],
      adhikaraScope: 'संहितायाम् (6.1.72)',
      strength: 'para',
      teachingNoteEn: synth.explanation,
      teachingNoteHi: synth.explanation,
    } satisfies DeclarativeSutraRule);

  // Surface the real competing rules that students most commonly confuse
  const competingIds = new Set<string>();
  if (firedRule.sutraId === '6.1.101') {
    competingIds.add('6.1.77');
    competingIds.add('6.1.87');
  } else if (firedRule.sutraId === '6.1.94') {
    competingIds.add('6.1.88');
  } else if (firedRule.sutraId === '6.1.109') {
    competingIds.add('6.1.78');
  } else if (firedRule.sutraId === '6.1.78' && options?.internalSamasa) {
    competingIds.add('6.1.109');
  } else if (firedRule.sutraId === '8.2.39') {
    competingIds.add('8.4.40');
  } else if (firedRule.sutraId === '8.3.34') {
    competingIds.add('8.4.40');
  }

  const blockedRules: BlockedRuleTrace[] = [];
  for (const cid of Array.from(competingIds)) {
    const cr = RULE_BY_ID.get(cid);
    if (!cr) continue;
    const isApavada = firedRule.apavadaOf?.includes(cid);
    const reason: BlockReason = isApavada
      ? 'APAVADA_OVERRIDDEN'
      : firedRule.sutraId === '6.1.78' && cid === '6.1.109'
        ? 'CONDITION_UNMET'
        : firedRule.sutraId === '8.2.39' && cid === '8.4.40'
          ? 'CONDITION_UNMET'
          : 'PARA_1_4_2_OVERRIDDEN';
    const explanation =
      reason === 'APAVADA_OVERRIDDEN'
        ? `${cr.sutraId} (${cr.sutraDev}) was overridden by the narrower apavada ${firedRule.sutraId} (${firedRule.sutraDev}).`
        : firedRule.sutraId === '6.1.78' && cid === '6.1.109'
          ? `6.1.109 (एङः पदान्तादति) requires a word-final padanta vowel; inside a stem/pratyaya derivation, 6.1.78 (एचोऽयवायावः) fires instead.`
          : `${cr.sutraId} (${cr.sutraDev}) did not satisfy its trigger condition here.`;
    blockedRules.push({ rule: cr, reason, explanation });
  }

  const inputDisplay = `${synth.word1} + ${synth.word2}`;
  const visibilityExplanation =
    firedRule.visibilityZone === 'tripadi'
      ? `Zone: Tripādī (8.2.1–8.4.68). Effect is invisible (asiddha) to earlier rules in 1.1–8.1.`
      : firedRule.visibilityZone === 'abhiya'
        ? `Zone: Ābhīya (6.4.22–6.4.175). Mutually invisible with sibling rules in this block.`
        : `Zone: Sapādasaptādhyāyī (1.1.1–8.1.74). Standard visibility for apavāda/utsarga resolution.`;

  return {
    inputDisplay,
    inputSlp1: transliterate(inputDisplay, 'slp1'),
    outputDisplay: synth.joined,
    outputSlp1: transliterate(synth.joined, 'slp1'),
    firedRule,
    blockedRules,
    visibilityExplanation,
    teachingSummaryEn: firedRule.teachingNoteEn,
    teachingSummaryHi: firedRule.teachingNoteHi,
  };
}
