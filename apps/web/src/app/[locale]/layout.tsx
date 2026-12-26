import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { ThemeProvider } from '@/components/theme-provider';
import { ServiceWorkerRegister } from '@/components/service-worker-register';
import { AuthSessionBootstrap } from '@/components/auth-session-bootstrap';
import { GlobalTypography } from '@/components/global-typography';
import { AppShell } from '@/components/app-shell';
import '../globals.css';

export const viewport = { viewportFit: 'cover' as const, width: 'device-width', initialScale: 1 };

export const metadata: Metadata = { applicationName: 'Castaminofen', title: 'Castaminofen — Listen closer', description: 'Discover, create, and share podcasts with Castaminofen.' };

export function generateStaticParams() { return routing.locales.map((locale) => ({ locale })); }

export default async function LocaleLayout({ children, params }: Readonly<{ children: React.ReactNode; params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  return <html lang={locale} dir={locale === 'fa' ? 'rtl' : 'ltr'} suppressHydrationWarning>
    <body><ThemeProvider><GlobalTypography/><NextIntlClientProvider messages={messages}><AppShell locale={locale}>{children}</AppShell></NextIntlClientProvider><ServiceWorkerRegister /><AuthSessionBootstrap /></ThemeProvider></body>
  </html>;
}
