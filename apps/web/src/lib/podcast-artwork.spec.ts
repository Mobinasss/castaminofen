import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PodcastArtwork } from '@/components/podcast-artwork';
import { resolveArtworkUrl } from './podcast-artwork';

describe('resolveArtworkUrl', () => {
  it('keeps valid absolute HTTPS URLs', () => {
    expect(resolveArtworkUrl('https://assets.pippa.io/shows/test/show-cover.jpg'))
      .toBe('https://assets.pippa.io/shows/test/show-cover.jpg');
  });

  it('resolves relative server artwork URLs against the API host', () => {
    expect(resolveArtworkUrl('/api/v1/catalog/episodes/test/cover')).toContain('/api/v1/catalog/episodes/test/cover');
  });

  it.each(['', '   ', 'javascript:alert(1)', 'data:image/png;base64,abc', 'https://'])(
    'rejects invalid or unsafe artwork URL: %s',
    (url) => {
      expect(resolveArtworkUrl(url)).toBeNull();
    }
  );

  it('renders a stable placeholder for an invalid artwork URL', () => {
    const html = renderToStaticMarkup(React.createElement(PodcastArtwork, {
      src: 'javascript:alert(1)',
      source: 'podcast'
    }));
    expect(html).toContain('podcast-artwork-fallback');
    expect(html).not.toContain('<img');
  });

  it('routes external artwork through the same-origin Next image optimizer', () => {
    const html = renderToStaticMarkup(React.createElement(PodcastArtwork, {
      src: 'https://assets.pippa.io/shows/test/show-cover.jpg',
      source: 'podcast'
    }));
    expect(html).toContain('/_next/image?url=');
    expect(html).toContain('assets.pippa.io');
  });

  it('keeps other external artwork URLs on their original host', () => {
    const html = renderToStaticMarkup(React.createElement(PodcastArtwork, {
      src: 'https://example.com/show-cover.jpg',
      source: 'podcast'
    }));
    expect(html).toContain('src="https://example.com/show-cover.jpg"');
    expect(html).not.toContain('/_next/image?url=');
  });
});
