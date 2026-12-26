'use client';

import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function HeaderSearch({ locale, className, id = 'global-search' }: { locale: 'en' | 'fa'; className?: string; id?: string }) {
  const t = useTranslations('headerSearch');
  
  return (
    <form className={className ?? 'header-search'} action={`/${locale}/search`} role="search">
      <label className="visually-hidden" htmlFor={id}>{t('search')}</label>
      <input className="ui-input" id={id} name="q" type="search" placeholder={t('searchPodcastsEpisodesPeople')} />
      <button className="card-action" type="submit" aria-label={t('search')}><Search size={15} /></button>
    </form>
  );
}
