import { describe, expect, it } from 'vitest';
import { resolvePratyahara } from '../pratyaharaEngine';

describe('pratyaharaEngine (Maheshvara Sutra 1.1.71)', () => {
  it('resolves अच् and ac to the 9 Sanskrit vowels', () => {
    const dev = resolvePratyahara('अच्');
    const rom = resolvePratyahara('ac');
    expect(dev).not.toBeNull();
    expect(rom).not.toBeNull();
    expect(dev?.primary.phonemes).toEqual(['अ', 'इ', 'उ', 'ऋ', 'ऌ', 'ए', 'ओ', 'ऐ', 'औ']);
    expect(rom?.primary.phonemes).toEqual(dev?.primary.phonemes);
  });

  it('disambiguates dual-ण् for अण् (अइउण् vs लण्)', () => {
    const res = resolvePratyahara('अण्');
    expect(res).not.toBeNull();
    expect(res?.primary.phonemes).toEqual(['अ', 'इ', 'उ']);
    expect(res?.alternate).not.toBeNull();
    expect(res?.alternate?.phonemes).toEqual(['अ', 'इ', 'उ', 'ऋ', 'ऌ', 'ए', 'ओ', 'ऐ', 'औ', 'ह', 'य', 'व', 'र', 'ल']);
  });

  it('resolves हल्, यण्, and जश् accurately and rejects invalid non-pratyaharas', () => {
    expect(resolvePratyahara('यण्')?.primary.phonemes).toEqual(['य', 'व', 'र', 'ल']);
    expect(resolvePratyahara('जश्')?.primary.phonemes).toEqual(['ज', 'ब', 'ग', 'ड', 'द']);
    expect(resolvePratyahara('हल्')?.primary.phonemes.length).toBe(34);
    expect(resolvePratyahara('राम')).toBeNull();
    expect(resolvePratyahara('मरुत्')).toBeNull();
  });
});
