/**
 * Strict Pāṇinian Category Boundary, Manifest Grounding & Devanagari Script Guards.
 *
 * Enforces disjoint wyākaraṇa categories per Aṣṭādhyāyī:
 *  - सुप्तिङन्तं पदम् (1.4.14): SUP / PRATIPADIKA is strictly disjoint from DHATU / KRIT / TIN.
 *  - संज्ञा (technical designations) remain separate from stems and from विधि/परिभाषा rules.
 *  - विशेषणम्/विशेष्यम् syntactic agreement remains separate from morphological प्रत्यय attachment.
 *  - Devanagari Unicode NFC, ZWJ/ZWNJ removal, and it-anubandha / halant integrity (1.3.9, 1.1.62).
 */

export type BaseEntityKind =
  | 'PRATIPADIKA'
  | 'SUP'
  | 'DHATU'
  | 'SANADYANTA_DHATU'
  | 'KRIDANTA_PRATIPADIKA'
  | 'AVYAYA'
  | 'SAMASA_STEM';

export type PadaCategory = 'SUP' | 'TIN' | 'KRIT' | 'AVYAYA' | 'SAMASA';

export type PratyayaKind = 'SUP' | 'TIN' | 'KRIT' | 'TADDHITA';

export type SamjnaClassificationTag =
  | 'PADA'
  | 'ANGA'
  | 'BHA'
  | 'GHA'
  | 'NADI'
  | 'SARVADHATUKA'
  | 'ARDHADHATUKA'
  | 'SAVARNA'
  | 'PRATYAHARA'
  | 'NISTHA'
  | 'PRAGRHYA'
  | 'IT';

export type SutraRuleCategory =
  | 'SAMJNA'
  | 'PARIBHASHA'
  | 'VIDHI'
  | 'NIYAMA'
  | 'ATIDESHA'
  | 'ADHIKARA';

export type SemanticLinkRole = 'VISHESHANA' | 'VISHESHYA';

export type MorphemeDomainTag =
  | 'VEDIC_CHANDAS'
  | 'ARSHA_ITIHASA'
  | 'LAUKIKA_KAVYA'
  | 'PANINI_PRAKRIYA';

export interface PaninianMorpheme {
  readonly id: string;
  readonly baseKind: BaseEntityKind;
  readonly surfaceNfc: string;
  readonly surfaceSlp1: string;
  readonly originalSlp1: string;
  readonly anubandhaFlags: ReadonlyArray<string>;
  readonly deletedIts: ReadonlyArray<string>;
  readonly samjnaFlags: ReadonlyArray<string>;
  readonly accentIndex: number | null;
  readonly svaraState: 'UDATTA' | 'ANUDATTA' | 'SVARITA' | 'NONE';
  readonly domain: MorphemeDomainTag;
}

export function createPaninianMorpheme(input: {
  readonly id?: string;
  readonly baseKind: BaseEntityKind;
  readonly surfaceNfc: string;
  readonly surfaceSlp1?: string;
  readonly originalSlp1?: string;
  readonly anubandhaFlags?: ReadonlyArray<string>;
  readonly deletedIts?: ReadonlyArray<string>;
  readonly samjnaFlags?: ReadonlyArray<string>;
  readonly accentIndex?: number | null;
  readonly svaraState?: PaninianMorpheme['svaraState'];
  readonly domain?: MorphemeDomainTag;
}): PaninianMorpheme {
  const cleanNfc = normalizePaninianScript(input.surfaceNfc).text;
  return {
    id: input.id ?? `${input.baseKind}:${cleanNfc}`,
    baseKind: input.baseKind,
    surfaceNfc: cleanNfc,
    surfaceSlp1: input.surfaceSlp1 ?? '',
    originalSlp1: input.originalSlp1 ?? input.surfaceSlp1 ?? '',
    anubandhaFlags: input.anubandhaFlags ?? [],
    deletedIts: input.deletedIts ?? [],
    samjnaFlags: input.samjnaFlags ?? [],
    accentIndex: input.accentIndex ?? null,
    svaraState: input.svaraState ?? 'NONE',
    domain: input.domain ?? 'PANINI_PRAKRIYA',
  };
}

export type BinaryGate = 0 | 1;

export interface ProvenanceRef {
  readonly source: string;
  readonly recordId?: string;
}

export interface MorphologicalAttachmentRequest {
  readonly baseSurface: string;
  readonly baseKind: BaseEntityKind;
  readonly morpheme?: PaninianMorpheme;
  readonly pratyayaKind: PratyayaKind;
  readonly pratyayaName: string;
  readonly provenance?: ProvenanceRef;
  readonly manifestDhatuRoots?: ReadonlySet<string>;
  readonly manifestNominalStems?: ReadonlySet<string>;
}

export interface GateCheckResult {
  readonly ok: BinaryGate;
  readonly reasonCode:
    | 'VALID'
    | 'EMPTY_OR_MALFORMED_SCRIPT'
    | 'SUP_PRATIPADIKA_FORBIDS_KRIT_TIN'
    | 'DHATU_REQUIRES_KRIT_BEFORE_SUP'
    | 'AVYAYA_BLOCKS_INFLECTION'
    | 'UNTRACED_DHATU_PROVENANCE'
    | 'UNTRACED_NOMINAL_PROVENANCE'
    | 'INVALID_HALANT_OR_IT_INTEGRITY'
    | 'SAMJNA_RULE_MISMATCH'
    | 'VISHESHANA_AGREEMENT_MISMATCH';
  readonly sutraRef: string;
  readonly detail: string;
  readonly normalizedBase: string;
}

export interface SamjnaNodeRecord {
  readonly entityKind: 'SAMJNA_CLASSIFICATION';
  readonly tag: SamjnaClassificationTag;
  readonly sanskritName: string;
  readonly sutraRef: string;
}

export interface ScriptNormalizationResult {
  readonly text: string;
  readonly hadZeroWidthJoiners: boolean;
  readonly hadCombiningDrift: boolean;
}

export interface HalantRepairOutcome {
  readonly ok: BinaryGate;
  readonly surface: string;
  readonly repaired: boolean;
  readonly reasonCode: GateCheckResult['reasonCode'];
  readonly sutraRef: string;
}

export interface VisheshanaAgreementInput {
  readonly modifierSurface: string;
  readonly modifierKind: BaseEntityKind;
  readonly modifierLinga: 'P' | 'S' | 'N';
  readonly modifierVibhakti: number; // 1..8
  readonly modifierVacana: 1 | 2 | 3;
  readonly headSurface: string;
  readonly headKind: BaseEntityKind;
  readonly headLinga: 'P' | 'S' | 'N';
  readonly headVibhakti: number;
  readonly headVacana: 1 | 2 | 3;
  readonly relationRole?: SemanticLinkRole;
}

const ZERO_WIDTH_AND_BOM_RE = /[\u200C\u200D\uFEFF]/g;
const LEADING_COMBINING_MARK_RE = /^[\u0901-\u0903\u093A-\u094F\u0951-\u0957\u0962-\u0963]+/;

const KRIT_PRATYAYA_NAMES: ReadonlySet<string> = new Set([
  'तुमुन्',
  'क्त्वा',
  'ल्यप्',
  'तव्यत्',
  'अनीयर्',
  'क्त',
  'क्तवतु',
  'शतृ',
  'शानच्',
  'ण्वुल्',
  'तृच्',
  'घञ्',
  'ल्युट्',
]);

// Known Sanskrit तुमन्त roots whose final halant is sometimes dropped in OCR / noisy font streams
const KNOWN_DHATU_TUMUN_BASES: Readonly<Record<string, string>> = {
  भवितुम: 'भू',
  खेलितुम: 'खेल्',
  खेलतुम: 'खेल्',
  पठितुम: 'पठ्',
  गन्तुम: 'गम्',
  कर्तुम: 'कृ',
  दातुम: 'दा',
  द्रष्टुम: 'दृश्',
  श्रोतुम: 'श्रु',
  वक्तुम: 'वच्',
  स्थातुम: 'स्था',
  पातुम: 'पा',
  नेतुम: 'नी',
  भोक्तुम: 'भुज्',
  जेतुम: 'जि',
};

/**
 * Normalizes Devanagari text to strict Unicode NFC, strips ZWJ/ZWNJ/BOM artifacts,
 * and checks for broken leading combining marks.
 */
export function normalizePaninianScript(raw: string): ScriptNormalizationResult {
  const hadZeroWidthJoiners = ZERO_WIDTH_AND_BOM_RE.test(raw);
  const stripped = raw.replace(ZERO_WIDTH_AND_BOM_RE, '').trim();
  const nfcText = stripped.normalize('NFC');
  const hadCombiningDrift = raw.trim().normalize('NFD') !== nfcText && raw.trim() !== nfcText;
  return {
    text: nfcText,
    hadZeroWidthJoiners,
    hadCombiningDrift,
  };
}

/**
 * Enforces Pāṇinian category separation (`सुप्तिङन्तं पदम्` 1.4.14, 1.2.45–1.2.46, 3.3.10).
 * Rejects any cross-category morphological attachment (`ok = 0`).
 */
export function validateMorphologicalAttachment(
  req: MorphologicalAttachmentRequest,
): GateCheckResult {
  const effectiveBaseKind = req.morpheme?.baseKind ?? req.baseKind;
  if (req.morpheme && req.morpheme.baseKind !== req.baseKind) {
    return {
      ok: 0,
      reasonCode: 'SUP_PRATIPADIKA_FORBIDS_KRIT_TIN',
      sutraRef: '1.4.14',
      detail: `Morpheme baseKind mismatch: morpheme carries '${req.morpheme.baseKind}' while pipeline requested '${req.baseKind}'.`,
      normalizedBase: req.morpheme.surfaceNfc,
    };
  }
  const norm = normalizePaninianScript(req.morpheme?.surfaceNfc || req.baseSurface);
  const base = norm.text;
  if (!base || LEADING_COMBINING_MARK_RE.test(base)) {
    return {
      ok: 0,
      reasonCode: 'EMPTY_OR_MALFORMED_SCRIPT',
      sutraRef: '1.3.9',
      detail: 'Base token is empty or begins with an orphaned Devanagari combining mark.',
      normalizedBase: base,
    };
  }

  // 1. SUP / PRATIPADIKA can never directly take TIN or KRIT (including तुमुन् 3.3.10)
  if (
    (effectiveBaseKind === 'SUP' || effectiveBaseKind === 'PRATIPADIKA' || effectiveBaseKind === 'KRIDANTA_PRATIPADIKA' || effectiveBaseKind === 'SAMASA_STEM') &&
    (req.pratyayaKind === 'TIN' || req.pratyayaKind === 'KRIT')
  ) {
    return {
      ok: 0,
      reasonCode: 'SUP_PRATIPADIKA_FORBIDS_KRIT_TIN',
      sutraRef: req.pratyayaName === 'तुमुन्' ? '3.3.10 / 3.1.91' : '1.4.14 / 3.1.91',
      detail: `Blocked attaching ${req.pratyayaKind} (${req.pratyayaName}) onto ${effectiveBaseKind} stem '${base}'. कृत्/तिङ् apply exclusively to धात्वधिकार.`,
      normalizedBase: base,
    };
  }

  // 2. SAMASA_STEM & KRIDANTA_PRATIPADIKA take SUP or TADDHITA (1.2.46), never raw TIN/KRIT
  // 3. Raw DHATU / SANADYANTA_DHATU cannot take SUP or TADDHITA directly without intervening KRIT nominalization (1.2.46)
  if (
    (effectiveBaseKind === 'DHATU' || effectiveBaseKind === 'SANADYANTA_DHATU') &&
    (req.pratyayaKind === 'SUP' || req.pratyayaKind === 'TADDHITA')
  ) {
    return {
      ok: 0,
      reasonCode: 'DHATU_REQUIRES_KRIT_BEFORE_SUP',
      sutraRef: req.pratyayaKind === 'TADDHITA' ? '4.1.76 / 1.2.46' : '1.2.46 / 4.1.1',
      detail: `Blocked attaching ${req.pratyayaKind} (${req.pratyayaName}) directly to ${effectiveBaseKind} '${base}'. Apply कृत् first to derive a प्रातिपदिक.`,
      normalizedBase: base,
    };
  }

  // 4. AVYAYA is invariable (2.4.82 अव्ययादाप्सुपः): blocks SUP/TIN/KRIT mutation
  if (effectiveBaseKind === 'AVYAYA' && req.pratyayaKind !== 'TADDHITA') {
    return {
      ok: 0,
      reasonCode: 'AVYAYA_BLOCKS_INFLECTION',
      sutraRef: '2.4.82 / 1.1.37',
      detail: `Blocked attaching ${req.pratyayaKind} (${req.pratyayaName}) onto indeclinable AVYAYA '${base}'.`,
      normalizedBase: base,
    };
  }

  // 5. Provenance & manifest grounding when strict manifest sets are provided
  if (
    (effectiveBaseKind === 'DHATU' || effectiveBaseKind === 'SANADYANTA_DHATU') &&
    req.manifestDhatuRoots &&
    req.manifestDhatuRoots.size > 0
  ) {
    const cleanRoot = base.endsWith('्') ? base : `${base}`;
    const withHalant = `${base}्`;
    if (!req.manifestDhatuRoots.has(cleanRoot) && !req.manifestDhatuRoots.has(withHalant)) {
      return {
        ok: 0,
        reasonCode: 'UNTRACED_DHATU_PROVENANCE',
        sutraRef: '1.3.1',
        detail: `DHATU '${base}' is absent from the verified dhatu_manifest provenance index.`,
        normalizedBase: base,
      };
    }
  }

  if (
    (effectiveBaseKind === 'PRATIPADIKA' || effectiveBaseKind === 'SUP') &&
    req.manifestNominalStems &&
    req.manifestNominalStems.size > 0 &&
    !req.manifestNominalStems.has(base)
  ) {
    return {
      ok: 0,
      reasonCode: 'UNTRACED_NOMINAL_PROVENANCE',
      sutraRef: '1.2.45',
      detail: `Nominal stem '${base}' is absent from the verified nominal provenance index.`,
      normalizedBase: base,
    };
  }

  return {
    ok: 1,
    reasonCode: 'VALID',
    sutraRef:
      req.pratyayaKind === 'TIN'
        ? '3.4.78'
        : req.pratyayaKind === 'KRIT'
          ? '3.1.93'
          : req.pratyayaKind === 'TADDHITA'
            ? '4.1.76'
            : '4.1.2',
    detail: `Verified ${effectiveBaseKind}('${base}') + ${req.pratyayaKind}('${req.pratyayaName}').`,
    normalizedBase: base,
  };
}

/**
 * Verifies that संज्ञा (classification metadata) never enters stem/vidhi/paribhasha execution paths.
 */
export function validateSamjnaIsolation(
  node: SamjnaNodeRecord,
  attemptedRole: 'DERIVABLE_STEM' | SutraRuleCategory,
): GateCheckResult {
  if (attemptedRole !== 'SAMJNA') {
    return {
      ok: 0,
      reasonCode: 'SAMJNA_RULE_MISMATCH',
      sutraRef: node.sutraRef,
      detail: `संज्ञा node '${node.tag}' (${node.sanskritName}) cannot be conflated with ${attemptedRole}.`,
      normalizedBase: node.sanskritName,
    };
  }
  return {
    ok: 1,
    reasonCode: 'VALID',
    sutraRef: node.sutraRef,
    detail: `Verified isolated संज्ञा node '${node.tag}'.`,
    normalizedBase: node.sanskritName,
  };
}

/**
 * Validates syntactic/semantic विशेषण–विशेष्य agreement strictly outside suffix attachment.
 * Both modifier and head must already be nominal/kṛdanta/samāsa stems, never raw DHATU or TIN verbs.
 */
export function validateVisheshanaAgreement(input: VisheshanaAgreementInput): GateCheckResult {
  const mod = normalizePaninianScript(input.modifierSurface).text;
  const head = normalizePaninianScript(input.headSurface).text;
  if (!mod || !head) {
    return {
      ok: 0,
      reasonCode: 'EMPTY_OR_MALFORMED_SCRIPT',
      sutraRef: '2.1.57',
      detail: 'Modifier or head token is empty.',
      normalizedBase: mod || head,
    };
  }

  if (
    input.modifierKind === 'DHATU' ||
    input.modifierKind === 'SANADYANTA_DHATU' ||
    input.headKind === 'DHATU' ||
    input.headKind === 'SANADYANTA_DHATU'
  ) {
    return {
      ok: 0,
      reasonCode: 'SUP_PRATIPADIKA_FORBIDS_KRIT_TIN',
      sutraRef: '1.4.14 / 2.1.57',
      detail: `विशेषण-विशेष्य syntactic agreement requires derived nominals (सुबन्त), not raw DHATU (${mod} / ${head}).`,
      normalizedBase: mod,
    };
  }

  if (
    input.modifierLinga !== input.headLinga ||
    input.modifierVibhakti !== input.headVibhakti ||
    input.modifierVacana !== input.headVacana
  ) {
    return {
      ok: 0,
      reasonCode: 'VISHESHANA_AGREEMENT_MISMATCH',
      sutraRef: '2.1.57',
      detail: `Agreement mismatch between विशेषण '${mod}' (${input.modifierLinga}/${input.modifierVibhakti}/${input.modifierVacana}) and विशेष्य '${head}' (${input.headLinga}/${input.headVibhakti}/${input.headVacana}).`,
      normalizedBase: mod,
    };
  }

  return {
    ok: 1,
    reasonCode: 'VALID',
    sutraRef: '2.1.57',
    detail: `Verified विशेषण-विशेष्य agreement: '${mod}' + '${head}'.`,
    normalizedBase: mod,
  };
}

/**
 * Fixes truncated halant / ZWJ corruptions onतुमुन् forms (e.g., `भवितुम` -> `भवितुम्`,
 * `खेलतुम` -> `खेलतुम्`) ONLY when derived from a valid DHATU and never on SUP/PRATIPADIKA.
 */
export function repairDhatuSurfaceHalant(
  rawSurface: string,
  baseOrMorpheme: BaseEntityKind | PaninianMorpheme,
  derivedRoot?: string,
  manifestDhatuRoots?: ReadonlySet<string>,
  expectedPratyayaKind?: PratyayaKind,
): HalantRepairOutcome {
  const baseKind: BaseEntityKind =
    typeof baseOrMorpheme === 'string' ? baseOrMorpheme : baseOrMorpheme.baseKind;
  const morphemeSurface =
    typeof baseOrMorpheme === 'string' ? undefined : baseOrMorpheme.surfaceNfc;
  const norm = normalizePaninianScript(rawSurface);
  const surface = norm.text;

  if (!surface) {
    return {
      ok: 0,
      surface,
      repaired: false,
      reasonCode: 'EMPTY_OR_MALFORMED_SCRIPT',
      sutraRef: '1.3.9',
    };
  }

  if (baseKind === 'SUP' || baseKind === 'PRATIPADIKA' || baseKind === 'AVYAYA' || baseKind === 'SAMASA_STEM') {
    if (
      /(?:इतुम|तुम|तुम्)$/.test(surface) &&
      baseKind !== 'SAMASA_STEM' &&
      expectedPratyayaKind !== 'SUP'
    ) {
      return {
        ok: 0,
        surface,
        repaired: false,
        reasonCode: 'SUP_PRATIPADIKA_FORBIDS_KRIT_TIN',
        sutraRef: '3.3.10',
      };
    }
    return {
      ok: 1,
      surface,
      repaired: norm.hadZeroWidthJoiners || norm.hadCombiningDrift,
      reasonCode: 'VALID',
      sutraRef: '4.1.2',
    };
  }

  // DHATU or SANADYANTA_DHATU path: detect truncated -तुम lacking final virama ् (1.3.9)
  const expectedRootFromKnown = KNOWN_DHATU_TUMUN_BASES[surface];
  const effectiveRoot = derivedRoot
    ? normalizePaninianScript(derivedRoot).text
    : expectedRootFromKnown ?? morphemeSurface;

  if (manifestDhatuRoots && manifestDhatuRoots.size > 0) {
    if (!effectiveRoot || (!manifestDhatuRoots.has(effectiveRoot) && !manifestDhatuRoots.has(`${effectiveRoot}्`))) {
      return {
        ok: 0,
        surface,
        repaired: false,
        reasonCode: 'UNTRACED_DHATU_PROVENANCE',
        sutraRef: '1.3.1',
      };
    }
  }

  if (/(?:इतुम|तुम)$/.test(surface) && !surface.endsWith('तुम्')) {
    if (!effectiveRoot && expectedRootFromKnown === undefined) {
      return {
        ok: 0,
        surface,
        repaired: false,
        reasonCode: 'INVALID_HALANT_OR_IT_INTEGRITY',
        sutraRef: '3.3.10 / 1.3.9',
      };
    }
    return {
      ok: 1,
      surface: `${surface}्`,
      repaired: true,
      reasonCode: 'VALID',
      sutraRef: '3.3.10 / 1.3.9',
    };
  }

  return {
    ok: 1,
    surface,
    repaired: norm.hadZeroWidthJoiners || norm.hadCombiningDrift,
    reasonCode: 'VALID',
    sutraRef: '1.3.9',
  };
}

export interface BatchFormAuditCandidate {
  readonly form: string;
  readonly baseSurface: string;
  readonly baseKind: BaseEntityKind;
  readonly pratyayaKind: PratyayaKind;
  readonly pratyayaName: string;
  readonly category: PadaCategory;
}

export interface ManifestAuditSummary {
  readonly ok: BinaryGate;
  readonly checkedCount: number;
  readonly passedCount: number;
  readonly blockedCount: number;
  readonly halantRepairsCount: number;
  readonly violations: ReadonlyArray<{
    readonly form: string;
    readonly reasonCode: GateCheckResult['reasonCode'];
    readonly detail: string;
  }>;
}

/**
 * Audits generated forms (`लट्`, `तुमुन्`, `कृत्`, `सुप्`, `समास`) against manifest grounding
 * and Pāṇinian category invariants before emitting padanta artifacts.
 */
export function auditGeneratedFormsAgainstManifest(
  candidates: ReadonlyArray<BatchFormAuditCandidate>,
  manifestDhatuRoots?: ReadonlySet<string>,
  manifestNominalStems?: ReadonlySet<string>,
): ManifestAuditSummary {
  const violations: Array<{
    readonly form: string;
    readonly reasonCode: GateCheckResult['reasonCode'];
    readonly detail: string;
  }> = [];
  let passedCount = 0;
  let halantRepairsCount = 0;

  for (const item of candidates) {
    // Reject mismatch between claimed PadaCategory and baseKind/pratyayaKind
    if (
      (item.category === 'KRIT' && item.pratyayaKind !== 'KRIT') ||
      (item.category === 'TIN' && item.pratyayaKind !== 'TIN') ||
      (item.category === 'SUP' && item.pratyayaKind !== 'SUP' && item.pratyayaKind !== 'TADDHITA')
    ) {
      violations.push({
        form: item.form,
        reasonCode: 'SUP_PRATIPADIKA_FORBIDS_KRIT_TIN',
        detail: `Category mismatch: category '${item.category}' conflicts with pratyayaKind '${item.pratyayaKind}'.`,
      });
      continue;
    }

    if (
      item.category === 'KRIT' &&
      (item.pratyayaName.length === 0 || !KRIT_PRATYAYA_NAMES.has(item.pratyayaName))
    ) {
      violations.push({
        form: item.form,
        reasonCode: 'INVALID_HALANT_OR_IT_INTEGRITY',
        detail: `Unknown or empty kṛt pratyaya designation '${item.pratyayaName}'.`,
      });
      continue;
    }

    const att = validateMorphologicalAttachment({
      baseSurface: item.baseSurface,
      baseKind: item.baseKind,
      pratyayaKind: item.pratyayaKind,
      pratyayaName: item.pratyayaName,
      manifestDhatuRoots,
      manifestNominalStems,
    });
    if (att.ok === 0) {
      violations.push({ form: item.form, reasonCode: att.reasonCode, detail: att.detail });
      continue;
    }

    const repair = repairDhatuSurfaceHalant(
      item.form,
      item.baseKind,
      item.baseKind === 'DHATU' || item.baseKind === 'SANADYANTA_DHATU' ? att.normalizedBase : undefined,
      manifestDhatuRoots,
      item.pratyayaKind,
    );
    if (repair.ok === 0) {
      violations.push({
        form: item.form,
        reasonCode: repair.reasonCode,
        detail: `Failed halant/script gate (${repair.sutraRef}) on '${item.form}'.`,
      });
      continue;
    }
    if (repair.repaired) halantRepairsCount += 1;
    passedCount += 1;
  }

  return {
    ok: violations.length === 0 ? 1 : 0,
    checkedCount: candidates.length,
    passedCount,
    blockedCount: violations.length,
    halantRepairsCount,
    violations,
  };
}
