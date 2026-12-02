export type VyakaranaCategory =
  | 'SVARA_SANDHI'
  | 'HAL_SANDHI'
  | 'VISARGA_SANDHI'
  | 'NATVA_SHATVA'
  | 'MORPHOLOGY_KARAKA'
  | 'ORTHOGRAPHY';

export type DefectSeverity = 'ERROR' | 'WARNING' | 'ARSHA_NOTE';

export interface TextSpan {
  readonly start: number;
  readonly end: number;
  readonly padaIndex: number; // 0-indexed (0..3 for 4-pada shloka)
}

export interface VyakaranaDefect {
  readonly domain: 'VYAKARANA';
  readonly ruleId: string;
  readonly sutraRef: string; // e.g., "अष्टाध्यायी 6.1.101"
  readonly sutraText: string; // e.g., "अकः सवर्णे दीर्घः"
  readonly category: VyakaranaCategory;
  readonly severity: DefectSeverity;
  readonly matchedText: string;
  readonly suggestedText?: string;
  readonly explanationDevanagari: string;
  readonly span: TextSpan;
  readonly isArshaCandidate: boolean;
}

export interface ProsodyDefectRef {
  readonly domain: 'CHANDAS';
  readonly ruleId: string;
  readonly severity: DefectSeverity;
  readonly meterExpected: string;
  readonly meterDetected: string;
  readonly explanationDevanagari: string;
  readonly padaIndex: number;
}

export type UnifiedShodhanDefect = VyakaranaDefect | ProsodyDefectRef;

export interface VerseGrammarAudit {
  readonly verseId: string;
  readonly normalizedText?: string;
  readonly defects: readonly VyakaranaDefect[];
  readonly errorCount: number;
  readonly warningCount: number;
  readonly arshaNoteCount: number;
  readonly relativePath?: string;
  readonly schemaKind?: 'ramayana_sarga' | 'mangala_shloka' | 'shlok_mala';
  readonly textField?: 'text' | 'sanskrit';
  readonly displayRef?: string;
  readonly domain?: 'ARSHA' | 'CLASSICAL' | 'VEDIC';
  readonly rawText?: string;
}

export interface WordToken {
  readonly surface: string;
  readonly start: number;
  readonly end: number;
  readonly padaIndex: number;
  readonly phonemes: readonly string[];
  readonly firstPhoneme: string;
  readonly lastPhoneme: string;
  readonly prevLastPhoneme: string;
  readonly syllableCount: number;
  readonly isInternalPadaEnd: boolean;
}
