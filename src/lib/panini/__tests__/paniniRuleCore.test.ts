import { describe, expect, it } from 'vitest';

import {
  CORE_SANDHI_RULES,
  classifyVisibilityZone,
  isVisibleTo,
  resolveRuleConflict,
  traceSandhiWithCompetition,
} from '@/lib/panini/paniniRuleCore';

describe('paniniRuleCore declarative compiler', () => {
  it('classifies sapadasaptadhyayi, abhiya, and tripadi zones accurately', () => {
    expect(classifyVisibilityZone('6.1.77')).toBe('sapadasaptadhyayi');
    expect(classifyVisibilityZone('6.4.22')).toBe('abhiya');
    expect(classifyVisibilityZone('6.4.120')).toBe('abhiya');
    expect(classifyVisibilityZone('8.2.39')).toBe('tripadi');
    expect(classifyVisibilityZone('8.4.40')).toBe('tripadi');
  });

  it('enforces tripadi purvatrasiddham (8.2.1) and abhiya mutual invisibility (6.4.22)', () => {
    expect(isVisibleTo('8.2.39', '6.1.77')).toEqual({
      visible: false,
      reason: 'TRIPADI_ASIDDHA',
    });
    expect(isVisibleTo('8.4.40', '8.2.39')).toEqual({
      visible: false,
      reason: 'TRIPADI_ASIDDHA',
    });
    expect(isVisibleTo('8.2.39', '8.4.40')).toEqual({ visible: true });
    expect(isVisibleTo('6.4.23', '6.4.98')).toEqual({
      visible: false,
      reason: 'ABHIYA_MUTUALLY_INVISIBLE',
    });
  });

  it('resolves apavada > para conflicts with blocked-rule explanations', () => {
    const dirgha = CORE_SANDHI_RULES.find((r) => r.sutraId === '6.1.101')!;
    const guna = CORE_SANDHI_RULES.find((r) => r.sutraId === '6.1.87')!;
    const res = resolveRuleConflict([guna, dirgha]);
    expect(res.winner.sutraId).toBe('6.1.101');
    expect(res.blocked[0]?.rule.sutraId).toBe('6.1.87');
    expect(res.blocked[0]?.reason).toBe('APAVADA_OVERRIDDEN');
  });

  it('traces WHY 6.1.101 beats 6.1.77/6.1.87 and distinguishes padanta 6.1.109 vs internal 6.1.78', () => {
    const vidya = traceSandhiWithCompetition('विद्या', 'आलयः');
    expect(vidya.outputDisplay).toBe('विद्यालयः');
    expect(vidya.firedRule.sutraId).toBe('6.1.101');
    expect(vidya.blockedRules.map((b) => b.rule.sutraId)).toContain('6.1.77');

    const padanta = traceSandhiWithCompetition('हरे', 'अव', { internalSamasa: false });
    expect(padanta.outputDisplay).toBe('हरेऽव');
    expect(padanta.firedRule.sutraId).toBe('6.1.109');
    expect(padanta.blockedRules[0]?.rule.sutraId).toBe('6.1.78');

    const internal = traceSandhiWithCompetition('ने', 'अनम्', { internalSamasa: true });
    expect(internal.outputDisplay).toBe('नयनम्');
    expect(internal.firedRule.sutraId).toBe('6.1.78');
    expect(internal.blockedRules[0]?.rule.sutraId).toBe('6.1.109');
  });

  it('explains why 8.4.40 does NOT apply to सत् + आनन्दः', () => {
    const t = traceSandhiWithCompetition('सत्', 'आनन्दः');
    expect(t.outputDisplay).toBe('सदानन्दः');
    expect(t.firedRule.sutraId).toBe('8.2.39');
    expect(t.firedRule.visibilityZone).toBe('tripadi');
    expect(t.blockedRules.some((b) => b.rule.sutraId === '8.4.40')).toBe(true);
  });
});
