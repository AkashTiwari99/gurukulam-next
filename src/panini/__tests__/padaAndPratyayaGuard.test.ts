import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ShastraGrammarEngine } from '@/lib/grammar/ShastraGrammarEngine';
import { composeDevanagari } from '@/lib/grammar/sandhiAutoSuggester';
import {
  auditGeneratedFormsAgainstManifest,
  createPaninianMorpheme,
  normalizePaninianScript,
  repairDhatuSurfaceHalant,
  validateMorphologicalAttachment,
  validateSamjnaIsolation,
  validateVisheshanaAgreement,
} from '@/lib/panini/paniniCategoryGuards';
import { synthesizeDhatuParadigm } from '@/lib/panini/paniniDhatuEngine';
import { synthesizeSubantaParadigm } from '@/lib/panini/paniniSubantaEngine';

interface DhatuManifestFile {
  readonly raw_files_scanned: number;
  readonly stats: {
    readonly total_dhatu_entries: number;
    readonly unique_root_nfc_count: number;
    readonly nominal_pratipadika_count: number;
    readonly homograph_overlap_count: number;
  };
  readonly unique_root_nfc: ReadonlyArray<string>;
}

const MANIFEST_PATH = path.resolve(process.cwd(), 'artifacts', 'panini-audit', 'dhatu_manifest.json');

function loadManifestRootSet(): ReadonlySet<string> {
  const data = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as DhatuManifestFile;
  return new Set(data.unique_root_nfc);
}

describe('Pāṇinian Category Boundary, Manifest Grounding & Script Integrity Guards', () => {
  it('blocks attaching तुमुन् (3.3.10), अन्य कृत्, or तिङ् onto SUP / PRATIPADIKA (1.4.14)', () => {
    const manifestRoots = loadManifestRootSet();

    // Nominal stem + तुमुन् MUST return ok = 0
    const ramaTumun = validateMorphologicalAttachment({
      baseSurface: 'राम',
      baseKind: 'PRATIPADIKA',
      pratyayaKind: 'KRIT',
      pratyayaName: 'तुमुन्',
      manifestDhatuRoots: manifestRoots,
    });
    expect(ramaTumun.ok).toBe(0);
    expect(ramaTumun.reasonCode).toBe('SUP_PRATIPADIKA_FORBIDS_KRIT_TIN');

    // Inflected SUP form + तिङ् MUST return ok = 0
    const balakaTin = validateMorphologicalAttachment({
      baseSurface: 'बालकः',
      baseKind: 'SUP',
      pratyayaKind: 'TIN',
      pratyayaName: 'तिप्',
    });
    expect(balakaTin.ok).toBe(0);

    // Raw DHATU + SUP directly without KRIT MUST return ok = 0
    const dhatuSup = validateMorphologicalAttachment({
      baseSurface: 'पठ्',
      baseKind: 'DHATU',
      pratyayaKind: 'SUP',
      pratyayaName: 'सु',
      manifestDhatuRoots: manifestRoots,
    });
    expect(dhatuSup.ok).toBe(0);
    expect(dhatuSup.reasonCode).toBe('DHATU_REQUIRES_KRIT_BEFORE_SUP');

    // Avyaya blocks inflection
    const avyayaCheck = validateMorphologicalAttachment({
      baseSurface: 'सह',
      baseKind: 'AVYAYA',
      pratyayaKind: 'SUP',
      pratyayaName: 'सु',
    });
    expect(avyayaCheck.ok).toBe(0);

    // Valid DHATU + तुमुन् passes ok = 1
    const validTumun = validateMorphologicalAttachment({
      baseSurface: 'पठ्',
      baseKind: 'DHATU',
      pratyayaKind: 'KRIT',
      pratyayaName: 'तुमुन्',
      manifestDhatuRoots: manifestRoots,
    });
    expect(validTumun.ok).toBe(1);
  });

  it('keeps संज्ञा nodes separate from stems/vidhi and विशेषण agreement separate from suffixation', () => {
    const samjnaRejectStem = validateSamjnaIsolation(
      { entityKind: 'SAMJNA_CLASSIFICATION', tag: 'GHA', sanskritName: 'घ', sutraRef: '1.1.22' },
      'DERIVABLE_STEM',
    );
    expect(samjnaRejectStem.ok).toBe(0);

    const samjnaRejectVidhi = validateSamjnaIsolation(
      { entityKind: 'SAMJNA_CLASSIFICATION', tag: 'SARVADHATUKA', sanskritName: 'सर्वधातुक', sutraRef: '3.4.113' },
      'VIDHI',
    );
    expect(samjnaRejectVidhi.ok).toBe(0);

    const samjnaValid = validateSamjnaIsolation(
      { entityKind: 'SAMJNA_CLASSIFICATION', tag: 'PADA', sanskritName: 'पद', sutraRef: '1.4.14' },
      'SAMJNA',
    );
    expect(samjnaValid.ok).toBe(1);

    // विशेषणम्-विशेष्यम् agreement checks
    const validVisheshana = validateVisheshanaAgreement({
      modifierSurface: 'सुन्दरः',
      modifierKind: 'SUP',
      modifierLinga: 'P',
      modifierVibhakti: 1,
      modifierVacana: 1,
      headSurface: 'बालकः',
      headKind: 'SUP',
      headLinga: 'P',
      headVibhakti: 1,
      headVacana: 1,
    });
    expect(validVisheshana.ok).toBe(1);

    const mismatchVisheshana = validateVisheshanaAgreement({
      modifierSurface: 'सुन्दरी',
      modifierKind: 'SUP',
      modifierLinga: 'S',
      modifierVibhakti: 1,
      modifierVacana: 1,
      headSurface: 'बालकः',
      headKind: 'SUP',
      headLinga: 'P',
      headVibhakti: 1,
      headVacana: 1,
    });
    expect(mismatchVisheshana.ok).toBe(0);
    expect(mismatchVisheshana.reasonCode).toBe('VISHESHANA_AGREEMENT_MISMATCH');

    const rawDhatuModifier = validateVisheshanaAgreement({
      modifierSurface: 'पठ्',
      modifierKind: 'DHATU',
      modifierLinga: 'P',
      modifierVibhakti: 1,
      modifierVacana: 1,
      headSurface: 'बालकः',
      headKind: 'SUP',
      headLinga: 'P',
      headVibhakti: 1,
      headVacana: 1,
    });
    expect(rawDhatuModifier.ok).toBe(0);
  });

  it('enforces boundary guards directly inside synthesizeSubantaParadigm and synthesizeDhatuParadigm', () => {
    const manifestRoots = loadManifestRootSet();

    expect(() =>
      synthesizeSubantaParadigm('पठ्', 'a_p', {
        baseKind: 'DHATU',
        morpheme: createPaninianMorpheme({ surfaceNfc: 'पठ्', baseKind: 'DHATU' }),
        pratyayaKind: 'SUP',
      }),
    ).toThrow(/CATEGORY_BOUNDARY/);

    expect(() =>
      synthesizeDhatuParadigm('राम', '01', 'P', 'kartari', {
        baseKind: 'PRATIPADIKA',
        morpheme: createPaninianMorpheme({ surfaceNfc: 'राम', baseKind: 'PRATIPADIKA' }),
        pratyayaKind: 'KRIT',
        pratyayaName: 'तुमुन्',
      }),
    ).toThrow(/CATEGORY_BOUNDARY/);

    expect(() =>
      synthesizeDhatuParadigm('असत्कल्पितधातु', '01', 'P', 'kartari', {
        baseKind: 'DHATU',
        morpheme: createPaninianMorpheme({ surfaceNfc: 'असत्कल्पितधातु', baseKind: 'DHATU' }),
        manifestDhatuRoots: manifestRoots,
      }),
    ).toThrow(/CATEGORY_BOUNDARY/);

    const validPath = synthesizeDhatuParadigm('पठ्', '01', 'P', 'kartari', {
      baseKind: 'DHATU',
      morpheme: createPaninianMorpheme({ surfaceNfc: 'पठ्', baseKind: 'DHATU' }),
      manifestDhatuRoots: manifestRoots,
    });
    expect(validPath.krdantas.find((k) => k.pratyaya.startsWith('तुमुन्'))?.form).toBe('पठितुम्');

    // Canonical 6.1.64 roots (स्था, स्ना) and homographs (भा, इ, भू) are preserved cleanly in manifest
    for (const reqRoot of ['भा', 'पा', 'स्था', 'कृ', 'दा', 'इ', 'ई', 'भू']) {
      expect(manifestRoots.has(reqRoot), `Missing root ${reqRoot} in manifest`).toBe(true);
    }
    // Homograph 'भा' works as DHATU when tagged DHATU, and rejects PRATIPADIKA + तुमुन् when tagged PRATIPADIKA
    const bhaDhatu = synthesizeDhatuParadigm('भा', '02', 'P', 'kartari', {
      baseKind: 'DHATU',
      morpheme: createPaninianMorpheme({ surfaceNfc: 'भा', baseKind: 'DHATU' }),
      manifestDhatuRoots: manifestRoots,
    });
    expect(bhaDhatu.lakaras[0].rows[0][0].surface).toBe('भाति');
    expect(() =>
      synthesizeDhatuParadigm('भा', '02', 'P', 'kartari', {
        baseKind: 'DHATU',
        morpheme: createPaninianMorpheme({ surfaceNfc: 'भा', baseKind: 'PRATIPADIKA' }),
      }),
    ).toThrow(/CATEGORY_BOUNDARY/);
  });

  it('strips ZWJ/ZWNJ, enforces NFC, and repairs भवितुम->भवितुम् & खेलतुम->खेलतुम् only on valid DHATU', () => {
    const norm = normalizePaninianScript('भ\u200Dवितु\u200Cम्');
    expect(norm.hadZeroWidthJoiners).toBe(true);
    expect(norm.text).toBe('भवितुम्');
    expect(composeDevanagari(['भ', 'अ', 'व', 'इ', 'त', 'उ', 'म'])).toBe('भवितुम्');

    const manifestRoots = loadManifestRootSet();

    const repairBhavitum = repairDhatuSurfaceHalant(
      'भवितुम',
      createPaninianMorpheme({ surfaceNfc: 'भू', baseKind: 'DHATU' }),
      'भू',
      manifestRoots,
    );
    expect(repairBhavitum.ok).toBe(1);
    expect(repairBhavitum.repaired).toBe(true);
    expect(repairBhavitum.surface).toBe('भवितुम्');

    const repairKhelatum = repairDhatuSurfaceHalant(
      'खेलतुम',
      createPaninianMorpheme({ surfaceNfc: 'खेल्', baseKind: 'DHATU' }),
      'खेल्',
      manifestRoots,
    );
    expect(repairKhelatum.ok).toBe(1);
    expect(repairKhelatum.repaired).toBe(true);
    expect(repairKhelatum.surface).toBe('खेलतुम्');

    // Never allow nominal SUP to disguise a fake तुमन् form
    const rejectSupTumun = repairDhatuSurfaceHalant(
      'रामतुम',
      createPaninianMorpheme({ surfaceNfc: 'राम', baseKind: 'PRATIPADIKA' }),
      'राम',
      manifestRoots,
    );
    expect(rejectSupTumun.ok).toBe(0);
    expect(rejectSupTumun.reasonCode).toBe('SUP_PRATIPADIKA_FORBIDS_KRIT_TIN');
  });

  it('audits generated batch forms against dhatu_manifest and preserves ShastraGrammarEngine guards', () => {
    const manifestRoots = loadManifestRootSet();
    const audit = auditGeneratedFormsAgainstManifest(
      [
        {
          form: 'भवति',
          baseSurface: 'भू',
          baseKind: 'DHATU',
          pratyayaKind: 'TIN',
          pratyayaName: 'लट्',
          category: 'TIN',
        },
        {
          form: 'भवितुम',
          baseSurface: 'भू',
          baseKind: 'DHATU',
          pratyayaKind: 'KRIT',
          pratyayaName: 'तुमुन्',
          category: 'KRIT',
        },
        {
          form: 'रामतुम्',
          baseSurface: 'राम',
          baseKind: 'PRATIPADIKA',
          pratyayaKind: 'KRIT',
          pratyayaName: 'तुमुन्',
          category: 'KRIT',
        },
      ],
      manifestRoots,
    );
    expect(audit.ok).toBe(0);
    expect(audit.passedCount).toBe(2);
    expect(audit.blockedCount).toBe(1);
    expect(audit.halantRepairsCount).toBe(1);

    const engine = new ShastraGrammarEngine();
    // Preserves a-ending upasarga hiatus guard (प्र + ऋच्छति -> no bogus error on clean verse)
    const cleanAudit = engine.auditVerse('test-tumun', 'सः ग्रन्थं भवितुम\u200D इच्छति');
    expect(cleanAudit.defects.some((d) => d.ruleId === 'ORTHOGRAPHY_ZWJ_ARTIFACT')).toBe(true);
    expect(cleanAudit.defects.some((d) => d.ruleId === 'MORPH_HALANT_TUMUN' && d.suggestedText === 'भवितुम्')).toBe(true);
  });
});
