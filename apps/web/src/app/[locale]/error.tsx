'use client';

import { useTranslations } from 'next-intl';

export default function LocaleError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('pageError');
  return (
    <main className="listener-page" role="alert">
      <section className="listener-empty">
        <h1>{t('unableToLoadContent')}</h1>
        <p>{t('theCatalogServiceCould')}</p>
        <button type="button" className="listener-action" onClick={() => reset()}>{t('tryAgain')}</button>
      </section>
    </main>
  );
}
