import { tokenizeVerse } from './devanagariPhonology';
import { checkMorphologyAndKarakaCues } from './morphologyAndKarakaCues';
import {
  checkInterWordSandhi,
  checkIntraWordNatvaShatva,
} from './sandhiAndOrthographyRules';
import { createPaninianMorpheme, repairDhatuSurfaceHalant } from '../panini/paniniCategoryGuards';
import type { VerseGrammarAudit, VyakaranaDefect, WordToken } from './vyakaranaTypes';

const ZWJ_ZWNJ_WORD_RE = /[\u0900-\u097F]*[\u200C\u200D][\u0900-\u097F\u200C\u200D]*/g;
const NOMINAL_TUM_FALSE_POSITIVES: ReadonlySet<string> = new Set([
  'हेतुम',
  'सेतुम',
  'केतुम',
  'ऋतुम',
  'धातुम',
  'मातुम',
  'भ्रातुम',
  'पितुम',
  'मन्तुम',
  'जन्तुम',
  'तन्तुम',
  'रामतुम',
]);

function checkScriptAndHalantBoundaries(rawText: string, tokens: readonly WordToken[]): VyakaranaDefect[] {
  const defects: VyakaranaDefect[] = [];

  for (const match of rawText.matchAll(ZWJ_ZWNJ_WORD_RE)) {
    const start = match.index ?? 0;
    const rawWord = match[0];
    const end = start + rawWord.length;
    const clean = rawWord.replace(/[\u200C\u200D]/g, '');
    const matchingTok = tokens.find((t) => start <= t.end && end >= t.start);
    defects.push({
      domain: 'VYAKARANA',
      ruleId: 'ORTHOGRAPHY_ZWJ_ARTIFACT',
      sutraRef: 'अष्टाध्यायी 1.3.9',
      sutraText: 'तस्य लोपः · शुद्ध-देवनागरी NFC',
      category: 'ORTHOGRAPHY',
      severity: 'WARNING',
      matchedText: rawWord,
      suggestedText: clean,
      explanationDevanagari: `देवनागरी पद '${clean}' में अवांछित ZWJ/ZWNJ (शून्य-चौड़ाई योजक) है; शुद्ध NFC रूप '${clean}' अपेक्षित है।`,
      span: { start, end, padaIndex: matchingTok?.padaIndex ?? 0 },
      isArshaCandidate: false,
    });
  }

  for (const tok of tokens) {
    if (/(?:इतुम|तुम)$/.test(tok.surface) && !NOMINAL_TUM_FALSE_POSITIVES.has(tok.surface)) {
      const morpheme = createPaninianMorpheme({
        surfaceNfc: tok.surface,
        baseKind: 'DHATU',
        domain: 'ARSHA_ITIHASA',
      });
      const repair = repairDhatuSurfaceHalant(tok.surface, morpheme);
      if (repair.ok === 1 && repair.repaired && repair.surface !== tok.surface) {
        defects.push({
          domain: 'VYAKARANA',
          ruleId: 'MORPH_HALANT_TUMUN',
          sutraRef: 'अष्टाध्यायी 3.3.10 / 1.3.9',
          sutraText: 'तुमुन्ण्वुलौ क्रियायां क्रियार्थायाम्',
          category: 'ORTHOGRAPHY',
          severity: 'WARNING',
          matchedText: tok.surface,
          suggestedText: repair.surface,
          explanationDevanagari: `तुमन्त रूप '${tok.surface}' में अन्त्य हल् (्) लुप्त है; शुद्ध रूप '${repair.surface}' अपेक्षित है।`,
          span: { start: tok.start, end: tok.end, padaIndex: tok.padaIndex },
          isArshaCandidate: false,
        });
      }
    }
  }

  return defects;
}

export class ShastraGrammarEngine {
  /**
   * एक श्लोक का सम्पूर्ण पाणिनीय परीक्षण — टाइम कॉम्प्लेक्सिटी: O(n)
   */
  public auditVerse(verseId: string, rawText: string): VerseGrammarAudit {
    const normalizedText = rawText.normalize('NFC').trim();
    const tokens = tokenizeVerse(normalizedText);
    const rawDefects: VyakaranaDefect[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const current = tokens[i];
      if (current === undefined) continue;

      rawDefects.push(...checkIntraWordNatvaShatva(current));

      const next = tokens[i + 1];
      if (next !== undefined) {
        rawDefects.push(...checkInterWordSandhi(current, next));
      }
    }

    rawDefects.push(...checkMorphologyAndKarakaCues(tokens));
    rawDefects.push(...checkScriptAndHalantBoundaries(normalizedText, tokens));

    const defects = this.deduplicateDefects(rawDefects);
    let errorCount = 0;
    let warningCount = 0;
    let arshaNoteCount = 0;

    for (const d of defects) {
      if (d.severity === 'ERROR') errorCount++;
      else if (d.severity === 'WARNING') warningCount++;
      else arshaNoteCount++;
    }

    return {
      verseId,
      normalizedText,
      defects,
      errorCount,
      warningCount,
      arshaNoteCount,
    };
  }

  private deduplicateDefects(defects: readonly VyakaranaDefect[]): VyakaranaDefect[] {
    const seen = new Set<string>();
    const result: VyakaranaDefect[] = [];
    for (const d of defects) {
      const key = `${d.ruleId}:${d.span.start}:${d.span.end}`;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(d);
      }
    }
    return result;
  }
}
