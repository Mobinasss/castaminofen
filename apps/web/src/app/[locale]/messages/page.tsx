import type { Metadata } from 'next';
import { MessagesInbox } from '@/components/messages-inbox';
export const metadata: Metadata = { title: 'Messages | Castaminofen' };
export default async function MessagesPage({params}:{params:Promise<{locale:string}>}) { const {locale}=await params; return <MessagesInbox locale={locale==='fa'?'fa':'en'} />; }
