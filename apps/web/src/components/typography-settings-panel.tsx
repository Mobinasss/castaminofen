'use client';

import { useState, type CSSProperties } from 'react';
import { defaultTypographySettings, typographyTokens, type TypographySettings, type TypographyToken } from '@/lib/typography';

type Props = {
  fa: boolean;
  settings: TypographySettings;
  onChange: (settings: TypographySettings) => void;
  onCancel: () => void;
};

export function TypographySettingsPanel({ fa, settings, onChange, onCancel }: Props) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const labels = (token: typeof typographyTokens[number]) => fa ? token.fa : token.en;
  const previewStyle = Object.fromEntries(typographyTokens.map(({ key }) => [
    `--type-${key}`,
    `${settings[key][device]}px`
  ])) as CSSProperties;

  function update(token: TypographyToken, value: number) {
    onChange({ ...settings, [token]: { ...settings[token], [device]: value } });
  }

  return <section className="typography-admin-panel" aria-labelledby="typography-panel-title">
    <header className="typography-admin-panel__header">
      <div><span className="admin-kicker">DESIGN SYSTEM / TYPOGRAPHY</span><h3 id="typography-panel-title">{fa ? 'مدیریت تایپوگرافی' : 'Typography settings'}</h3></div>
      <div className="typography-device-switch" role="group" aria-label={fa ? 'نمایشگر پیش‌نمایش' : 'Preview viewport'}>
        <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>{fa ? 'دسکتاپ' : 'Desktop'}</button>
        <button type="button" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>{fa ? 'موبایل' : 'Mobile'}</button>
      </div>
    </header>
    <p>{fa ? 'مقادیر پیش‌نویس فقط در این پیش‌نمایش دیده می‌شوند و تا زمان ذخیره، روی کاربران اعمال نخواهند شد.' : 'Draft values are isolated to this preview and will not affect users until saved.'}</p>
    <div className="typography-settings-layout">
      <div className="typography-token-list">
        {typographyTokens.map((token) => {
          const minimum = (token.key === 'input' || token.key === 'textarea') && device === 'mobile' ? 16 : 12;
          const value = settings[token.key][device];
          return <label className="typography-token-row" key={token.key}>
            <span>{labels(token)}</span>
            <input type="range" min={minimum} max={64} step={1} value={value} onChange={(event) => update(token.key, Number(event.target.value))}/>
            <span className="typography-token-value"><input type="number" min={minimum} max={64} step={1} value={value} onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isFinite(next)) update(token.key, Math.min(64, Math.max(minimum, next)));
            }}/><small>px</small></span>
            <button type="button" className="typography-token-reset" aria-label={fa ? `بازگردانی ${token.fa}` : `Reset ${token.en}`} onClick={() => update(token.key, defaultTypographySettings[token.key][device])}>{fa ? 'بازنشانی' : 'Reset'}</button>
          </label>;
        })}
      </div>
      <div className={`typography-preview-shell${device === 'mobile' ? ' is-mobile' : ''}`}>
        <div className="typography-preview" dir={fa ? 'rtl' : 'ltr'} style={previewStyle}>
          <span className="typography-preview__eyebrow">{fa ? 'پیش‌نمایش زنده' : 'LIVE PREVIEW'}</span>
          <h1>{fa ? 'روایت‌هایی برای شنیدن' : 'Stories worth listening to'}</h1>
          <p className="typography-preview__description">{fa ? 'نمونه‌ای از متن عمومی و توضیحات محتوایی برای بررسی خوانایی در اندازه‌های مختلف.' : 'A sample of body copy and content description to check readability at different sizes.'}</p>
          <div className="typography-preview__actions"><button type="button" className="ui-button ui-button--primary">{fa ? 'کشف محتوا' : 'Explore content'}</button><button type="button" className="ui-button ui-button--secondary">{fa ? 'مشاهدهٔ بیشتر' : 'View more'}</button></div>
          <label className="typography-preview__field">{fa ? 'جست‌وجو' : 'Search'}<input type="text" placeholder={fa ? 'موضوع دلخواهتان را بنویسید' : 'Type a topic to explore'}/></label>
          <article className="ui-card typography-preview__card"><h2>{fa ? 'عنوان کارت محتوا' : 'Content card title'}</h2><p>{fa ? 'توضیح کوتاهی دربارهٔ محتوای پیشنهادی و دلیل مناسب‌بودنش برای شما.' : 'A short description of recommended content and why it may be right for you.'}</p></article>
          <article className="social-post-card typography-preview__discussion"><h3>{fa ? 'بحث‌های جامعه' : 'Community discussion'}</h3><p>{fa ? 'چه چیزی یک روایت صوتی را به تجربه‌ای ماندگار تبدیل می‌کند؟' : 'What turns an audio story into a memorable experience?'}</p><small>{fa ? 'نمونهٔ متن ثانویه و اطلاعات کم‌رنگ' : 'Secondary and muted sample text'}</small></article>
        </div>
      </div>
    </div>
    <div className="typography-admin-panel__actions">
      <button type="button" className="listener-secondary-action" onClick={onCancel}>{fa ? 'لغو تغییرات پیش‌نویس' : 'Cancel draft changes'}</button>
      <button type="button" className="listener-secondary-action" onClick={() => onChange(defaultTypographySettings)}>{fa ? 'بازگردانی همهٔ پیش‌فرض‌ها' : 'Reset all defaults'}</button>
    </div>
  </section>;
}
