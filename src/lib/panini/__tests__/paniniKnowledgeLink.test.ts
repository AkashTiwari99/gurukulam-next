import { describe, it, expect } from 'vitest'
import { analyzeKtvaLyapCandidate, isKnownPadantaOrStem, isKnownSubantaStem, getVibhaktiSupport, getSutraKnowledge, lookupPragrhyaStatus } from '@/lib/panini/paniniKnowledgeLink'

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
})

  it('should discriminate pragrhya duals from non-pragrhya singulars', () => {
    expect(lookupPragrhyaStatus('हरी')).toBe('DUAL_PRAGRHYA')
    expect(lookupPragrhyaStatus('विष्णू')).toBe('DUAL_PRAGRHYA')
    expect(lookupPragrhyaStatus('नदी')).toBe('SINGULAR_IU_NON_PRAGRHYA')
  })

  // 2.3.19/2.3.16 vibhakti equivalence (ramabhyam)
  it('should handle 2.3.19/2.3.16 vibhakti', () => {
    const support = getVibhaktiSupport('रामाभ्याम्')
    // Should return tritiya or chaturthi support
    expect(support).toBeDefined()
    if (support) {
      expect(support.isTritiya || support.isChaturthi).toBe(true)
    }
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