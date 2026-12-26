'use client';

import { useEffect } from 'react';
import { normalizeTypographySettings, type TypographySettings } from '@/lib/typography';

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const EVENT_NAME = 'castaminofen:typography-settings';

function applyTypography(settings: TypographySettings) {
  for (const [token, sizes] of Object.entries(settings)) {
    document.documentElement.style.setProperty(`--type-${token}-desktop`, `${sizes.desktop}px`);
    document.documentElement.style.setProperty(`--type-${token}-mobile`, `${sizes.mobile}px`);
  }
}

export function GlobalTypography() {
  useEffect(() => {
    let active = true;
    const handleUpdate = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      applyTypography(normalizeTypographySettings(detail));
    };
    window.addEventListener(EVENT_NAME, handleUpdate);

    fetch(`${API}/catalog/ui/typography`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Typography settings request failed with HTTP ${response.status}`);
        return response.json() as Promise<{ data?: unknown }>;
      })
      .then((body) => {
        if (active && body.data) applyTypography(normalizeTypographySettings(body.data));
      })
      .catch((error: unknown) => {
        console.error('Unable to load public typography settings', error);
      });

    return () => {
      active = false;
      window.removeEventListener(EVENT_NAME, handleUpdate);
    };
  }, []);

  return null;
}
