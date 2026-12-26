import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  KRDANTA_COLUMNS,
  auditDhatuEngine,
  auditKrdantaEngine,
  auditSubantaEngine,
  cleanToken,
  normalizeCell,
  normalizeSubantaCell,
  resolveParadigmForLinga,
  resolveSubantaAuditTarget,
  runAudit,
  stemEndingBucket,
  type AuditPaths,
} from '../auditPaniniEngines';

const RAMA_24_FORMS =
  'रामः;रामौ;रामाः;रामम्;रामौ;रामान्;रामेण;रामाभ्याम्;रामैः;रामाय;रामाभ्याम्;रामेभ्यः;रामाद्-रामात्;रामाभ्याम्;रामेभ्यः;रामस्य;रामयोः;रामाणाम्;रामे;रामयोः;रामेषु;हे राम;हे रामौ;हे रामाः';

const RAMA_S_24_FORMS =
  'रमा;रमे;रमाः;रमाम्;रमे;रमाः;रमया;रमाभ्याम्;रमाभिः;रमायै;रमाभ्याम्;रमाभ्यः;रमायाः;रमाभ्याम्;रमाभ्यः;रमायाः;रमयोः;रमाणाम्;रमायाम्;रमयोः;रमासु;हे रमे;हे रमे;हे रमाः';

const PHALA_24_FORMS =
  'फलम्;फले;फलानि;फलम्;फले;फलानि;फलेन;फलाभ्याम्;फलैः;फलाय;फलाभ्याम्;फलेभ्यः;फलाद्-फलात्;फलाभ्याम्;फलेभ्यः;फलस्य;फलयोः;फलानाम्;फले;फलयोः;फलेषु;हे फल;हे फले;हे फलानि';

const ASMAD_21_POPULATED_FORMS =
  'अहम्;आवाम्;वयम्;माम्;आवाम्;अस्मान्;मया;आवाभ्याम्;अस्माभिः;मह्यम्;आवाभ्याम्;अस्मभ्यम्;मत्;आवाभ्याम्;अस्मत्;मम;आवयोः;अस्माकम्;मयि;आवयोः;अस्मासु;;;';

const EMPTY_24_FORMS = ';'.repeat(23);

const MISMATCHED_24_FORMS = Array.from({ length: 24 }, () => 'अशुद्धम्').join(';');

const BHU_KRDANTA_ORACLE: Readonly<Record<string, string>> = {
  'ल्युट्': 'भवनम्',
  'अनीयर्': 'भवनीयः',
  'ण्वुल्': 'भावकः',
  'तुमुन्': 'भवितुम्',
  'तव्य': 'भवितव्यः',
  'तृच्': 'भविता',
  'क्त्वा': 'भूत्वा',
  'ल्यप्': 'प्रभूय',
  'क्तवतुँ': 'भूतवान्',
  'क्त': 'भूतः',
  'शतृँ': 'भवन्',
};

interface TempFallbackEntry {
  readonly w: string;
  readonly l: string;
  readonly f: string;
}

interface TempData2Entry {
  readonly word: string;
  readonly linga: string;
  readonly forms: string;
}

interface TempDhatuIndexEntry {
  readonly c: string;
  readonly dn: string;
  readonly g: string;
  readonly pada: string;
}

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'panini-audit-test-'));
  tempDirs.push(dir);
  return dir;
}

function writeJson(filePath: string, payload: unknown): string {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(payload), 'utf8');
  return filePath;
}

function makeMissingPaths(dir: string): AuditPaths {
  return {
    dhatuIndexPath: path.join(dir, 'missing-dhatu-index.json'),
    dhatuLatOraclePath: path.join(dir, 'missing-lat.json'),
    krdantaOraclePath: path.join(dir, 'missing-krut.json'),
    subantaPrimaryPath: path.join(dir, 'missing-data2.json'),
    subantaFallbackPath: path.join(dir, 'shabda-forms.json'),
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('scripts/auditPaniniEngines (M2 black-box suite)', () => {
  describe('1. Clean skip when src/ashtadhyayi_data/ oracle files are absent', () => {
    it('skips Dhātu laṭ and Kṛdanta audits cleanly with zero counts and no exceptions', () => {
      const dir = createTempDir();
      const missing = makeMissingPaths(dir);

      const dhatuRes = auditDhatuEngine({
        dhatuIndexPath: missing.dhatuIndexPath,
        dhatuLatOraclePath: missing.dhatuLatOraclePath,
      });
      expect(dhatuRes.skipped).toBe(true);
      expect(dhatuRes.testedRoots).toBe(0);
      expect(dhatuRes.latPrathamaEkaExact).toBe(0);
      expect(dhatuRes.latAccuracyPct).toBe(0);

      const krdantaRes = auditKrdantaEngine({
        dhatuIndexPath: missing.dhatuIndexPath,
        dhatuLatOraclePath: missing.dhatuLatOraclePath,
        krdantaOraclePath: missing.krdantaOraclePath,
      });
      expect(krdantaRes.skipped).toBe(true);
      expect(krdantaRes.totalOracleRoots).toBe(0);
      expect(krdantaRes.testedRoots).toBe(0);
      expect(krdantaRes.totalSlots).toBe(0);
      expect(krdantaRes.testedPairs).toBe(0);
      expect(krdantaRes.skippedSlots).toBe(0);
      expect(krdantaRes.exactPass).toBe(0);
      expect(krdantaRes.exactAccuracyPct).toBe(0);
    });

    it('skips Kṛdanta cleanly when dhatu-index.json is missing even if krdanta oracle exists', () => {
      const dir = createTempDir();
      const krdantaOraclePath = writeJson(path.join(dir, 'dhatuforms_krut.json'), {
        '01.0001': BHU_KRDANTA_ORACLE,
      });
      const res = auditKrdantaEngine({
        dhatuIndexPath: path.join(dir, 'missing-index.json'),
        dhatuLatOraclePath: path.join(dir, 'missing-lat.json'),
        krdantaOraclePath,
      });

      expect(res.skipped).toBe(true);
      expect(res.testedRoots).toBe(0);
      expect(res.totalSlots).toBe(0);
    });

    it('runs runAudit cleanly with missing Ashtadhyayi oracles and temp fallback without throwing', () => {
      const dir = createTempDir();
      const paths = makeMissingPaths(dir);
      writeJson(paths.subantaFallbackPath, {
        stems: [{ w: 'राम', l: 'P', f: RAMA_24_FORMS }],
        reverse: {},
      });

      const report = runAudit(paths);
      expect(report.dhatu.skipped).toBe(true);
      expect(report.dhatu.testedRoots).toBe(0);
      expect(report.krdanta.skipped).toBe(true);
      expect(report.krdanta.testedRoots).toBe(0);
      expect(report.krdanta.totalSlots).toBe(0);
      expect(report.summary.dhatuSkipped).toBe(true);
      expect(report.summary.krdantaSkipped).toBe(true);
    });
  });

  describe('2. shabda-forms.json fallback full 24-cell evaluation & no artifact mutation', () => {
    it('evaluates all fallback stems (> 300 without truncation), byLinga, and failure clusters', () => {
      const dir = createTempDir();
      const stems: TempFallbackEntry[] = [];
      for (let i = 0; i < 300; i += 1) {
        stems.push({ w: 'राम', l: 'P', f: RAMA_24_FORMS });
      }
      stems.push(
        { w: 'रमा', l: 'S', f: RAMA_S_24_FORMS },
        { w: 'रमा', l: 'S', f: RAMA_S_24_FORMS },
        { w: 'फल', l: 'N', f: PHALA_24_FORMS },
        { w: 'हरि', l: 'P', f: MISMATCHED_24_FORMS },
        { w: 'अस्मद्', l: 'A', f: ASMAD_21_POPULATED_FORMS },
      );

      const fallbackPath = writeJson(path.join(dir, 'shabda-forms.json'), {
        stems,
        reverse: {},
      });
      const missingPrimary = path.join(dir, 'missing-data2.json');

      const subanta = auditSubantaEngine({
        subantaPrimaryPath: missingPrimary,
        subantaFallbackPath: fallbackPath,
      });

      expect(subanta.fallbackUsed).toBe(true);
      expect(subanta.source).toContain('shabda-forms.json');
      expect(subanta.source).not.toContain('data2.json');
      expect(subanta.testedStems).toBe(305);
      expect(subanta.fullMatrix24Exact).toBe(303);
      expect(subanta.byLinga.P.tested).toBe(301);
      expect(subanta.byLinga.P.full24Pass).toBe(300);
      expect(subanta.byLinga.S.tested).toBe(2);
      expect(subanta.byLinga.S.full24Pass).toBe(2);
      expect(subanta.byLinga.N.tested).toBe(1);
      expect(subanta.byLinga.N.full24Pass).toBe(1);
      expect(subanta.byLinga.A.tested).toBe(1);
      expect(subanta.byLinga.A.full24Pass).toBe(0);
      expect(subanta.failureClusters.map((c) => c.cluster)).toEqual(
        expect.arrayContaining(['P:इ', 'A:अद्']),
      );
      expect(subanta.topFailureClusters.length).toBeGreaterThanOrEqual(2);
      expect(subanta.topFailureClusters.length).toBeLessThanOrEqual(10);
    });

    it('does not mutate repository report artifact when reportOutPath is omitted or null', () => {
      const dir = createTempDir();
      const paths = makeMissingPaths(dir);
      writeJson(paths.subantaFallbackPath, {
        stems: [
          { w: 'राम', l: 'P', f: RAMA_24_FORMS },
          { w: 'हरि', l: 'P', f: MISMATCHED_24_FORMS },
        ],
        reverse: {},
      });

      const repoArtifactPath = path.resolve(
        process.cwd(),
        'artifacts/panini-audit/rule_engine_gap_report.json',
      );
      const existedBefore = fs.existsSync(repoArtifactPath);
      const contentBefore = existedBefore ? fs.readFileSync(repoArtifactPath, 'utf8') : null;

      const reportOmitted = runAudit(paths);
      const reportNull = runAudit({ ...paths, reportOutPath: null });

      expect(reportOmitted.summary.subantaFallbackUsed).toBe(true);
      expect(reportOmitted.summary.subantaSource).toContain('shabda-forms.json');
      expect(reportNull.subanta.testedStems).toBe(2);

      const existedAfter = fs.existsSync(repoArtifactPath);
      expect(existedAfter).toBe(existedBefore);
      if (existedBefore && contentBefore !== null) {
        expect(fs.readFileSync(repoArtifactPath, 'utf8')).toBe(contentBefore);
      }

      const tempReportOut = path.join(dir, 'out', 'gap_report.json');
      runAudit({ ...paths, reportOutPath: tempReportOut });
      expect(fs.existsSync(tempReportOut)).toBe(true);
      const written = JSON.parse(fs.readFileSync(tempReportOut, 'utf8')) as {
        readonly summary: { readonly subantaFallbackUsed: boolean };
        readonly subanta: { readonly testedStems: number };
      };
      expect(written.summary.subantaFallbackUsed).toBe(true);
      expect(written.subanta.testedStems).toBe(2);
    });
  });

  describe('3. resolveParadigmForLinga & resolveSubantaAuditTarget for P, S, N, and A', () => {
    it.each<[string, string, string | undefined]>([
      ['राम', 'P', 'a_p'],
      ['हरि', 'P', 'i_p'],
      ['सर्व', 'P', 'sarva_p'],
      ['फल', 'N', 'a_n'],
      ['वारि', 'N', 'i_n'],
      ['मधु', 'N', 'u_n'],
      ['सर्व', 'N', 'sarva_n'],
      ['मनस्', 'N', 'as_n'],
      ['रमा', 'S', 'aa_s'],
      ['मति', 'S', 'i_s'],
      ['धेनु', 'S', 'u_s'],
      ['मातृ', 'S', 'r_s_matri'],
      ['नदी', 'S', 'ii_s'],
      ['वधू', 'S', 'uu_s'],
      ['सर्व', 'S', 'sarva_s'],
      ['अस्मद्', 'A', undefined],
    ])('resolveParadigmForLinga(%s, %s) -> %s', (stem, linga, expected) => {
      expect(resolveParadigmForLinga(stem, linga)).toBe(expected);
    });

    it('routes A with populatedCells > 0 to PARADIGM(undefined) and 0-cell A to AVYAYA_GUARD', () => {
      expect(resolveSubantaAuditTarget('राम', 'P', 24)).toEqual({
        mode: 'PARADIGM',
        paradigmId: 'a_p',
      });
      expect(resolveSubantaAuditTarget('रमा', 'S', 24)).toEqual({
        mode: 'PARADIGM',
        paradigmId: 'aa_s',
      });
      expect(resolveSubantaAuditTarget('फल', 'N', 24)).toEqual({
        mode: 'PARADIGM',
        paradigmId: 'a_n',
      });
      expect(resolveSubantaAuditTarget('अस्मद्', 'A', 21)).toEqual({
        mode: 'PARADIGM',
        paradigmId: undefined,
      });
      expect(resolveSubantaAuditTarget('च', 'A', 0)).toEqual({
        mode: 'AVYAYA_GUARD',
      });
    });

    it('passes 0-cell linga === A via AVYAYA_BLOCKS_INFLECTION without inflating prathamaEkaTested or totalCells', () => {
      const dir = createTempDir();
      const primaryPath = writeJson(path.join(dir, 'data2.json'), {
        name: 'test-avyaya',
        data: [{ word: 'च', linga: 'A', forms: EMPTY_24_FORMS }] satisfies TempData2Entry[],
      });

      const res = auditSubantaEngine({
        subantaPrimaryPath: primaryPath,
        subantaFallbackPath: path.join(dir, 'missing-fallback.json'),
      });

      expect(res.fallbackUsed).toBe(false);
      expect(res.testedStems).toBe(1);
      expect(res.fullMatrix24Exact).toBe(1);
      expect(res.byLinga.A.tested).toBe(1);
      expect(res.byLinga.A.full24Pass).toBe(1);
      expect(res.totalCells).toBe(0);
      expect(res.prathamaEkaTested).toBe(0);
      expect(res.byLinga.A.prathamaTested).toBe(0);
    });
  });

  describe('4. Unattested cell skipping & Kṛdanta slot accounting invariant', () => {
    it('skips empty and "-" cells in Subanta 24-cell and prathamaEkaTested denominators', () => {
      const dir = createTempDir();
      const cells = RAMA_24_FORMS.split(';');
      cells[0] = '';
      cells[1] = '-';
      const defectiveForms = cells.join(';');

      const primaryPath = writeJson(path.join(dir, 'data2.json'), {
        name: 'defective-number',
        data: [{ word: 'राम', linga: 'P', forms: defectiveForms }] satisfies TempData2Entry[],
      });

      const res = auditSubantaEngine({
        subantaPrimaryPath: primaryPath,
        subantaFallbackPath: path.join(dir, 'missing-fallback.json'),
      });

      expect(res.testedStems).toBe(1);
      expect(res.fullMatrix24Exact).toBe(1);
      expect(res.totalCells).toBe(22);
      expect(res.skippedCells).toBe(2);
      expect(res.cellExact).toBe(22);
      expect(res.prathamaEkaTested).toBe(0);
      expect(res.byLinga.P.prathamaTested).toBe(0);
    });

    it('skips "-", empty, "{}" rows, missing roots, and invalid ganas while enforcing totalSlots === testedPairs + skippedSlots === totalOracleRoots * 11', () => {
      const dir = createTempDir();
      const dhatuIndexPath = writeJson(path.join(dir, 'dhatu-index.json'), [
        { c: '01.0001', dn: 'भू', g: '01', pada: 'P' },
        { c: '01.0082', dn: 'श्रेकृ', g: '01', pada: 'A' },
        { c: '01.9998', dn: 'भू', g: '11', pada: 'P' },
      ] satisfies TempDhatuIndexEntry[]);

      const krdantaOraclePath = writeJson(path.join(dir, 'dhatuforms_krut.json'), {
        '01.0001': {
          ...BHU_KRDANTA_ORACLE,
          'क्त्वा': '-',
          'शतृँ': '',
        },
        '01.0082': {},
        '99.9999': BHU_KRDANTA_ORACLE,
        '01.9998': BHU_KRDANTA_ORACLE,
      });

      const res = auditKrdantaEngine({
        dhatuIndexPath,
        dhatuLatOraclePath: path.join(dir, 'missing-lat.json'),
        krdantaOraclePath,
      });

      expect(res.skipped).toBe(false);
      expect(res.totalOracleRoots).toBe(4);
      expect(res.testedRoots).toBe(1);
      expect(res.totalSlots).toBe(4 * KRDANTA_COLUMNS.length);
      expect(res.testedPairs).toBe(9);
      expect(res.skippedSlots).toBe(35);
      expect(res.totalSlots).toBe(res.testedPairs + res.skippedSlots);
      expect(res.exactPass).toBe(9);
      expect(res.exactAccuracyPct).toBe(100);
    });

    it('keeps "क्त" distinct from "क्तवतुँ" during column matching', () => {
      const dir = createTempDir();
      const dhatuIndexPath = writeJson(path.join(dir, 'dhatu-index.json'), [
        { c: '01.0001', dn: 'भू', g: '01', pada: 'P' },
      ] satisfies TempDhatuIndexEntry[]);
      const krdantaOraclePath = writeJson(path.join(dir, 'dhatuforms_krut.json'), {
        '01.0001': {
          'क्त': 'अशुद्धम्',
          'क्तवतुँ': 'भूतवान्',
        },
      });

      const res = auditKrdantaEngine({
        dhatuIndexPath,
        dhatuLatOraclePath: path.join(dir, 'missing-lat.json'),
        krdantaOraclePath,
      });

      expect(res.testedPairs).toBe(2);
      expect(res.skippedSlots).toBe(9);
      expect(res.exactPass).toBe(1);
      expect(res.failureClusters.map((c) => c.cluster)).toEqual(['क्त:G01']);
    });
  });

  describe('5. stemEndingBucket, token normalizers & pratyaya:Gxx cluster sorting', () => {
    it.each<[string, string]>([
      ['', '(empty)'],
      ['राम', 'अ'],
      ['रमा', 'आ'],
      ['हरि', 'इ'],
      ['नदी', 'ई'],
      ['गुरु', 'उ'],
      ['वधू', 'ऊ'],
      ['पितृ', 'ऋ'],
      ['वाच्', 'च्'],
      ['भिषज्', 'ज्'],
      ['सुहृद्', 'द्'],
      ['दिश्', 'श्'],
      ['द्विष्', 'ष्'],
      ['राजन्', 'अन्'],
      ['योगिन्', 'इन्'],
      ['मनस्', 'अस्'],
      ['हविस्', 'इस्'],
      ['धनुस्', 'उस्'],
      ['पचत्', 'अत्'],
      ['ददद्', 'अद्'],
    ])('stemEndingBucket(%s) -> %s', (stem, expectedBucket) => {
      expect(stemEndingBucket(stem)).toBe(expectedBucket);
    });

    it('cleans ZWJ/ZWNJ and splits variant cells while stripping "-" placeholders', () => {
      expect(cleanToken(' रा\u200dमः\u200c  ')).toBe('रामः');
      expect(normalizeSubantaCell('रामाद्-रामात् / - , ')).toEqual(['रामाद्', 'रामात्']);
      expect(normalizeCell('भवति / - , भवते')).toEqual(['भवति', 'भवते']);
      expect(normalizeCell('-')).toEqual([]);
    });

    it('sorts Kṛdanta pratyaya:Gxx failureClusters by fail desc then cluster asc and caps topFailureClusters at 10', () => {
      const dir = createTempDir();
      const dhatuIndexPath = writeJson(path.join(dir, 'dhatu-index.json'), [
        { c: '01.0001', dn: 'भू', g: '01', pada: 'P' },
        { c: '01.0002', dn: 'पठ्', g: '01', pada: 'P' },
        { c: '01.0003', dn: 'गम्', g: '01', pada: 'P' },
        { c: '02.0001', dn: 'या', g: '02', pada: 'P' },
        { c: '02.0002', dn: 'पा', g: '02', pada: 'P' },
      ] satisfies TempDhatuIndexEntry[]);

      const allWrongG01 = Object.fromEntries(
        KRDANTA_COLUMNS.map((col) => [col, 'अशुद्धम्']),
      );
      const twoWrongG02 = {
        'क्त': 'अशुद्धम्',
        'तुमुन्': 'अशुद्धम्',
      };

      const krdantaOraclePath = writeJson(path.join(dir, 'dhatuforms_krut.json'), {
        '01.0001': allWrongG01,
        '01.0002': allWrongG01,
        '01.0003': { ...allWrongG01, 'ल्युट्': 'गमनम्', 'तृच्': 'गन्ता' },
        '02.0001': twoWrongG02,
        '02.0002': twoWrongG02,
      });

      const res = auditKrdantaEngine({
        dhatuIndexPath,
        dhatuLatOraclePath: path.join(dir, 'missing-lat.json'),
        krdantaOraclePath,
      });

      expect(res.failureClusters.length).toBe(13);
      expect(res.topFailureClusters.length).toBe(10);

      for (let i = 0; i < res.failureClusters.length; i += 1) {
        const current = res.failureClusters[i];
        expect(current.fail).toBeGreaterThan(0);
        expect(current.samples.length).toBeGreaterThan(0);
        expect(current.samples.length).toBeLessThanOrEqual(3);
        expect(current.samples[0]?.expected).toBeDefined();
        expect(current.samples[0]?.predicted).toBeDefined();
        if (i > 0) {
          const prev = res.failureClusters[i - 1];
          const validOrder =
            prev.fail > current.fail ||
            (prev.fail === current.fail && prev.cluster.localeCompare(current.cluster) <= 0);
          expect(validOrder).toBe(true);
        }
      }

      expect(res.topFailureClusters).toEqual(res.failureClusters.slice(0, 10));
      const g02Clusters = res.failureClusters.filter((c) => c.cluster.endsWith(':G02'));
      expect(g02Clusters.map((c) => c.cluster)).toEqual(['क्त:G02', 'तुमुन्:G02']);
    });
  });
});
