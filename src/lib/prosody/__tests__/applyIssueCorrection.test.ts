import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyCorrectionFromIssueBody,
  applyCorrectionsFromIssueBody,
  applyCorrectionToFile,
  extractVerseIdFromIssue,
  extractVerseIdsFromIssue,
  parseShodhanIssueBody,
  parseShodhanIssueItems,
  validateAndResolveTargetPath,
} from '../../../../scripts/applyIssueCorrection';
import {
  parseShodhanPayloadBlock,
  SHODHAN_BULK_SCHEMA_VERSION,
} from '../shodhanTypes';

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

  it('applies standalone vyakarana fixes on prosodically valid verses when originalText matches', () => {
    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    fs.mkdirSync(sargaDir, { recursive: true });
    const sargaFile = path.join(sargaDir, 'sarga_1.json');

    const initialValidVerse =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';
    const grammarUpdatedVerse =
      'कोऽन्वस्मिन् साम्प्रतं लोके गुणवान् कश्च वीर्यवान् ।\nधर्मज्ञश्च कृतज्ञश्च सत्यवाक्यो दृढव्रतः ॥ 1.1.1 ॥';

    fs.writeFileSync(
      sargaFile,
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [
            {
              id: 'RAM_k01_S001_V001',
              type: 'shloka',
              number: '1.1.1',
              text: initialValidVerse,
            },
          ],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    const issueBody = `<!-- SHODHAN_PAYLOAD_START -->\n\`\`\`json\n${JSON.stringify({
      verseId: 'RAM_k01_S001_V001',
      relativePath: 'ramayana/balakanda/sarga_1.json',
      schemaKind: 'ramayana_sarga',
      textField: 'text',
      originalText: initialValidVerse,
      proposedText: grammarUpdatedVerse,
      vyakaranaRuleIds: ['HAL_SHCHUTVA'],
    })}\n\`\`\`\n<!-- SHODHAN_PAYLOAD_END -->`;

    const res = applyCorrectionFromIssueBody(issueBody, root);
    expect(res.status).toBe('APPLIED');
    expect(JSON.parse(fs.readFileSync(sargaFile, 'utf8')).verses[0].text).toBe(
      grammarUpdatedVerse
    );
  });

  it('validates v2 bulk-shodhan payloads and rejects unsupported schemaVersion or malformed envelopes', () => {
    const validBulkBody = [
      '### समूह पाठ-शोधन अनुरोध',
      '<!-- SHODHAN_PAYLOAD_START -->',
      '```json',
      JSON.stringify({
        schemaVersion: SHODHAN_BULK_SCHEMA_VERSION,
        kind: 'bulk-shodhan',
        submittedAt: '2026-12-06T00:00:00Z',
        items: [
          {
            verseId: 'RAM_k01_S001_V001',
            relativePath: 'ramayana/balakanda/sarga_1.json',
            schemaKind: 'ramayana_sarga',
            textField: 'text',
            originalText: 'अपूर्ण श्लोकः ॥ 1.1.1 ॥',
            proposedText:
              'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥',
          },
          {
            verseId: 'SH_S1',
            relativePath: 'shlok_mala/shlok_mala_1.json',
            schemaKind: 'shlok_mala',
            textField: 'sanskrit',
            originalText: 'त्रुटितः पाठः',
            proposedText:
              'मानिषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः ।\nयत्क्रौंचमिथुनादेकमवधीः काममोहितम् ॥ 1 ॥',
          },
        ],
      }),
      '```',
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    const parsedBulk = parseShodhanIssueItems(validBulkBody);
    expect(parsedBulk.ok).toBe(true);
    if (parsedBulk.ok) {
      expect(parsedBulk.kind).toBe('bulk');
      expect(parsedBulk.schemaVersion).toBe(2);
      expect(parsedBulk.items).toHaveLength(2);
      expect(parsedBulk.items.every((entry) => entry.ok)).toBe(true);
    }
    expect(extractVerseIdsFromIssue(validBulkBody, '')).toEqual(['RAM_k01_S001_V001', 'SH_S1']);

    // Unsupported schemaVersion
    const badVersionBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      schemaVersion: 3,
      kind: 'bulk-shodhan',
      items: [],
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;
    const badVersionRes = parseShodhanPayloadBlock(badVersionBody);
    expect(badVersionRes.ok).toBe(false);
    if (!badVersionRes.ok) {
      expect(badVersionRes.errorCode).toBe('SCHEMA_ERROR');
      expect(badVersionRes.message).toMatch(/Unsupported schemaVersion/i);
    }

    // Wrong kind in bulk envelope
    const badKindBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      schemaVersion: 2,
      kind: 'wrong-kind',
      items: [{ verseId: 'A' }],
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;
    const badKindRes = parseShodhanIssueItems(badKindBody);
    expect(badKindRes.ok).toBe(false);
    if (!badKindRes.ok) {
      expect(badKindRes.errorCode).toBe('SCHEMA_ERROR');
    }

    // Empty items array
    const emptyItemsBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      schemaVersion: 2,
      kind: 'bulk-shodhan',
      items: [],
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;
    const emptyItemsRes = parseShodhanIssueItems(emptyItemsBody);
    expect(emptyItemsRes.ok).toBe(false);
    if (!emptyItemsRes.ok) {
      expect(emptyItemsRes.errorCode).toBe('SCHEMA_ERROR');
    }
  });

  it('isolates per-item validation, stale-conflict, and prosody failures without dropping valid siblings', () => {
    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    const smDir = path.join(root, 'content', 'shlok_mala');
    fs.mkdirSync(sargaDir, { recursive: true });
    fs.mkdirSync(smDir, { recursive: true });

    const sargaFile = path.join(sargaDir, 'sarga_1.json');
    const smFile = path.join(smDir, 'shlok_mala_1.json');

    const brokenV1 = 'अपूर्ण श्लोकः ॥ 1.1.1 ॥';
    const currentV2 = 'वर्तमान अशुद्ध पाठः ॥ 1.1.2 ॥';
    const validV1Fix =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';
    const validV2Fix =
      'कोऽन्वस्मिन् साम्प्रतं लोके गुणवान् कश्च वीर्यवान् ।\nधर्मज्ञश्च कृतज्ञश्च सत्यवाक्यो दृढव्रतः ॥ 1.1.2 ॥';
    const validSmFix =
      'मानिषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः ।\nयत्क्रौंचमिथुनादेकमवधीः काममोहितम् ॥ 1 ॥';

    fs.writeFileSync(
      sargaFile,
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [
            { id: 'RAM_k01_S001_V001', type: 'shloka', number: '1.1.1', text: brokenV1 },
            { id: 'RAM_k01_S001_V002', type: 'shloka', number: '1.1.2', text: currentV2 },
            { id: 'RAM_k01_S001_V003', type: 'shloka', number: '1.1.3', text: 'अशुद्ध तृतीयः ॥ 1.1.3 ॥' },
          ],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    fs.writeFileSync(
      smFile,
      JSON.stringify(
        {
          malaNumber: 1,
          shlokas: [{ id: 'SH_S1', badge: 'श्लोक 1', sanskrit: 'त्रुटितः पाठः' }],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    const bulkIssueBody = `<!-- SHODHAN_PAYLOAD_START -->\n\`\`\`json\n${JSON.stringify({
      schemaVersion: 2,
      kind: 'bulk-shodhan',
      items: [
        // 1. Valid Ramayana item -> APPLIED
        {
          verseId: 'RAM_k01_S001_V001',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          schemaKind: 'ramayana_sarga',
          textField: 'text',
          originalText: brokenV1,
          proposedText: validV1Fix,
        },
        // 2. Stale originalText -> STALE_CONFLICT
        {
          verseId: 'RAM_k01_S001_V002',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          schemaKind: 'ramayana_sarga',
          textField: 'text',
          originalText: 'पुरातन भिन्न पाठः ॥ 1.1.2 ॥',
          proposedText: validV2Fix,
        },
        // 3. Invalid prosody -> FAILED (PROSODY_ERROR)
        {
          verseId: 'RAM_k01_S001_V003',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          schemaKind: 'ramayana_sarga',
          textField: 'text',
          originalText: 'अशुद्ध तृतीयः ॥ 1.1.3 ॥',
          proposedText: 'अपूर्णम्',
        },
        // 4. Missing originalText (v2 required) -> FAILED (VALIDATION_ERROR)
        {
          verseId: 'RAM_k01_S001_V004',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          textField: 'text',
          proposedText: validV2Fix,
        },
        // 5. Path traversal item -> FAILED (VALIDATION_ERROR)
        {
          verseId: 'RAM_EVIL',
          relativePath: '../package.json',
          textField: 'text',
          originalText: 'x',
          proposedText: validV2Fix,
        },
        // 6. Valid sibling shlok_mala item -> APPLIED
        {
          verseId: 'SH_S1',
          relativePath: 'shlok_mala/shlok_mala_1.json',
          schemaKind: 'shlok_mala',
          textField: 'sanskrit',
          originalText: 'त्रुटितः पाठः',
          proposedText: validSmFix,
        },
      ],
    })}\n\`\`\`\n<!-- SHODHAN_PAYLOAD_END -->`;

    const report = applyCorrectionsFromIssueBody(bulkIssueBody, root);
    expect(report.kind).toBe('bulk');
    expect(report.overallStatus).toBe('PARTIAL_APPLIED');
    expect(report.totalItems).toBe(6);
    expect(report.appliedCount).toBe(2);
    expect(report.alreadyAppliedCount).toBe(0);
    expect(report.staleConflictCount).toBe(1);
    expect(report.failedCount).toBe(3);
    expect(report.modifiedFiles).toEqual([
      'ramayana/balakanda/sarga_1.json',
      'shlok_mala/shlok_mala_1.json',
    ]);

    expect(report.results.map((r) => [r.verseId, r.status])).toEqual([
      ['RAM_k01_S001_V001', 'APPLIED'],
      ['RAM_k01_S001_V002', 'STALE_CONFLICT'],
      ['RAM_k01_S001_V003', 'FAILED'],
      ['RAM_k01_S001_V004', 'FAILED'],
      ['RAM_EVIL', 'FAILED'],
      ['SH_S1', 'APPLIED'],
    ]);
    expect(report.results[2]?.errorCode).toBe('PROSODY_ERROR');
    expect(report.results[3]?.errorCode).toBe('VALIDATION_ERROR');
    expect(report.results[4]?.errorCode).toBe('VALIDATION_ERROR');

    // Valid siblings written, stale/failed sibling untouched
    const updatedSarga = JSON.parse(fs.readFileSync(sargaFile, 'utf8')) as {
      verses: Array<{ id: string; text: string }>;
    };
    expect(updatedSarga.verses[0].text).toBe(validV1Fix);
    expect(updatedSarga.verses[1].text).toBe(currentV2);
    expect(updatedSarga.verses[2].text).toBe('अशुद्ध तृतीयः ॥ 1.1.3 ॥');

    const updatedSm = JSON.parse(fs.readFileSync(smFile, 'utf8')) as {
      shlokas: Array<{ id: string; sanskrit: string }>;
    };
    expect(updatedSm.shlokas[0].sanskrit).toBe(validSmFix);
  });

  it('blocks Windows drive prefixes, backslashes, NUL bytes, symlink targets, and symlink ancestors escaping content', () => {
    const root = createTempRepo();
    const contentRoot = path.join(root, 'content');
    const ramayanaDir = path.join(contentRoot, 'ramayana');
    const balakandaDir = path.join(ramayanaDir, 'balakanda');
    const outsideDir = path.join(root, 'outside');
    fs.mkdirSync(balakandaDir, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });

    const outsideFile = path.join(outsideDir, 'secret.json');
    fs.writeFileSync(outsideFile, '{}', 'utf8');

    const traversalInputs = [
      '',
      '../content/ramayana/balakanda/sarga_1.json',
      './ramayana/balakanda/sarga_1.json',
      'C:\\ramayana\\balakanda\\sarga_1.json',
      'C:/ramayana/balakanda/sarga_1.json',
      'ramayana\\balakanda\\sarga_1.json',
      'ramayana/balakanda/sarga_1.json\0.json',
    ];
    for (const bad of traversalInputs) {
      expect(() => validateAndResolveTargetPath(bad, root)).toThrow();
    }

    // 1. Symlink target escaping content root
    const symlinkTarget = path.join(balakandaDir, 'sarga_1.json');
    fs.symlinkSync(outsideFile, symlinkTarget);
    expect(() =>
      validateAndResolveTargetPath('ramayana/balakanda/sarga_1.json', root)
    ).toThrow(/Symlink escapes content root/);
    fs.unlinkSync(symlinkTarget);

    // 2. Dangling symlink at target path
    fs.symlinkSync(path.join(outsideDir, 'nonexistent.json'), symlinkTarget);
    expect(() =>
      validateAndResolveTargetPath('ramayana/balakanda/sarga_1.json', root)
    ).toThrow(/Dangling symlink disallowed/);
    fs.unlinkSync(symlinkTarget);

    // 3. Symlink ancestor directory escaping content root (even when leaf file does not exist)
    const ayodhyaSymlink = path.join(ramayanaDir, 'ayodhyakanda');
    fs.symlinkSync(outsideDir, ayodhyaSymlink);
    expect(() =>
      validateAndResolveTargetPath('ramayana/ayodhyakanda/sarga_99.json', root)
    ).toThrow(/Symlink ancestor escapes content root/);
    fs.unlinkSync(ayodhyaSymlink);

    // 4. Internal content/ symlink pointing to a disallowed file inside content/ (kandas_meta.json)
    const kandasMeta = path.join(ramayanaDir, 'kandas_meta.json');
    fs.writeFileSync(kandasMeta, '{}', 'utf8');
    fs.symlinkSync('../../ramayana/kandas_meta.json', symlinkTarget);
    expect(() =>
      validateAndResolveTargetPath('ramayana/balakanda/sarga_1.json', root)
    ).toThrow(/Symlinks are disallowed|Resolved target violates content allowlist/);
    fs.unlinkSync(symlinkTarget);

    fs.symlinkSync('../kandas_meta.json', symlinkTarget);
    expect(() =>
      validateAndResolveTargetPath('ramayana/balakanda/sarga_1.json', root)
    ).toThrow(/Symlinks are disallowed|Resolved target violates content allowlist/);
    fs.unlinkSync(symlinkTarget);

    // 5. Internal content/ symlink pointing to another allowed file (sarga_2.json) is also rejected
    const sarga2 = path.join(balakandaDir, 'sarga_2.json');
    fs.writeFileSync(sarga2, '{}', 'utf8');
    fs.symlinkSync('sarga_2.json', symlinkTarget);
    expect(() =>
      validateAndResolveTargetPath('ramayana/balakanda/sarga_1.json', root)
    ).toThrow(/Symlinks are disallowed|Resolved target violates content allowlist/);
    fs.unlinkSync(symlinkTarget);

    // 6. Internal content/ directory symlink (content/ramayana/ayodhyakanda -> balakanda)
    fs.symlinkSync('balakanda', ayodhyaSymlink);
    expect(() =>
      validateAndResolveTargetPath('ramayana/ayodhyakanda/sarga_2.json', root)
    ).toThrow(/Symlinks are disallowed|Symlink ancestor disallowed|Resolved target violates content allowlist/);
    expect(() =>
      validateAndResolveTargetPath('ramayana/ayodhyakanda/sarga_99.json', root)
    ).toThrow(/Symlink ancestor disallowed/);
  });

  it('treats Unicode NFC and NFD equivalents identically for ALREADY_APPLIED and originalText stale-edit guard', () => {
    const root = createTempRepo();
    const smDir = path.join(root, 'content', 'shlok_mala');
    fs.mkdirSync(smDir, { recursive: true });
    const smFile = path.join(smDir, 'shlok_mala_1.json');

    const brokenNfc = 'अशुद्ध \u0958पाठः'; // '\u0958' = क़ (NFC)
    const brokenNfd = brokenNfc.normalize('NFD'); // '\u0915\u093C' (NFD)
    expect(brokenNfc).not.toBe(brokenNfd);

    const validNfc =
      'मानिषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः ।\nयत्क्रौ\u0958मिथुनादेकमवधीः काममोहितम् ॥ 1 ॥';
    const validNfd = validNfc.normalize('NFD');
    expect(validNfc).not.toBe(validNfd);

    fs.writeFileSync(
      smFile,
      JSON.stringify(
        {
          malaNumber: 1,
          shlokas: [{ id: 'SH_S1', badge: 'श्लोक 1', sanskrit: brokenNfc }],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    // NFD originalText matches NFC repo text -> APPLIED
    const applyRes = applyCorrectionToFile(
      {
        verseId: 'SH_S1',
        relativePath: 'shlok_mala/shlok_mala_1.json',
        textField: 'sanskrit',
        originalText: `  ${brokenNfd}  `,
        proposedText: validNfc,
      },
      root
    );
    expect(applyRes.status).toBe('APPLIED');

    // NFD proposedText matches NFC applied text -> ALREADY_APPLIED
    const alreadyRes = applyCorrectionToFile(
      {
        verseId: 'SH_S1',
        relativePath: 'shlok_mala/shlok_mala_1.json',
        textField: 'sanskrit',
        originalText: brokenNfd,
        proposedText: validNfd,
      },
      root
    );
    expect(alreadyRes.status).toBe('ALREADY_APPLIED');

    // Divergent originalText -> STALE_CONFLICT
    const staleRes = applyCorrectionToFile(
      {
        verseId: 'SH_S1',
        relativePath: 'shlok_mala/shlok_mala_1.json',
        textField: 'sanskrit',
        originalText: 'भिन्न पाठः',
        proposedText:
          'मानिषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः ।\nयत्क्रौंचमिथुनादेकमवधीः काममोहितम् ॥ 1 ॥',
      },
      root
    );
    expect(staleRes.status).toBe('STALE_CONFLICT');
  });

  it('CLI reads ISSUE_BODY_FILE, writes REPORT_JSON_PATH and GITHUB_OUTPUT, and exits 0 on APPLIED/PARTIAL_APPLIED/ALREADY_APPLIED and 1 on FAILED', () => {
    const repoCwd = process.cwd();
    const tsxBin = path.resolve(repoCwd, 'node_modules', '.bin', 'tsx');
    const scriptPath = path.resolve(repoCwd, 'scripts', 'applyIssueCorrection.ts');

    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    fs.mkdirSync(sargaDir, { recursive: true });
    const sargaFile = path.join(sargaDir, 'sarga_1.json');

    const brokenV1 = 'अपूर्ण श्लोकः ॥ 1.1.1 ॥';
    const validV1 =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';
    const validV2 =
      'कोऽन्वस्मिन् साम्प्रतं लोके गुणवान् कश्च वीर्यवान् ।\nधर्मज्ञश्च कृतज्ञश्च सत्यवाक्यो दृढव्रतः ॥ 1.1.2 ॥';

    fs.writeFileSync(
      sargaFile,
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [
            { id: 'RAM_k01_S001_V001', type: 'shloka', number: '1.1.1', text: brokenV1 },
            {
              id: 'RAM_k01_S001_V002',
              type: 'shloka',
              number: '1.1.2',
              text: 'अशुद्ध द्वितीयः ॥ 1.1.2 ॥',
            },
          ],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    const runCli = (name: string, issueBody: string) => {
      const bodyFile = path.join(root, `${name}_body.md`);
      const reportFile = path.join(root, 'reports', `${name}_report.json`);
      const ghOutputFile = path.join(root, `${name}_gh_output.txt`);
      fs.writeFileSync(bodyFile, issueBody, 'utf8');
      fs.writeFileSync(ghOutputFile, '', 'utf8');

      const proc = spawnSync(tsxBin, [scriptPath], {
        cwd: root,
        encoding: 'utf8',
        env: {
          ...process.env,
          ISSUE_BODY_FILE: bodyFile,
          REPORT_JSON_PATH: reportFile,
          GITHUB_OUTPUT: ghOutputFile,
        },
      });
      return {
        status: proc.status,
        stderr: proc.stderr,
        report: JSON.parse(fs.readFileSync(reportFile, 'utf8')) as {
          overallStatus: string;
          appliedCount: number;
          alreadyAppliedCount: number;
          failedCount: number;
          modifiedFiles: string[];
        },
        ghOutput: fs.readFileSync(ghOutputFile, 'utf8'),
      };
    };

    // 1. APPLIED -> exit 0
    const appliedBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      verseId: 'RAM_k01_S001_V001',
      relativePath: 'ramayana/balakanda/sarga_1.json',
      textField: 'text',
      originalText: brokenV1,
      proposedText: validV1,
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;
    const appliedRun = runCli('applied', appliedBody);
    expect(appliedRun.status).toBe(0);
    expect(appliedRun.report.overallStatus).toBe('APPLIED');
    expect(appliedRun.report.appliedCount).toBe(1);
    expect(appliedRun.ghOutput).toContain('patch_status=APPLIED');
    expect(appliedRun.ghOutput).toContain('verse_ids=RAM_k01_S001_V001');

    // 2. ALREADY_APPLIED -> exit 0
    const alreadyRun = runCli('already', appliedBody);
    expect(alreadyRun.status).toBe(0);
    expect(alreadyRun.report.overallStatus).toBe('ALREADY_APPLIED');
    expect(alreadyRun.report.alreadyAppliedCount).toBe(1);
    expect(alreadyRun.ghOutput).toContain('patch_status=ALREADY_APPLIED');

    // 3. PARTIAL_APPLIED -> exit 0
    const partialBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      schemaVersion: 2,
      kind: 'bulk-shodhan',
      items: [
        {
          verseId: 'RAM_k01_S001_V002',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          textField: 'text',
          originalText: 'अशुद्ध द्वितीयः ॥ 1.1.2 ॥',
          proposedText: validV2,
        },
        {
          verseId: 'RAM_k01_S001_V099',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          textField: 'text',
          originalText: 'x',
          proposedText: 'अपूर्णम्',
        },
      ],
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;
    const partialRun = runCli('partial', partialBody);
    expect(partialRun.status).toBe(0);
    expect(partialRun.report.overallStatus).toBe('PARTIAL_APPLIED');
    expect(partialRun.report.appliedCount).toBe(1);
    expect(partialRun.report.failedCount).toBe(1);
    expect(partialRun.ghOutput).toContain('patch_status=PARTIAL_APPLIED');

    // 4. FAILED -> exit 1
    const failedBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      schemaVersion: 99,
      kind: 'bulk-shodhan',
      items: [],
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;
    const failedRun = runCli('failed', failedBody);
    expect(failedRun.status).toBe(1);
    expect(failedRun.report.overallStatus).toBe('FAILED');
    expect(failedRun.ghOutput).toContain('patch_status=FAILED');

    // 5. Defensive CR/LF stripping on GITHUB_OUTPUT for single and bulk runs
    const crlfSingleBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      verseId: 'RAM_k01_S001_V001\r\npatch_status=APPLIED',
      relativePath: 'ramayana/balakanda/sarga_1.json',
      textField: 'text',
      proposedText: validV1,
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;
    const crlfSingleRun = runCli('crlf_single', crlfSingleBody);
    expect(crlfSingleRun.status).toBe(1);
    expect(crlfSingleRun.report.overallStatus).toBe('FAILED');
    const crlfSingleLines = crlfSingleRun.ghOutput.trimEnd().split('\n');
    expect(crlfSingleLines).toHaveLength(8);
    expect(crlfSingleLines.every((line) => /^[a-z_]+=[^\r\n]*$/.test(line))).toBe(true);
    expect(crlfSingleLines).toContain('patch_status=FAILED');
    expect(crlfSingleLines).not.toContain('patch_status=APPLIED');
    expect(crlfSingleLines).toContain('verse_id=RAM_k01_S001_V001patch_status=APPLIED');

    const crlfBulkBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      schemaVersion: 2,
      kind: 'bulk-shodhan',
      items: [
        {
          verseId: 'RAM_k01_S001_V002',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          textField: 'text',
          originalText: validV2,
          proposedText: validV2,
        },
        {
          verseId: 'RAM_BAD\nINJECT=1',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          textField: 'text',
          originalText: 'x',
          proposedText: validV2,
        },
      ],
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;
    const crlfBulkRun = runCli('crlf_bulk', crlfBulkBody);
    expect(crlfBulkRun.status).toBe(1);
    const crlfBulkLines = crlfBulkRun.ghOutput.trimEnd().split('\n');
    expect(crlfBulkLines).toHaveLength(8);
    expect(crlfBulkLines.every((line) => /^[a-z_]+=[^\r\n]*$/.test(line))).toBe(true);
    expect(crlfBulkLines).not.toContain('INJECT=1');
    expect(crlfBulkLines).toContain('verse_ids=RAM_k01_S001_V002,RAM_BADINJECT=1');
  }, 20_000);

  it('rejects verseId containing LF, CR, or NUL in parseShodhanPayloadBlock and applyCorrectionsFromIssueBody with VALIDATION_ERROR', () => {
    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    fs.mkdirSync(sargaDir, { recursive: true });
    const sargaFile = path.join(sargaDir, 'sarga_1.json');

    const brokenV1 = 'अपूर्ण श्लोकः ॥ 1.1.1 ॥';
    const validV1 =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';

    fs.writeFileSync(
      sargaFile,
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [{ id: 'RAM_k01_S001_V001', type: 'shloka', number: '1.1.1', text: brokenV1 }],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    for (const badVerseId of [
      'RAM_k01_S001_V001\nEXTRA',
      'RAM_k01_S001_V001\rEXTRA',
      'RAM_k01_S001_V001\0EXTRA',
    ]) {
      const singleBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
        verseId: badVerseId,
        relativePath: 'ramayana/balakanda/sarga_1.json',
        textField: 'text',
        proposedText: validV1,
      })}\n<!-- SHODHAN_PAYLOAD_END -->`;

      const parsedSingle = parseShodhanPayloadBlock(singleBody, { validateRelativePath: true });
      expect(parsedSingle.ok).toBe(false);
      if (!parsedSingle.ok) {
        expect(parsedSingle.errorCode).toBe('VALIDATION_ERROR');
      }

      const report = applyCorrectionsFromIssueBody(singleBody, root);
      expect(report.overallStatus).toBe('FAILED');
      expect(report.failedCount).toBe(1);
      expect(report.results[0]?.status).toBe('FAILED');
      expect(report.results[0]?.errorCode).toBe('VALIDATION_ERROR');
    }

    // Bulk mode isolates control-char verseId items as VALIDATION_ERROR without blocking valid siblings
    const bulkBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
      schemaVersion: 2,
      kind: 'bulk-shodhan',
      items: [
        {
          verseId: 'RAM_BAD\nLINE',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          textField: 'text',
          originalText: brokenV1,
          proposedText: validV1,
        },
        {
          verseId: 'RAM_k01_S001_V001',
          relativePath: 'ramayana/balakanda/sarga_1.json',
          textField: 'text',
          originalText: brokenV1,
          proposedText: validV1,
        },
      ],
    })}\n<!-- SHODHAN_PAYLOAD_END -->`;

    const bulkReport = applyCorrectionsFromIssueBody(bulkBody, root);
    expect(bulkReport.overallStatus).toBe('PARTIAL_APPLIED');
    expect(bulkReport.appliedCount).toBe(1);
    expect(bulkReport.failedCount).toBe(1);
    expect(bulkReport.results[0]?.errorCode).toBe('VALIDATION_ERROR');
    expect(bulkReport.results[1]?.status).toBe('APPLIED');
  });

  it('extracts authoritative last block over decoy SHODHAN_PAYLOAD markers in prose and unwraps plain ``` fences', () => {
    const root = createTempRepo();
    const sargaDir = path.join(root, 'content', 'ramayana', 'balakanda');
    fs.mkdirSync(sargaDir, { recursive: true });
    const sargaFile = path.join(sargaDir, 'sarga_1.json');

    const brokenV1 = 'अपूर्ण श्लोकः ॥ 1.1.1 ॥';
    const validV1 =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';

    fs.writeFileSync(
      sargaFile,
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [
            { id: 'RAM_k01_S001_V001', type: 'shloka', number: '1.1.1', text: brokenV1 },
          ],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    const multiBlockBody = [
      '### Scholar note with decoy block',
      'Example marker in prose: <!-- SHODHAN_PAYLOAD_START -->',
      '{"verseId":"DECOY_V999","relativePath":"ramayana/balakanda/sarga_1.json","textField":"text","proposedText":"अपूर्णम्"}',
      '<!-- SHODHAN_PAYLOAD_END -->',
      '',
      'Unclosed marker in prose: <!-- SHODHAN_PAYLOAD_START --> trailing text',
      '',
      '<!-- SHODHAN_PAYLOAD_START -->',
      '```',
      JSON.stringify({
        schemaVersion: 2,
        kind: 'bulk-shodhan',
        items: [
          {
            verseId: 'RAM_k01_S001_V001',
            relativePath: 'ramayana/balakanda/sarga_1.json',
            schemaKind: 'ramayana_sarga',
            textField: 'text',
            originalText: brokenV1,
            proposedText: validV1,
          },
        ],
      }),
      '```',
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    expect(extractVerseIdsFromIssue(multiBlockBody, '')).toEqual(['RAM_k01_S001_V001']);

    const parsed = parseShodhanPayloadBlock(multiBlockBody, { validateRelativePath: true });
    expect(parsed.ok).toBe(true);
    if (parsed.ok && parsed.kind === 'bulk') {
      expect(parsed.payload.items).toHaveLength(1);
      expect(parsed.payload.items[0]?.verseId).toBe('RAM_k01_S001_V001');
    }

    const report = applyCorrectionsFromIssueBody(multiBlockBody, root);
    expect(report.overallStatus).toBe('APPLIED');
    expect(report.appliedCount).toBe(1);
    expect(report.results[0]?.verseId).toBe('RAM_k01_S001_V001');
  });
});
