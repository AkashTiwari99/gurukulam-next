import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyCorrectionFromIssueBody,
  applyCorrectionToFile,
  extractVerseIdFromIssue,
  parseShodhanIssueBody,
  validateAndResolveTargetPath,
} from '../../../../scripts/applyIssueCorrection';

const tempDirs: string[] = [];

function createTempRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurukulam_shodhan_test_'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('applyIssueCorrection', () => {
  it('parses structured SHODHAN_PAYLOAD markdown blocks accurately', () => {
    const issueBody = [
      '### पाठ-शोधन अनुरोध',
      'Corrected Anushtubh meter.',
      '',
      '<!-- SHODHAN_PAYLOAD_START -->',
      '```json',
      JSON.stringify(
        {
          verseId: 'RAM_k01_S001_V001',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          schemaKind: 'ramayana_sarga',
          textField: 'text',
          proposedText:
            'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥',
          reason: 'Normalized danda spacing',
        },
        null,
        2
      ),
      '```',
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    const payload = parseShodhanIssueBody(issueBody);
    expect(payload.verseId).toBe('RAM_k01_S001_V001');
    expect(payload.relativePath).toBe('ramayana/balakanda/sarga_1.json');
    expect(payload.textField).toBe('text');
  });

  it('rejects path traversal and disallowed target files', () => {
    const root = createTempRepo();
    const badPaths = [
      '../package.json',
      'ramayana/../../etc/passwd',
      '/etc/passwd',
      'ramayana/kandas_meta.json',
      'ramayana/balakanda/index.json',
      'scripts/evil.json',
      'shlok_mala/shlok_mala_1.js',
    ];

    for (const p of badPaths) {
      expect(() => validateAndResolveTargetPath(p, root)).toThrow();
    }

    expect(() =>
      validateAndResolveTargetPath('ramayana/balakanda/sarga_1.json', root)
    ).not.toThrow();
    expect(() =>
      validateAndResolveTargetPath('ramayana/mangala_shloka.json', root)
    ).not.toThrow();
    expect(() =>
      validateAndResolveTargetPath('shlok_mala/shlok_mala_4.json', root)
    ).not.toThrow();
  });

  it('validates proposedText with ShastraDrivenProsodyEngine and patches ONLY targeted verse preserving indentation', () => {
    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    fs.mkdirSync(sargaDir, { recursive: true });
    const sargaFile = path.join(sargaDir, 'sarga_1.json');

    const initialData = {
      kanda: 'balakanda',
      sarga: 1,
      verses: [
        {
          id: 'RAM_k01_S001_V001',
          type: 'shloka',
          number: '1.1.1',
          text: 'अपूर्ण श्लोकः ॥ 1.1.1 ॥',
        },
        {
          id: 'RAM_k01_S001_V002',
          type: 'shloka',
          number: '1.1.2',
          text: 'कोऽन्वस्मिन् साम्प्रतं लोके गुणवान् कश्च वीर्यवान् ।\nधर्मज्ञश्च कृतज्ञश्च सत्यवाक्यो दृढव्रतः ॥ 1.1.2 ॥',
        },
      ],
    };
    fs.writeFileSync(sargaFile, JSON.stringify(initialData, null, 4) + '\n', 'utf8');

    const correctedText =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';

    const issueBody = `<!-- SHODHAN_PAYLOAD_START -->\n\`\`\`json\n${JSON.stringify({
      verseId: 'RAM_k01_S001_V001',
      relativePath: 'ramayana/balakanda/sarga_1.json',
      textField: 'text',
      proposedText: correctedText,
    })}\n\`\`\`\n<!-- SHODHAN_PAYLOAD_END -->`;

    const res = applyCorrectionFromIssueBody(issueBody, root);
    expect(res.verseId).toBe('RAM_k01_S001_V001');
    expect(res.validationReport.isValid).toBe(true);

    const updatedRaw = fs.readFileSync(sargaFile, 'utf8');
    // Preserves 4-space indentation & trailing newline & unescaped UTF-8 Devanagari
    expect(updatedRaw).toContain('\n    "verses": [\n');
    expect(updatedRaw.endsWith('\n')).toBe(true);
    expect(updatedRaw).toContain('तपःस्वाध्यायनिरतं');

    const parsed = JSON.parse(updatedRaw) as typeof initialData;
    expect(parsed.verses[0].text).toBe(correctedText);
    // Sibling verse untouched
    expect(parsed.verses[1].text).toBe(initialData.verses[1].text);
  });

  it('patches shlok_mala "sanskrit" field and rejects prosodically invalid proposals', () => {
    const root = createTempRepo();
    const smDir = path.join(root, 'content', 'shlok_mala');
    fs.mkdirSync(smDir, { recursive: true });
    const smFile = path.join(smDir, 'shlok_mala_1.json');

    const initialSm = {
      malaNumber: 1,
      shlokas: [
        {
          id: 'SH_S1',
          badge: 'श्लोक 1',
          sanskrit: 'त्रुटितः पाठः',
        },
      ],
    };
    fs.writeFileSync(smFile, JSON.stringify(initialSm, null, 2), 'utf8');

    const invalidIssueBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      verseId: 'SH_S1',
      relativePath: 'shlok_mala/shlok_mala_1.json',
      textField: 'sanskrit',
      proposedText: 'अपूर्णम्',
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;

    expect(() => applyCorrectionFromIssueBody(invalidIssueBody, root)).toThrow(
      /Prosody validation failed/
    );
    // File must remain unmodified on validation failure
    expect(JSON.parse(fs.readFileSync(smFile, 'utf8')).shlokas[0].sanskrit).toBe('त्रुटितः पाठः');

    const validSanskrit =
      'मानिषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः ।\nयत्क्रौंचमिथुनादेकमवधीः काममोहितम् ॥ 1 ॥';
    const validIssueBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      verseId: 'SH_S1',
      relativePath: 'shlok_mala/shlok_mala_1.json',
      textField: 'sanskrit',
      proposedText: validSanskrit,
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;

    const res = applyCorrectionFromIssueBody(validIssueBody, root);
    expect(res.status).toBe('APPLIED');
    expect(res.textField).toBe('sanskrit');
    expect(JSON.parse(fs.readFileSync(smFile, 'utf8')).shlokas[0].sanskrit).toBe(validSanskrit);
  });

  it('returns ALREADY_APPLIED without modifying file when repo already holds exact proposed text', () => {
    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    fs.mkdirSync(sargaDir, { recursive: true });
    const sargaFile = path.join(sargaDir, 'sarga_1.json');

    const alreadyValidText =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';
    const rawBefore =
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [
            {
              id: 'RAM_k01_S001_V001',
              type: 'shloka',
              number: '1.1.1',
              text: alreadyValidText,
            },
          ],
        },
        null,
        2
      ) + '\n';
    fs.writeFileSync(sargaFile, rawBefore, 'utf8');

    const res = applyCorrectionToFile(
      {
        verseId: 'RAM_k01_S001_V001',
        relativePath: 'ramayana/balakanda/sarga_1.json',
        textField: 'text',
        proposedText: `  ${alreadyValidText}  `,
      },
      root
    );

    expect(res.status).toBe('ALREADY_APPLIED');
    expect(res.verseId).toBe('RAM_k01_S001_V001');
    expect(fs.readFileSync(sargaFile, 'utf8')).toBe(rawBefore);
  });

  it('returns STALE_CONFLICT without overwriting when repo verse is already fixed to a different valid verse', () => {
    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    fs.mkdirSync(sargaDir, { recursive: true });
    const sargaFile = path.join(sargaDir, 'sarga_1.json');

    const firstScholarFix =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';
    const secondScholarFix =
      'कोऽन्वस्मिन् साम्प्रतं लोके गुणवान् कश्च वीर्यवान् ।\nधर्मज्ञश्च कृतज्ञश्च सत्यवाक्यो दृढव्रतः ॥ 1.1.1 ॥';

    const rawBefore =
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [
            {
              id: 'RAM_k01_S001_V001',
              type: 'shloka',
              number: '1.1.1',
              text: firstScholarFix,
            },
          ],
        },
        null,
        2
      ) + '\n';
    fs.writeFileSync(sargaFile, rawBefore, 'utf8');

    const res = applyCorrectionToFile(
      {
        verseId: 'RAM_k01_S001_V001',
        relativePath: 'ramayana/balakanda/sarga_1.json',
        textField: 'text',
        proposedText: secondScholarFix,
      },
      root
    );

    expect(res.status).toBe('STALE_CONFLICT');
    expect(res.currentText).toBe(firstScholarFix);
    expect(fs.readFileSync(sargaFile, 'utf8')).toBe(rawBefore);
  });

  it('returns STALE_CONFLICT when payload originalText mismatches current repo text', () => {
    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    fs.mkdirSync(sargaDir, { recursive: true });
    const sargaFile = path.join(sargaDir, 'sarga_1.json');

    const currentRepoText = 'अद्यतन अशुद्ध पाठः ॥ 1.1.1 ॥';
    const rawBefore =
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [
            {
              id: 'RAM_k01_S001_V001',
              type: 'shloka',
              number: '1.1.1',
              text: currentRepoText,
            },
          ],
        },
        null,
        2
      ) + '\n';
    fs.writeFileSync(sargaFile, rawBefore, 'utf8');

    const res = applyCorrectionToFile(
      {
        verseId: 'RAM_k01_S001_V001',
        relativePath: 'ramayana/balakanda/sarga_1.json',
        textField: 'text',
        originalText: 'पुरातन अशुद्ध पाठः ॥ 1.1.1 ॥',
        proposedText:
          'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥',
      },
      root
    );

    expect(res.status).toBe('STALE_CONFLICT');
    expect(res.currentText).toBe(currentRepoText);
    expect(fs.readFileSync(sargaFile, 'utf8')).toBe(rawBefore);
  });

  it('extractVerseIdFromIssue parses SHODHAN_PAYLOAD and [पाठ-शोधन] title fallbacks cleanly', () => {
    const bodyWithPayload = [
      '### सुधार अनुरोध',
      '<!-- SHODHAN_PAYLOAD_START -->',
      '```json',
      JSON.stringify({ verseId: 'RAM_k03_S014_V001', other: true }),
      '```',
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    expect(extractVerseIdFromIssue(bodyWithPayload, 'अन्य शीर्षक')).toBe('RAM_k03_S014_V001');
    expect(extractVerseIdFromIssue('कोई पेलोड नहीं', '[पाठ-शोधन] RAM_k03_S014_V003 (3.14.3)')).toBe(
      'RAM_k03_S014_V003'
    );
    expect(extractVerseIdFromIssue('plain text', 'plain title')).toBeNull();
  });
});
