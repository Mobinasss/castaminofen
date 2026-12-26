'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight, Compass, Headphones, Library, MessageCircle, MessagesSquare, Mic2, Search, Sparkles, UserRound, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HeaderSearch } from '@/components/header-search';
import { NotificationMenu } from '@/components/notification-menu';
import { AccountMenu } from '@/components/account-menu';
import { GlobalPlayer } from '@/components/global-player';
import { PageSectionSlot } from '@/components/page-section-slot';
import { usePlayerStore } from '@/lib/player-store';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';

type NavItem = { id: string; href: string; label: string; icon: typeof Compass; match: string };
type NavigationConfig = { guestMobile: string[]; memberMobile: string[]; memberDesktop: string[] };
type ComponentConfig = { globalPlayer: boolean; notifications: boolean; footer: boolean; globalSearch: boolean };
type SectionHeadingStyle = 'minimal' | 'underline' | 'glass' | 'editorial' | 'marker';
const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const DEFAULT_NAV: NavigationConfig = { guestMobile: ['home', 'explore', 'search', 'library'], memberMobile: ['home', 'search', 'community', 'studio', 'profile'], memberDesktop: ['home', 'explore', 'community', 'groups', 'messages', 'library', 'dashboard', 'studio', 'profile'] };
const DEFAULT_COMPONENTS: ComponentConfig = { globalPlayer: true, notifications: true, footer: true, globalSearch: true };

export function AppShell({ locale, children }: { locale: string; children: React.ReactNode }) {
  const t = useTranslations('appShell');
  const pathname = usePathname();
  const fa = locale === 'fa';
  const user = useAuthStore((state) => state.user);
  const [navigationConfig, setNavigationConfig] = useState<NavigationConfig>(DEFAULT_NAV);
  const [componentConfig, setComponentConfig] = useState<ComponentConfig>(DEFAULT_COMPONENTS);
  const [sectionHeadingStyle, setSectionHeadingStyle] = useState<SectionHeadingStyle>('minimal');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const isAuth = /\/(login|register)\/?$/.test(pathname);
  const routeParts = pathname.split('/').filter(Boolean).slice(1);
  const routeRoot = routeParts[0] ?? 'home';
  const pageKey = routeRoot === 'home' ? 'home' : ['profiles','profile'].includes(routeRoot) ? 'profile' : ['podcasts','episodes','playlists','creators'].includes(routeRoot) ? routeRoot : ['explore','library','community','groups','messages','dashboard','studio','search'].includes(routeRoot) ? routeRoot : routeRoot;

  useEffect(() => { if (!componentConfig.globalPlayer) usePlayerStore.getState().pause(); }, [componentConfig.globalPlayer]);
  useEffect(() => { let active = true; fetch(`${API}/catalog/ui/navigation`).then((response) => response.ok ? response.json() : null).then((body: { data?: { navigation?: NavigationConfig; components?: ComponentConfig; sectionHeadingStyle?: SectionHeadingStyle } } | null) => { if (active && body?.data?.navigation) setNavigationConfig(body.data.navigation); if (active && body?.data?.components) setComponentConfig(body.data.components); if (active && body?.data?.sectionHeadingStyle && ['minimal','underline','glass','editorial','marker'].includes(body.data.sectionHeadingStyle)) setSectionHeadingStyle(body.data.sectionHeadingStyle); }).catch(() => undefined); return () => { active = false; }; }, []);
  useEffect(() => { const applyStyle = (event: Event) => { const style = (event as CustomEvent<SectionHeadingStyle>).detail; if (['minimal','underline','glass','editorial','marker'].includes(style)) setSectionHeadingStyle(style); }; window.addEventListener('castaminofen:section-heading-style', applyStyle); return () => window.removeEventListener('castaminofen:section-heading-style', applyStyle); }, []);
  if (isAuth) return children;

  const profileHref = user?.profile?.handle ? `/${locale}/profiles/${user.profile.handle}` : `/${locale}/dashboard`;
  const primary: NavItem[] = [
    { id: 'home', href: `/${locale}`, label: t('home'), icon: Compass, match: 'home' },
    { id: 'explore', href: `/${locale}/explore`, label: t('explore'), icon: Sparkles, match: 'explore' },
    { id: 'library', href: `/${locale}/library`, label: t('library'), icon: Library, match: 'library' },
    { id: 'search', href: `/${locale}/search`, label: t('search'), icon: Search, match: 'search' },
    ...(user ? [{ id: 'profile', href: profileHref, label: t('profile'), icon: UserRound, match: 'profile' }] : [])
  ];
  const secondary: NavItem[] = user ? [
    { id: 'community', href: `/${locale}/community`, label: t('community'), icon: MessageCircle, match: 'community' },
    { id: 'groups', href: `/${locale}/groups`, label: t('groups'), icon: Users, match: 'groups' },
    { id: 'messages', href: `/${locale}/messages`, label: t('messages'), icon: MessagesSquare, match: 'messages' },
    { id: 'dashboard', href: `/${locale}/dashboard`, label: t('dashboard'), icon: Headphones, match: 'dashboard' },
    { id: 'studio', href: `/${locale}/studio`, label: t('studio'), icon: Mic2, match: 'studio' }
  ] : [
    { id: 'login', href: `/${locale}/login`, label: t('signIn'), icon: UserRound, match: 'login' },
    { id: 'register', href: `/${locale}/register`, label: t('createAccount'), icon: Headphones, match: 'register' }
  ];
  const byId = new Map([...primary, ...secondary].map((item) => [item.id, item]));
  const configuredMobileIds = user ? navigationConfig.memberMobile : navigationConfig.guestMobile;
  const mobileIds = (configuredMobileIds.includes('search') ? configuredMobileIds : [...configuredMobileIds.slice(0, 4), 'search']).slice(0, 5);
  const mobileItems = mobileIds.map((id) => byId.get(id)).filter((item): item is NavItem => Boolean(item));
  const desktopIds = user ? navigationConfig.memberDesktop : ['home', 'explore', 'library'];
  const desktopItems = desktopIds.map((id) => byId.get(id)).filter((item): item is NavItem => Boolean(item));
  const activeOf = (match: string) => {
    if (match === 'home') return pathname === `/${locale}` || pathname === `/${locale}/`;
    if (match === 'profile') return pathname.includes('/profiles/') || (pathname.includes('/dashboard') && !desktopIds.includes('dashboard') && !mobileIds.includes('dashboard'));
    return pathname.split('/').includes(match);
  };

  return (
    <div className={`app-frame${sidebarCollapsed ? ' app-frame--sidebar-collapsed' : ''}`} data-section-heading-style={sectionHeadingStyle}>
      <a className="skip-link" href="#main-content">{t('skipToContent')}</a>
      <aside className="sidebar" data-collapsed={sidebarCollapsed ? 'true' : 'false'}>
        <button
          type="button"
          className="sidebar-collapse-toggle desktop-only"
          onClick={() => setSidebarCollapsed((value) => !value)}
          aria-label={sidebarCollapsed ? (fa ? 'باز کردن نوار کناری' : 'Expand sidebar') : (fa ? 'جمع کردن نوار کناری' : 'Collapse sidebar')}
          aria-expanded={!sidebarCollapsed}
          title={sidebarCollapsed ? (fa ? 'باز کردن نوار کناری' : 'Expand sidebar') : (fa ? 'جمع کردن نوار کناری' : 'Collapse sidebar')}
        >
          {sidebarCollapsed ? (fa ? <ChevronLeft size={17} /> : <ChevronRight size={17} />) : (fa ? <ChevronRight size={17} /> : <ChevronLeft size={17} />)}
        </button>
        <Link href={`/${locale}`} className={`brand${fa ? ' brand-persian-active' : ''}`} aria-label={t('castaminofenHome')}>
          <Image className="brand-full" src="/brand/logo.png" alt="Castaminofen" width={220} height={57} priority />
          <Image className="brand-compact" src="/brand/mascot.png" alt="" width={52} height={52} />
          {fa ? <span className="brand-persian">کستامینوفن</span> : null}
        </Link>
        <div className="sidebar-caption desktop-only">{t(user ? 'sidebarYourSpace' : 'sidebarDiscover')}</div>
        <nav className="side-nav desktop-nav" aria-label={t('primaryNavigation')}>
          {desktopItems.map(({ id, href, label, icon: Icon, match }) => (
            <Link key={id} href={href} className={`nav-link${activeOf(match) ? ' active' : ''}`} aria-current={activeOf(match) ? 'page' : undefined}>
              <Icon size={18} /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <nav className="side-nav mobile-nav" aria-label={t('mobileNavigation')}>
          {mobileItems.map(({ id, href, label, icon: Icon, match }) => (
            <Link key={id} href={href} className={`nav-link${activeOf(match) ? ' active' : ''}`} aria-current={activeOf(match) ? 'page' : undefined}>
              <Icon size={19} /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note"><span className="note-icon"><Headphones size={17} /></span><p>{t('listenCloser')}</p></div>
          <span className="version-label">{t('aNewWayTo')}</span>
        </div>
      </aside>
      <section className="main-column">
        <header className="topbar">
          {componentConfig.globalSearch ? <HeaderSearch locale={fa ? 'fa' : 'en'} /> : null}
          <div className="topbar-actions">
            <AccountMenu locale={fa ? 'fa' : 'en'} />
            {user && componentConfig.notifications ? <NotificationMenu locale={fa ? 'fa' : 'en'} /> : null}
          </div>
        </header>
        <main className="page-content" id="main-content"><PageSectionSlot locale={fa ? 'fa' : 'en'} pageKey={pageKey} slot="top" />{children}<PageSectionSlot locale={fa ? 'fa' : 'en'} pageKey={pageKey} slot="bottom" /></main>
        {componentConfig.footer ? <footer className="page-footer"><span>© 2026 {t('castaminofen')}</span><span>{t('listenCloser2')} <span className="footer-dot">●</span></span></footer> : null}
      </section>
      {componentConfig.globalPlayer ? <GlobalPlayer locale={fa ? 'fa' : 'en'} /> : null}
    </div>
  );
}
