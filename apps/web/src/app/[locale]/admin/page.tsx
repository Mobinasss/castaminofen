import type { Metadata } from 'next';
import { AdminConsole } from '@/components/admin-console';
export const metadata: Metadata = { title: 'Admin console | Castaminofen' };
export default async function AdminPage({params}:{params:Promise<{locale:string}>}) { const {locale}=await params; return <AdminConsole locale={locale==='fa'?'fa':'en'}/>; }
