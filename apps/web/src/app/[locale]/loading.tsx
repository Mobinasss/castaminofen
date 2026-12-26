'use client';

import { useTranslations } from 'next-intl';

export default function LocaleLoading() {
  const t = useTranslations('pageLoading');

  return (
    <main className="listener-page" aria-busy="true" aria-live="polite">
      <p className="listener-muted" role="status">{t('loadingContent')}</p>
      <div className="media-rail" aria-hidden="true">
        <span className="ui-skeleton card-skeleton" />
        <span className="ui-skeleton card-skeleton" />
        <span className="ui-skeleton card-skeleton" />
      </div>
    </main>
  );
}
