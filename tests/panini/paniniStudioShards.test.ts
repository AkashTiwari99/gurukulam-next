import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PANINI_DATA_SCHEMA_VERSION,
  getDhatuBucket,
  getPadantaBucket,
  type PaniniDataManifest,
  type StudioAkhyataKanda,
  type StudioBhushanasaraItem,
  type StudioDhatuGanaShard,
  type StudioDhatuIndexItem,
  type StudioDhatuPrayogaShard,
  type StudioDhatuVoiceShard,
  type StudioLinganushasanaItem,
  type StudioMahabhashyaChunk,
  type StudioSkPrakarana,
  type StudioSkaEntry,
  type StudioSutraCommentaryShard,
  type StudioUpasargaGroup,
  type StudioVakyapadiyaKandaShard,
} from '@/lib/panini/paniniStudioTypes';
import type { PadantaBucketArtifact, StudioReferenceArtifact } from '@/lib/panini/paniniTypes';
import { loadCorpusExamplesForSutra } from '@/lib/panini/paniniStudioClient';

const STUDIO_DIR = path.resolve(process.cwd(), 'public/panini-data');

function readStudioJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(STUDIO_DIR, relPath), 'utf-8')) as T;
}

describe('Panini Studio v3 Shards & Schema Contracts', () => {
  it('enforces manifest v3 schema, exact byte sizes, and strict < 2.5 MB limit per shard', () => {
    const manifest = readStudioJson<PaniniDataManifest>('manifest.json');
    expect(manifest.schemaVersion).toBe(PANINI_DATA_SCHEMA_VERSION);
    expect(manifest.counts.sutras).toBe(3983);
    expect(manifest.counts.dhatus).toBe(2259);
    expect(manifest.counts.prakaranas).toBe(91);
    expect(manifest.counts.commentaries).toBe(32);

    const maxBytes = 2.5 * 1024 * 1024;
    for (const [key, meta] of Object.entries(manifest.shards)) {
      const fullPath = path.join(STUDIO_DIR, meta.path);
      expect(fs.existsSync(fullPath), `Missing shard ${key}`).toBe(true);
      const statBytes = fs.statSync(fullPath).size;
      expect(statBytes).toBe(meta.bytes);
      expect(statBytes).toBeLessThan(maxBytes);
    }

    // Legacy 19 MB monolith must be retired
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/panini-knowledge-extended.json'))).toBe(false);
  });

  it('includes Atmanepada (01.0002 एध्), pada tags, Vidyut voices, and dhatuprayogas', () => {
    const dhatuIdx = readStudioJson<ReadonlyArray<StudioDhatuIndexItem>>('dhatu-index.json');
    const edh = dhatuIdx.find((d) => d.c === '01.0002');
    expect(edh).toBeDefined();
    expect(edh?.pada).toBe('A');
    expect(edh?.raw).toContain('~');

    const edhShard = readStudioJson<StudioDhatuGanaShard>(`dhatu-b${getDhatuBucket('01.0002')}.json`);
    expect(edhShard.kartariA?.['01.0002']?.[0]).toContain('एधते');

    const bhuKarmani = readStudioJson<StudioDhatuVoiceShard>(`dhatu-karmani-b${getDhatuBucket('01.0001')}.json`);
    expect(bhuKarmani.a?.['01.0001']?.[0]).toContain('भूयते');

    const bhuNich = readStudioJson<StudioDhatuVoiceShard>(`dhatu-nich-kartari-b${getDhatuBucket('01.0001')}.json`);
    expect(bhuNich.p?.['01.0001']?.[0]).toContain('भावयति');

    const bhuPrayogas = readStudioJson<StudioDhatuPrayogaShard>(`dhatu-prayogas-b${getDhatuBucket('01.0001')}.json`);
    expect((bhuPrayogas.items['01.0001'] ?? []).length).toBeGreaterThan(0);
  });

  it('emits 32 Adhyaya-Pada commentary shards, Shastra texts, Candrika, and SK courses', () => {
    const c11 = readStudioJson<StudioSutraCommentaryShard>('commentaries-a1-p1.json');
    expect(c11['1.1.1']?.tb).toBeTruthy();
    expect(c11['1.1.1']?.bh).toBeTruthy();
    expect(c11['1.1.1']?.pm).toBeTruthy();

    const ref = readStudioJson<StudioReferenceArtifact>('studio-reference.json');
    expect(ref.maheshvara_sutras).toHaveLength(14);
    expect(ref.shiksha_rules.some((r) => Boolean(r.pc) && Boolean(r.tatparya))).toBe(true);
    expect((ref.vriddha_patha ?? []).length).toBeGreaterThanOrEqual(100);

    const padSample = readStudioJson<PadantaBucketArtifact>(`padanta-b${getPadantaBucket('भावयति')}.json`);
    expect(padSample.padanta.includes('भावयति')).toBe(true);

    const mb = readStudioJson<ReadonlyArray<StudioMahabhashyaChunk>>('shastra-mahabhashyam.json');
    expect(mb.length).toBeGreaterThan(100);

    const vp1 = readStudioJson<StudioVakyapadiyaKandaShard>('shastra-vakyapadeeyam-k1.json');
    expect(vp1.items.length).toBeGreaterThan(100);

    const bhushana = readStudioJson<ReadonlyArray<StudioBhushanasaraItem>>('shastra-bhushanasara.json');
    expect(bhushana.length).toBe(73);

    const linga = readStudioJson<ReadonlyArray<StudioLinganushasanaItem>>('shastra-linganushasanam.json');
    expect(linga.length).toBe(189);

    const up1 = readStudioJson<ReadonlyArray<StudioUpasargaGroup>>('candrika-upasarga-1.json');
    const up2 = readStudioJson<ReadonlyArray<StudioUpasargaGroup>>('candrika-upasarga-2.json');
    expect(up1.length + up2.length).toBe(236);

    const akhyata = readStudioJson<ReadonlyArray<StudioAkhyataKanda>>('candrika-akhyata.json');
    expect(akhyata.length).toBe(3);

    const syllabus = readStudioJson<ReadonlyArray<StudioSkPrakarana>>('course-sk-syllabus.json');
    const ska = readStudioJson<ReadonlyArray<StudioSkaEntry>>('course-ska-index.json');
    expect(syllabus.length).toBe(91);
    expect(ska.length).toBe(6481);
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
