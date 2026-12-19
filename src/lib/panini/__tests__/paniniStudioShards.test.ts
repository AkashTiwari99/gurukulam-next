import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PANINI_DATA_SCHEMA_VERSION,
  getPadantaBucket,
  type PaniniDataManifest,
  type StudioCandrikaBundle,
  type StudioDhatuGanaShard,
  type StudioDhatuIndexItem,
  type StudioDhatuPrayogaShard,
  type StudioDhatuVoiceShard,
  type StudioShabdaBucket,
  type StudioShastraBundle,
  type StudioSkCourseBundle,
  type StudioSutraCommentaryShard,
} from '@/lib/panini/paniniStudioTypes';
import type { PadantaBucketArtifact, StudioReferenceArtifact } from '@/lib/panini/paniniTypes';
import { loadCorpusExamplesForSutra } from '@/lib/panini/paniniStudioClient';

const STUDIO_DIR = path.resolve(process.cwd(), 'public/panini-data');

function readStudioJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(STUDIO_DIR, relPath), 'utf-8')) as T;
}

describe('Panini Studio v4.1 Consolidated Database & Schema Contracts', () => {
  it('enforces manifest schema, consolidated file count (<=25), exact byte sizes, and < 20 MB per file', () => {
    const manifest = readStudioJson<PaniniDataManifest>('manifest.json');
    expect(manifest.schemaVersion).toBe(PANINI_DATA_SCHEMA_VERSION);
    expect(manifest.counts.sutras).toBe(3983);
    expect(manifest.counts.dhatus).toBe(2259);
    expect(manifest.counts.prakaranas).toBe(91);
    expect(manifest.counts.commentaries).toBe(2);

    const shardKeys = Object.keys(manifest.shards);
    expect(shardKeys.length).toBeLessThanOrEqual(25);

    const maxBytes = 20 * 1024 * 1024;
    for (const [key, meta] of Object.entries(manifest.shards)) {
      const fullPath = path.join(STUDIO_DIR, meta.path);
      expect(fs.existsSync(fullPath), `Missing shard ${key}`).toBe(true);
      const statBytes = fs.statSync(fullPath).size;
      expect(statBytes).toBe(meta.bytes);
      expect(statBytes).toBeLessThan(maxBytes);
    }

    // Legacy monolith and retired fragmented/yang chunks must not exist
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/panini-knowledge-extended.json'))).toBe(false);
    expect(fs.existsSync(path.join(STUDIO_DIR, 'dhatu-yang-b0.json'))).toBe(false);
    expect(fs.existsSync(path.join(STUDIO_DIR, 'commentaries-a1.json'))).toBe(false);
    expect(fs.existsSync(path.join(STUDIO_DIR, 'shabda-b0.json'))).toBe(false);
  });

  it('includes Atmanepada (01.0002 एध्), pada tags, Vidyut voices, and consolidated dhatu prayogas', () => {
    const dhatuIdx = readStudioJson<ReadonlyArray<StudioDhatuIndexItem>>('dhatu-index.json');
    const edh = dhatuIdx.find((d) => d.c === '01.0002');
    expect(edh).toBeDefined();
    expect(edh?.pada).toBe('A');
    expect(edh?.raw).toContain('~');

    const shuddha = readStudioJson<StudioDhatuGanaShard>('dhatu-shuddha.json');
    expect(shuddha.kartariA?.['01.0002']?.[0]).toContain('एधते');

    const karmani = readStudioJson<StudioDhatuVoiceShard>('dhatu-karmani.json');
    expect(karmani.a?.['01.0001']?.[0]).toContain('भूयते');

    const nich = readStudioJson<StudioDhatuVoiceShard>('dhatu-nich-kartari.json');
    expect(nich.p?.['01.0001']?.[0]).toContain('भावयति');

    const prayogas = readStudioJson<StudioDhatuPrayogaShard>('dhatu-prayogas.json');
    expect((prayogas.items['01.0001'] ?? []).length).toBeGreaterThan(0);
  });

  it('emits consolidated commentary, shabda-forms, shastra, candrika, and SK course bundles', () => {
    const c1 = readStudioJson<StudioSutraCommentaryShard>('commentaries-1-4.json');
    expect(c1['1.1.1']?.tb).toBeTruthy();
    expect(c1['1.1.1']?.bh).toBeTruthy();
    expect(c1['1.1.1']?.pm).toBeTruthy();

    const shabdaForms = readStudioJson<StudioShabdaBucket>('shabda-forms.json');
    expect(shabdaForms.stems.length).toBeGreaterThan(8000);
    expect((shabdaForms.reverse['रामस्य'] ?? []).length).toBeGreaterThan(0);

    const ref = readStudioJson<StudioReferenceArtifact>('studio-reference.json');
    expect(ref.maheshvara_sutras).toHaveLength(14);
    expect(ref.maheshvara_sutras[0]?.vyakhya).toBeTruthy();
    expect(ref.shiksha_rules.some((r) => Boolean(r.pc) && Boolean(r.tatparya))).toBe(true);
    expect((ref.vriddha_patha ?? []).length).toBeGreaterThanOrEqual(100);

    const padSample = readStudioJson<PadantaBucketArtifact>(`padanta-b${getPadantaBucket('भावयति')}.json`);
    expect(padSample.padanta.includes('भावयति')).toBe(true);

    const shastra = readStudioJson<StudioShastraBundle>('shastra-texts.json');
    expect(shastra.mahabhashyam.length).toBeGreaterThan(100);
    expect(shastra.vakyapadeeyam['1'].items.length).toBeGreaterThan(100);
    expect(shastra.bhushanasara.length).toBe(73);
    expect(shastra.linganushasanam.length).toBe(189);
    expect(shastra.linganushasanam.find((l) => l.id === '80')?.sutra).toBe('भोपधः');
    expect(shastra.linganushasanam.find((l) => l.id === '63')?.sk).toContain('कण्टकः');

    const candrika = readStudioJson<StudioCandrikaBundle>('candrika.json');
    expect(candrika.upasarga.length).toBe(236);
    expect(candrika.akhyata.length).toBe(3);

    const course = readStudioJson<StudioSkCourseBundle>('course-sk.json');
    expect(course.syllabus.length).toBe(91);
    expect(course.skaIndex.length).toBe(6481);
  });

  it('routes both underscore RAM_* and dot-separated corpus verse IDs cleanly in loadCorpusExamplesForSutra', async () => {
    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        auditsByVerseId: {
          RAM_k03_S014_V012: {
            verseId: 'RAM_k03_S014_V012',
            defects: [
              {
                ruleId: 'AC_SAVARNA_DIRGHA',
                sutraRef: 'अष्टाध्यायी 6.1.101',
                matchedText: 'च अप्यनलां',
                explanationDevanagari: 'सवर्णदीर्घ सन्धि',
              },
            ],
          },
          '2.14.65': {
            verseId: '2.14.65',
            defects: [
              {
                ruleId: 'AC_SAVARNA_DIRGHA',
                sutraRef: 'अष्टाध्यायी 6.1.101',
                matchedText: 'तत्र अपि',
                explanationDevanagari: 'सवर्णदीर्घ सन्धि',
              },
            ],
          },
        },
      }),
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    try {
      const examples = await loadCorpusExamplesForSutra('6.1.101', 6);
      expect(examples).toHaveLength(2);
      expect(examples[0]?.kandaSlug).toBe('aranyakanda');
      expect(examples[0]?.sargaNumber).toBe('14');
      expect(examples[0]?.routeHref).toBe('/books/ramayana/aranyakanda/14');
      expect(examples[1]?.kandaSlug).toBe('ayodhyakanda');
      expect(examples[1]?.sargaNumber).toBe('14');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
