import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildDiscoveryQuery, estimateDiscoveryProgress, formatApproxBytes, PersianPodcastDiscoveryCenter } from './persian-podcast-discovery-center';

describe('PersianPodcastDiscoveryCenter', () => {
  it('renders the Persian RTL discovery center shell', () => {
    const html = renderToStaticMarkup(React.createElement(PersianPodcastDiscoveryCenter, { locale: 'fa' }));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('مرکز کشف پادکست‌های فارسی');
    expect(html).toContain('منابع');
    expect(html).toContain('صف بررسی');
  });

  it('uses the existing responsive dark-mode admin tokens', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(css).toContain('.discovery-trend-chart');
    expect(css).toContain('var(--surface-muted)');
    expect(css).toContain('@media(max-width:650px)');
  });

  it('builds pagination and filter query parameters without dropping filters', () => {
    expect(buildDiscoveryQuery({
      page: 2,
      pageSize: 50,
      q: 'فارسی',
      status: 'REVIEW',
      classification: 'DEFINITE_PERSIAN'
    })).toBe('page=2&pageSize=50&q=%D9%81%D8%A7%D8%B1%D8%B3%DB%8C&status=REVIEW&classification=DEFINITE_PERSIAN');
  });

  it('shows queued, active, and completed discovery progress without exceeding 100 percent', () => {
    const source = {
      id: 'source-1', key: 'shenoto', name: 'Shenoto', providerType: 'SHENOTO', enabled: true,
      configuration: { limit: 10, maxPages: 2 },
      _count: { candidates: 0, sourceRuns: 0 }
    };
    expect(estimateDiscoveryProgress('QUEUED', 0, source)).toBe(0);
    expect(estimateDiscoveryProgress('RUNNING', 10, source)).toBe(50);
    expect(estimateDiscoveryProgress('RUNNING', 100, source)).toBe(95);
    expect(estimateDiscoveryProgress('SUCCEEDED', 0, source)).toBe(100);
  });

  it('formats provider download estimates in readable binary units', () => {
    expect(formatApproxBytes('0', 'en')).toBe('0 B');
    expect(formatApproxBytes('1234567890', 'en')).toBe('1.1 GiB');
    expect(formatApproxBytes('-1', 'en')).toBe('—');
  });
});
