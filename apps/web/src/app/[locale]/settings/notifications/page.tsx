import type { Metadata } from 'next';
import { NotificationPreferences } from '@/components/notification-preferences';
export const metadata: Metadata = { title: 'Notification Settings | Castaminofen' };
export default async function NotificationSettingsPage({params}:{params:Promise<{locale:string}>}) { const {locale}=await params; return <NotificationPreferences locale={locale==='fa'?'fa':'en'} />; }
