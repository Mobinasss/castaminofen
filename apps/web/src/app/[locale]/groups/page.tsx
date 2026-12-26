import type { Metadata } from 'next';
import { GroupHub } from '@/components/group-hub';
export const metadata: Metadata = { title: 'Listener Groups | Castaminofen' };
export default async function GroupsPage({params}:{params:Promise<{locale:string}>}) { const {locale}=await params; return <GroupHub locale={locale==='fa'?'fa':'en'} />; }
