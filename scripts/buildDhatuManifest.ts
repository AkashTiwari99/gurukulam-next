import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { normalizePaninianScript } from '../src/lib/panini/paniniCategoryGuards';

const REPO_ROOT = process.cwd();
const RAW_DIR = path.join(REPO_ROOT, 'src', 'ashtadhyayi_data');
const OUT_PATH = path.join(REPO_ROOT, 'artifacts', 'panini-audit', 'dhatu_manifest.json');

const SLP1_VOWELS: Readonly<Record<string, readonly [string, string]>> = {
  a: ['अ', ''],
  A: ['आ', 'ा'],
  i: ['इ', 'ि'],
  I: ['ई', 'ी'],
  u: ['उ', 'ु'],
  U: ['ऊ', 'ू'],
  f: ['ऋ', 'ृ'],
  F: ['ॠ', 'ॄ'],
  x: ['ऌ', 'ॢ'],
  X: ['ॡ', 'ॣ'],
  e: ['ए', 'े'],
  E: ['ऐ', 'ै'],
  o: ['ओ', 'ो'],
  O: ['औ', 'ौ'],
};

const SLP1_CONSONANTS: Readonly<Record<string, string>> = {
  k: 'क', K: 'ख', g: 'ग', G: 'घ', N: 'ङ',
  c: 'च', C: 'छ', j: 'ज', J: 'झ', Y: 'ञ',
  w: 'ट', W: 'ठ', q: 'ड', Q: 'ढ', R: 'ण',
  t: 'त', T: 'थ', d: 'द', D: 'ध', n: 'न',
  p: 'प', P: 'फ', b: 'ब', B: 'भ', m: 'म',
  y: 'य', r: 'र', l: 'ल', v: 'व',
  S: 'श', z: 'ष', s: 'स', h: 'ह', L: 'ळ',
};

const SLP1_MODIFIERS: Readonly<Record<string, string>> = {
  M: 'ं',
  H: 'ः',
  '~': 'ँ',
  "'": 'ऽ',
};

function slp1ToDevanagari(raw: string): string {
  const s = raw.replace(/[~\\^]/g, '').trim();
  let out = '';
  let prevConsonant = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s.charAt(i);
    const vowel = SLP1_VOWELS[ch];
    if (vowel !== undefined) {
      out += prevConsonant ? vowel[1] : vowel[0];
      prevConsonant = false;
      continue;
    }
    const cons = SLP1_CONSONANTS[ch];
    if (cons !== undefined) {
      if (prevConsonant) out += '्';
      out += cons;
      prevConsonant = true;
      continue;
    }
    if (prevConsonant) {
      out += '्';
      prevConsonant = false;
    }
    out += SLP1_MODIFIERS[ch] ?? (ch === ' ' ? ' ' : '');
  }
  if (prevConsonant) out += '्';
  return normalizePaninianScript(out).text;
}

/**
 * Strips upadeśa `it`-anubandhas per Aṣṭādhyāyī 1.3.2–1.3.9 and normalizes
 * initial ष->स / ण->न per 6.1.64–65 to yield the canonical usable dhātu stem.
 */
function stripDhatuAnubandha(rawSlp1: string): {
  readonly canonicalSlp1: string;
  readonly canonicalNfc: string;
  readonly aupadeshikaNfc: string;
  readonly itAnubandhas: ReadonlyArray<string>;
} {
  const aupadeshikaNfc = slp1ToDevanagari(rawSlp1);
  const itList: string[] = [];
  let s = rawSlp1.replace(/[\\^]/g, '').trim();

  // 1.3.5 आदिर्ञिटुडवः (Yi, tu, qu when followed by consonant)
  if (/^(Yi|tu|qu)[kKgGNcCjJYwWqQRtTdDnpPbBmyrlvSzshL]/.test(s)) {
    itList.push(slp1ToDevanagari(s.slice(0, 2)));
    s = s.slice(2);
  }

  // Ending nasalized vowel+r (`i~r`) or nasal vowel (`[aiufx]~`) -> 1.3.2 / 1.3.9
  if (/i~r$/.test(s)) {
    itList.push('इर्');
    s = s.slice(0, -3);
  } else if (/[aiufxeo]~$/.test(s)) {
    itList.push(`${SLP1_VOWELS[s.charAt(s.length - 2)]?.[0] ?? ''}ँ`);
    s = s.slice(0, -2);
  } else if (/[NYR]$/.test(s) && s.length >= 2) {
    // Final consonant it-marker (1.3.3 हलन्त्यम्) on roots like dAY -> dA, kfY -> kf, dAR -> dA
    itList.push(`${SLP1_CONSONANTS[s.charAt(s.length - 1)] ?? ''}्`);
    s = s.slice(0, -1);
  } else {
    s = s.replace(/~/g, '');
  }

  // Curadi plain consonant+a without tilde (e.g. paWa in gana 10) drops implicit anubandha 'a' if >1 char consonant+a
  if (/[kKgGNcCjJYwWqQRtTdDnpPbBmyrlvSzshL]a$/.test(s) && s.length >= 3) {
    s = s.slice(0, -1);
  }

  // 6.1.64 धात्वादेः षः सः (incl. zW->sT स्था/स्थल्, zw->st स्तभ्/स्तुभ्, zR->sn स्ना/स्निह्) & 6.1.65 णो नः
  if (s.startsWith('zW')) s = `sT${s.slice(2)}`;
  else if (s.startsWith('zw')) s = `st${s.slice(2)}`;
  else if (s.startsWith('zR')) s = `sn${s.slice(2)}`;
  else if (s.startsWith('z')) s = `s${s.slice(1)}`;
  else if (s.startsWith('R')) s = `n${s.slice(1)}`;

  const canonicalNfc = slp1ToDevanagari(s);
  return {
    canonicalSlp1: s,
    canonicalNfc,
    aupadeshikaNfc,
    itAnubandhas: itList,
  };
}

function listFilesSorted(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesSorted(full));
    else if (entry.isFile()) out.push(full);
  }
  return out.sort();
}

export interface DhatuManifestRootEntry {
  readonly code: string;
  readonly gana: string;
  readonly root_nfc: string;
  readonly aupadeshika_nfc: string;
  readonly root_slp1: string;
  readonly canonical_slp1: string;
  readonly it_anubandhas: ReadonlyArray<string>;
  readonly pada: 'P' | 'A' | 'U';
  readonly artha_nfc: string;
  readonly baseKind: 'DHATU' | 'SANADYANTA_DHATU';
  readonly voices: ReadonlyArray<string>;
  readonly homographPratipadikaOverlap: boolean;
  readonly provenance: string;
}

export interface DhatuManifestArtifact {
  readonly schema_version: '1.0.0';
  readonly source_dir: 'src/ashtadhyayi_data';
  readonly raw_files_scanned: number;
  readonly raw_files: ReadonlyArray<string>;
  readonly stats: {
    readonly total_dhatu_entries: number;
    readonly unique_root_nfc_count: number;
    readonly nominal_pratipadika_count: number;
    readonly upasarga_avyaya_count: number;
    readonly homograph_overlap_count: number;
    readonly halant_it_normalizations: number;
  };
  readonly unique_root_nfc: ReadonlyArray<string>;
  readonly avyaya_upasargas: ReadonlyArray<string>;
  readonly roots: ReadonlyArray<DhatuManifestRootEntry>;
}

function main(): void {
  if (!existsSync(RAW_DIR)) {
    throw new Error(`Missing raw Ashtadhyayi dataset at ${RAW_DIR}`);
  }

  const allRawFiles = listFilesSorted(RAW_DIR).map((f) =>
    path.relative(REPO_ROOT, f).split(path.sep).join('/'),
  );

  // Collect nominal pratipadika stems from shabda/data2.json
  const shabdaRaw = JSON.parse(
    readFileSync(path.join(RAW_DIR, 'shabda', 'data2.json'), 'utf8'),
  ) as { readonly data: ReadonlyArray<{ readonly word: string; readonly linga: string }> };
  const nominalStems = new Set<string>();
  for (const item of shabdaRaw.data) {
    const clean = normalizePaninianScript(item.word).text;
    if (clean) nominalStems.add(clean);
  }

  // Collect upasargas/avyayas from upasargartha_chandrika.json
  const upasargaRaw = JSON.parse(
    readFileSync(path.join(RAW_DIR, 'kosha', 'upasargartha_chandrika.json'), 'utf8'),
  ) as { readonly data: ReadonlyArray<{ readonly name: string }> };
  const avyayaSet = new Set<string>();
  for (const u of upasargaRaw.data) {
    const clean = normalizePaninianScript(u.name).text;
    if (clean) avyayaSet.add(clean);
  }

  // Inspect vidyut dhatu voice files to attach exact attested voices
  const voiceFileMap: ReadonlyArray<readonly [string, string]> = [
    ['shuddha_kartari', 'dhatuforms_vidyut_shuddha_kartari.json'],
    ['shuddha_karmani', 'dhatuforms_vidyut_shuddha_karmani.json'],
    ['nich_kartari', 'dhatuforms_vidyut_nich_kartari.json'],
    ['nich_karmani', 'dhatuforms_vidyut_nich_karmani.json'],
    ['yang_karmani', 'dhatuforms_vidyut_yang_karmani.json'],
    ['yangluk_kartari', 'dhatuforms_vidyut_yangluk_kartari.json'],
    ['yangluk_karmani', 'dhatuforms_vidyut_yangluk_karmani.json'],
    ['krut', 'dhatuforms_krut.json'],
  ];

  const voiceKeysByCode = new Map<string, Set<string>>();
  const kartariData = JSON.parse(
    readFileSync(path.join(RAW_DIR, 'dhatu', 'dhatuforms_vidyut_shuddha_kartari.json'), 'utf8'),
  ) as Readonly<Record<string, Readonly<Record<string, string>>>>;

  for (const [voiceName, fileName] of voiceFileMap) {
    const parsed = JSON.parse(
      readFileSync(path.join(RAW_DIR, 'dhatu', fileName), 'utf8'),
    ) as Readonly<Record<string, unknown>>;
    for (const code of Object.keys(parsed)) {
      let set = voiceKeysByCode.get(code);
      if (!set) {
        set = new Set();
        voiceKeysByCode.set(code, set);
      }
      set.add(voiceName);
    }
  }

  const tsvLines = readFileSync(
    path.join(RAW_DIR, 'dhatu', 'vidyut', 'vidyut_dhatupatha_5.tsv'),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
    .slice(1);

  const roots: DhatuManifestRootEntry[] = [];
  const uniqueRoots = new Set<string>();
  let homographCount = 0;
  let halantItNormalizations = 0;

  for (const line of tsvLines) {
    const [codeRaw, slp1Raw, arthaRaw] = line.split('\t');
    const code = (codeRaw ?? '').trim();
    const slp1 = (slp1Raw ?? '').trim();
    if (!code || !slp1) continue;

    const stripped = stripDhatuAnubandha(slp1);
    if (stripped.canonicalNfc !== stripped.aupadeshikaNfc) {
      halantItNormalizations += 1;
    }

    const kartariEntry = kartariData[code] ?? {};
    const hasP = Object.keys(kartariEntry).some((k) => k.startsWith('p'));
    const hasA = Object.keys(kartariEntry).some((k) => k.startsWith('a'));
    const pada: 'P' | 'A' | 'U' =
      (hasP && hasA) || slp1.includes('^')
        ? 'U'
        : hasA || slp1.includes('~')
          ? 'A'
          : 'P';

    const voices = [...(voiceKeysByCode.get(code) ?? new Set<string>())].sort();
    const plainNoHalanta = stripped.canonicalNfc.replace(/्$/, '');
    const homographOverlap =
      nominalStems.has(stripped.canonicalNfc) || nominalStems.has(plainNoHalanta);
    if (homographOverlap) homographCount += 1;

    uniqueRoots.add(stripped.canonicalNfc);
    roots.push({
      code,
      gana: code.slice(0, 2),
      root_nfc: stripped.canonicalNfc,
      aupadeshika_nfc: stripped.aupadeshikaNfc,
      root_slp1: slp1,
      canonical_slp1: stripped.canonicalSlp1,
      it_anubandhas: stripped.itAnubandhas,
      pada,
      artha_nfc: slp1ToDevanagari(arthaRaw ?? ''),
      baseKind: code.startsWith('10.') ? 'SANADYANTA_DHATU' : 'DHATU',
      voices,
      homographPratipadikaOverlap: homographOverlap,
      provenance: 'src/ashtadhyayi_data/dhatu/vidyut/vidyut_dhatupatha_5.tsv',
    });
  }

  roots.sort((a, b) => a.code.localeCompare(b.code) || a.root_nfc.localeCompare(b.root_nfc));
  const sortedUniqueRoots = [...uniqueRoots].sort((a, b) => a.localeCompare(b));
  const sortedAvyayas = [...avyayaSet].sort((a, b) => a.localeCompare(b));

  const manifest: DhatuManifestArtifact = {
    schema_version: '1.0.0',
    source_dir: 'src/ashtadhyayi_data',
    raw_files_scanned: allRawFiles.length,
    raw_files: allRawFiles,
    stats: {
      total_dhatu_entries: roots.length,
      unique_root_nfc_count: sortedUniqueRoots.length,
      nominal_pratipadika_count: nominalStems.size,
      upasarga_avyaya_count: sortedAvyayas.length,
      homograph_overlap_count: homographCount,
      halant_it_normalizations: halantItNormalizations,
    },
    unique_root_nfc: sortedUniqueRoots,
    avyaya_upasargas: sortedAvyayas,
    roots,
  };

  mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  console.log(
    `[buildDhatuManifest] RAW_FILES=${allRawFiles.length} | DHATUS=${roots.length} | UNIQUE_ROOTS=${sortedUniqueRoots.length} | PRATIPADIKAS=${nominalStems.size} | HOMOGRAPHS=${homographCount} | HALANT_IT_NORM=${halantItNormalizations} | GATE: 1`,
  );
}

main();
