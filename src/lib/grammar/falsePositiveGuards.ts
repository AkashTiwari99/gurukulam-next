import type { WordToken } from './vyakaranaTypes';
import { lookupPragrhyaStatus } from '../panini/paniniKnowledgeLink';

/** प्रगृह्य-संज्ञा (1.1.11–1.1.15) + प्लुतप्रगृह्या अचि नित्यम् (6.1.125):
 * द्विवचन ई/ऊ/ए, अदस्-रूप (अमी/अमू), एक-अच् निपात (इ, उ), तथा ओकारान्त निपात (अहो, उताहो, भो)
 * के बाद स्वर आने पर सन्धि का न होना शुद्ध है।
 */
const PRAGRHYA_LEXICON: ReadonlySet<string> = new Set([
  'अमी', 'अहो', 'उताहो', 'आहो', 'इ', 'उ', 'ए', 'ओ',
  'इमे', 'ते', 'ये', 'के', 'एते', 'द्वे', 'उभे', 'सर्वे',
  'तौ', 'यौ', 'कौ', // विवृति-संदर्भ के लिए अलग रक्षक नीचे है
  // 'अमू' removed: duplicate entry; handled via Shakalya-visarga-lopah guard (8.3.19/8.3.17)
]);

const KNOWN_DUAL_E_ENDINGS: readonly string[] = [
  'आते', 'इते', 'एते', 'याते', 'अते', 'उभे', 'द्वे', 'इमे', 'ते', 'ये', 'के',
];

export function isPragrhyaWord(token: WordToken): boolean {
  const s = lookupPragrhyaStatus(token.surface);
  if (s === 'DUAL_PRAGRHYA') return true;
  if (s === 'SINGULAR_IU_NON_PRAGRHYA') return false;
  // UNKNOWN -> fall through to existing PRAGRHYA_LEXICON and dual-e suffix checks
  if (PRAGRHYA_LEXICON.has(token.surface)) return true;
  if (token.lastPhoneme === 'ए') {
    for (const suffix of KNOWN_DUAL_E_ENDINGS) {
      if (token.surface.endsWith(suffix)) return true;
    }
  }
  return false;
}

const UPASARGAS_A_ENDING: ReadonlySet<string> = new Set([
  'प्र', 'परा', 'अप', 'अव', 'उप',
]);

/** लोपः शाकल्यस्य (8.3.19) + भोभगोअघोअपूर्वस्य योऽशि (8.3.17):
 * पदान्त अ/आ के बाद स्वर होने पर विवृति (Hiatus) बहुधा विसर्ग-लोप (रामः आगच्छति -> राम आगच्छति)
 * अथवा अयादि-लोप (तस्मै इदम् -> तस्म इदम्, तौ इमौ -> ता इमौ) से सिद्ध होती है।
 * ऐसी विवृति को सवर्णदीर्घ/गुण त्रुटि न मानें (किन्तु अवर्णान्त उपसर्गों पर यह लागू नहीं)。
 */
export function isValidShakalyaOrVisargaLopaHiatus(
  prev: WordToken,
  next: WordToken
): boolean {
  if (UPASARGAS_A_ENDING.has(prev.surface.normalize('NFC'))) {
    return false;
  }

  const prevEndsInAOrAa = prev.lastPhoneme === 'अ' || prev.lastPhoneme === 'आ';
  const nextStartsWithVowel = next.firstPhoneme !== '' && 'अआइईउऊऋॠऌएऐओऔ'.includes(next.firstPhoneme);

  if (!prevEndsInAOrAa || !nextStartsWithVowel) {
    return false;
  }

  // 'अः + अ' को छोड़कर अन्य सभी 'अः + स्वर' तथा 'आः + स्वर' में विसर्ग-लोप होकर विवृति ही शुद्ध रूप है
  if (prev.lastPhoneme === 'आ') {
    return true; // e.g., देवा अपि, आगता अत्र
  }
  if (prev.lastPhoneme === 'अ' && next.firstPhoneme !== 'अ') {
    return true; // e.g., राम इति, स उवाच, त इमे
  }
  return false;
}

/** आर्ष-प्रयोग (Valmiki / Epic Sanskrit) रक्षक:
 * रामायण-महाभारत में पाद-मध्य विवृति (छन्द-अनुरोध से) अथवा 'स उवाच' जैसे प्रयोग आर्ष हैं।
 */
export function isArshaHiatusCandidate(prev: WordToken, next: WordToken): boolean {
  if (prev.padaIndex !== next.padaIndex) return true; // पादान्त पर सन्धि वैकल्पिक
  if (prev.surface === 'स' || prev.surface === 'एष') return true;
  return false;
}
