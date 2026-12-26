import { describe, expect, it } from 'vitest';
import { classifyPersian, normalizePersianText } from './classification';

describe('Persian classification', () => {
  it('normalizes Persian and Arabic character variants', () => {
    expect(normalizePersianText('كی‌بوُرد ي')).toBe('کیبورد ی');
  });

  it('classifies Persian descriptions even when the title is English', () => {
    const result = classifyPersian({
      title: 'Daily science',
      description: 'پادکست فارسی درباره علم و تکنولوژی',
      episodeSamples: [{ title: 'موضوع پادکست' }]
    });
    expect(result.score).toBeGreaterThanOrEqual(30);
    expect(result.classification).toBe('UNCERTAIN');
  });

  it('recognizes Persian title and description even when page locale incorrectly says English', () => {
    const result = classifyPersian({
      language: 'en',
      title: 'پادکست ارور404 با صدای mohammad khedri',
      description: 'جایی که کتاب‌ها فقط خلاصه نمی‌شن، زنده می‌شن و داستان‌ها شنیدنی می‌شوند.'
    });
    expect(result.classification).toBe('LIKELY_PERSIAN');
    expect(result.score).toBeGreaterThanOrEqual(60);
  });

  it('does not classify a single incidental Persian word as definite', () => {
    const result = classifyPersian({ title: 'A پادکست', description: 'English only' });
    expect(result.score).toBeLessThan(85);
  });

  it('uses configurable thresholds', () => {
    const result = classifyPersian({
      language: 'fa',
      title: 'English title',
      description: 'English description'
    }, { definiteThreshold: 30, likelyThreshold: 20, uncertainThreshold: 10 });
    expect(result.classification).toBe('DEFINITE_PERSIAN');
  });

  it('does not auto-approve Arabic-only text even when RSS language is fa', () => {
    const result = classifyPersian({
      language: 'fa',
      title: 'بودكاست عربي',
      description: 'موضوع عربي جديد',
      episodeSamples: [{ title: 'حلقة عربية جديدة' }]
    });
    expect(result.score).toBe(40);
    expect(result.classification).toBe('UNCERTAIN');
  });

  it('auto-approves English title with Persian description and episode evidence', () => {
    const result = classifyPersian({
      language: 'fa',
      title: 'Daily science',
      description: 'پادکست فارسی درباره علم و تکنولوژی',
      episodeSamples: [{ title: 'موضوع پادکست' }]
    });
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.classification).toBe('DEFINITE_PERSIAN');
  });
});
