import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  analyzeKtvaLyapCandidate,
  getSutraKnowledge,
  getVibhaktiSupport,
  hydrateExtendedFromShards,
  isKnownPadantaOrStem,
  isKnownSubantaStem,
  lookupPragrhyaStatus,
} from '@/lib/panini/paniniKnowledgeLink'
import type { PaniniDataManifest } from '@/lib/panini/paniniStudioTypes'

describe('Panini Knowledge Link Tests', () => {
  // 7.1.37 (kartruvya, akartruvya, *prakartruvya, sattva)
  it('should analyze 7.1.37 ktva forms', () => {
  // krtva (कृत्वा) → VALID_UNPREFIXED_KTVA
  expect(analyzeKtvaLyapCandidate('कृत्वा')).toBe('VALID_UNPREFIXED_KTVA')
  // akartva (अकृत्वा) → VALID_NAN_KTVA
  expect(analyzeKtvaLyapCandidate('अकृत्वा')).toBe('VALID_NAN_KTVA')
  // pranamitva (प्रणमित्वा) → PREFIXED_KTVA_DEFECT (8.4.14 retroflex reversal)
  expect(analyzeKtvaLyapCandidate('प्रणमित्वा')).toBe('PREFIXED_KTVA_DEFECT')
  // *prakartva → NOMINAL_OR_UNKNOWN (invalid form)
  expect(analyzeKtvaLyapCandidate('*प्रकृत्वा')).toBe('NOMINAL_OR_UNKNOWN')
  // sattu (सत्त्वा) → NOMINAL_OR_UNKNOWN (excluded)
  expect(analyzeKtvaLyapCandidate('सत्त्वa')).toBe('NOMINAL_OR_UNKNOWN')
  // Multi-upasarga epic forms (7.1.37): सम् + उप + गत्वा / प्रति + उप + कृत्वा
  expect(analyzeKtvaLyapCandidate('समुपगत्वा')).toBe('PREFIXED_KTVA_DEFECT')
  expect(analyzeKtvaLyapCandidate('प्रत्युपकृत्वा')).toBe('PREFIXED_KTVA_DEFECT')
})

  it('should discriminate pragrhya duals from non-pragrhya singulars', () => {
    expect(lookupPragrhyaStatus('हरी')).toBe('DUAL_PRAGRHYA')
    expect(lookupPragrhyaStatus('विष्णू')).toBe('DUAL_PRAGRHYA')
    expect(lookupPragrhyaStatus('नदी')).toBe('SINGULAR_IU_NON_PRAGRHYA')
  })

  // 2.3.19/2.3.16 vibhakti equivalence (ramabhyam) with Node sharded artifact hydration
  it('should handle 2.3.19/2.3.16 vibhakti when extended shards are hydrated', () => {
    const studioDir = path.resolve(process.cwd(), 'public/panini-data')
    const manifest = JSON.parse(fs.readFileSync(path.join(studioDir, 'manifest.json'), 'utf-8')) as PaniniDataManifest
    const refRaw: unknown = JSON.parse(fs.readFileSync(path.join(studioDir, 'studio-reference.json'), 'utf-8'))
    const padantaBuckets = Object.keys(manifest.shards)
      .filter((k) => /^padanta-b\d+\.json$/.test(k))
      .map((rel) => JSON.parse(fs.readFileSync(path.join(studioDir, rel), 'utf-8')) as unknown)
    hydrateExtendedFromShards(refRaw, padantaBuckets)

    const support = getVibhaktiSupport('रामाभ्याम्')
    expect(support).not.toBeNull()
    expect(support?.isTritiya || support?.isChaturthi).toBe(true)
    expect(getVibhaktiSupport('सीतया')?.isTritiya).toBe(true)
    // Passive / causative / intensive Vidyut forms must be hydrated in sharded padanta buckets
    expect(getVibhaktiSupport('भावयति')).not.toBeNull()
    expect(getVibhaktiSupport('भाव्यते')).not.toBeNull()
    expect(getVibhaktiSupport('बोभूयते')).not.toBeNull()
  })

  it('should handle yati samasa-split', () => {
    expect(isKnownSubantaStem('राम')).toBe(true)
    expect(isKnownPadantaOrStem('रामायण')).toBe(true)
    expect(isKnownPadantaOrStem('महाकाव्यम्')).toBe(true)
  })

  it('should handle sutra knowledge lookup', () => {
    // 6.1.101 exists in core; 11001 and PANINI_1_1_1 may need extended artifact
    expect(getSutraKnowledge('6.1.101')).not.toBeNull()
    expect(getSutraKnowledge('11001')?.sutra_id).toBe('1.1.1')
    expect(getSutraKnowledge('PANINI_1_1_1')?.sutra_id).toBe('1.1.1')
  })
})