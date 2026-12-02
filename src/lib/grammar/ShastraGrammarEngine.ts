import { tokenizeVerse } from './devanagariPhonology';
import { checkMorphologyAndKarakaCues } from './morphologyAndKarakaCues';
import {
  checkInterWordSandhi,
  checkIntraWordNatvaShatva,
} from './sandhiAndOrthographyRules';
import type { VerseGrammarAudit, VyakaranaDefect } from './vyakaranaTypes';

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
